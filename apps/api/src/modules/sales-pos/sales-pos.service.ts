import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { getTenantContext } from '../../common/tenant/tenant-context';
import type {
  CreateSaleDto,
  CreateOrderDto,
  UpdateOrderDto,
  ChargeOrderDto,
} from './sales-pos.dto';

@Injectable()
export class SalesPosService {
  constructor(private readonly prisma: PrismaService) {}

  recent(cashSessionId: string) {
    return this.prisma.withTenantContext((tx) =>
      tx.sale.findMany({
        where: { cashSessionId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          items: { include: { modifiers: true } },
          branch: true,
          terminal: true,
        },
      }),
    );
  }

  summary(cashSessionId: string) {
    return this.prisma.withTenantContext(async (tx) => {
      const sales = await tx.sale.findMany({
        where: { cashSessionId, status: 'completed' },
        select: {
          total: true,
          paymentMethod: true,
          costTotal: true,
          grossProfit: true,
        },
      });
      const totals = {
        total: 0,
        costTotal: 0,
        grossProfit: 0,
        cash: 0,
        card: 0,
        transfer: 0,
      };
      for (const sale of sales) {
        const amount = Number(sale.total);
        totals.total += amount;
        totals.costTotal += Number(sale.costTotal);
        totals.grossProfit += Number(sale.grossProfit);
        if (sale.paymentMethod === 'card') totals.card += amount;
        else if (sale.paymentMethod === 'transfer') totals.transfer += amount;
        else totals.cash += amount;
      }
      return {
        saleCount: sales.length,
        total: totals.total.toFixed(2),
        costTotal: totals.costTotal.toFixed(2),
        grossProfit: totals.grossProfit.toFixed(2),
        grossMargin: totals.total
          ? ((totals.grossProfit / totals.total) * 100).toFixed(2)
          : '0.00',
        cash: totals.cash.toFixed(2),
        card: totals.card.toFixed(2),
        transfer: totals.transfer.toFixed(2),
      };
    });
  }

  create(cashierId: string, dto: CreateSaleDto) {
    const { tenantId } = getTenantContext();
    return this.prisma.withTenantContext(async (tx) => {
      const session = await tx.cashSession.findFirst({
        where: {
          id: dto.cashSessionId,
          branchId: dto.branchId,
          terminalId: dto.terminalId,
          status: 'open',
        },
      });
      if (!session) {
        throw new BadRequestException(
          'Debes abrir la caja de esta terminal antes de vender',
        );
      }

      const productIds = [...new Set(dto.items.map((item) => item.productId))];
      const products = await tx.product.findMany({
        where: { id: { in: productIds }, active: true },
        include: {
          ingredients: true,
          modifierGroups: {
            where: { options: { some: { active: true } } },
            include: {
              options: {
                where: { active: true },
                include: { ingredients: true },
              },
            },
          },
        },
      });
      if (products.length !== productIds.length) {
        throw new NotFoundException('Uno o mas productos no existen');
      }
      const productMap = new Map(products.map((product) => [product.id, product]));
      const consumption = new Map<string, Prisma.Decimal>();
      const preparedItems: {
        product: (typeof products)[number];
        quantity: number;
        options: (typeof products)[number]['modifierGroups'][number]['options'];
        unitPrice: Prisma.Decimal;
        isCourtesy: boolean;
        discountAmount: Prisma.Decimal;
        subtotal: Prisma.Decimal;
        unitCost: Prisma.Decimal;
        costTotal: Prisma.Decimal;
        grossProfit: Prisma.Decimal;
        grossMargin: Prisma.Decimal;
      }[] = [];

      let itemsSubtotal = new Prisma.Decimal(0);
      for (const requested of dto.items) {
        const product = productMap.get(requested.productId);
        if (!product) throw new NotFoundException('Producto no encontrado');
        const selectedIds = new Set(requested.modifierOptionIds);
        if (selectedIds.size !== requested.modifierOptionIds.length) {
          throw new BadRequestException('No puedes repetir el mismo extra');
        }
        const selectedOptions = product.modifierGroups.flatMap((group) =>
          group.options.filter((option) => selectedIds.has(option.id)),
        );
        if (selectedOptions.length !== selectedIds.size) {
          throw new BadRequestException(
            `Una opcion seleccionada no pertenece a ${product.name}`,
          );
        }
        for (const group of product.modifierGroups) {
          const count = group.options.filter((option) =>
            selectedIds.has(option.id),
          ).length;
          if (count < group.minSelections || count > group.maxSelections) {
            throw new BadRequestException(
              `${product.name}: selecciona entre ${group.minSelections} y ${group.maxSelections} opciones de ${group.name}`,
            );
          }
        }

        const extras = selectedOptions.reduce(
          (sum, option) => sum.plus(option.priceDelta),
          new Prisma.Decimal(0),
        );
        const baseUnitPrice = product.price.plus(extras);
        const grossLineSubtotal = baseUnitPrice.mul(requested.quantity);
        const isCourtesy = Boolean(requested.isCourtesy);
        let itemDiscount = new Prisma.Decimal(0);
        let unitPrice = baseUnitPrice;
        let subtotal = grossLineSubtotal;

        if (isCourtesy) {
          unitPrice = new Prisma.Decimal(0);
          subtotal = new Prisma.Decimal(0);
          itemDiscount = grossLineSubtotal;
        } else if (requested.discountAmount && requested.discountAmount > 0) {
          itemDiscount = Prisma.Decimal.min(
            new Prisma.Decimal(requested.discountAmount),
            grossLineSubtotal,
          );
          subtotal = grossLineSubtotal.minus(itemDiscount);
        }

        itemsSubtotal = itemsSubtotal.plus(subtotal);
        preparedItems.push({
          product,
          quantity: requested.quantity,
          options: selectedOptions,
          unitPrice,
          isCourtesy,
          discountAmount: itemDiscount,
          subtotal,
          unitCost: new Prisma.Decimal(0),
          costTotal: new Prisma.Decimal(0),
          grossProfit: new Prisma.Decimal(0),
          grossMargin: new Prisma.Decimal(0),
        });

        const addConsumption = (
          ingredientId: string,
          quantity: Prisma.Decimal,
        ) => {
          const current = consumption.get(ingredientId) ?? new Prisma.Decimal(0);
          consumption.set(ingredientId, current.plus(quantity));
        };
        for (const recipe of product.ingredients) {
          addConsumption(
            recipe.ingredientId,
            recipe.quantity.mul(requested.quantity),
          );
        }
        for (const option of selectedOptions) {
          for (const recipe of option.ingredients) {
            addConsumption(
              recipe.ingredientId,
              recipe.quantity.mul(requested.quantity),
            );
          }
        }
      }

      // Ticket-level discount
      let saleDiscount = new Prisma.Decimal(0);
      if (dto.discountValue && dto.discountValue > 0 && itemsSubtotal.greaterThan(0)) {
        if (dto.discountType === 'percent') {
          const pct = Math.min(100, Math.max(0, dto.discountValue));
          saleDiscount = itemsSubtotal.mul(pct).div(100).toDecimalPlaces(2);
        } else {
          saleDiscount = Prisma.Decimal.min(
            new Prisma.Decimal(dto.discountValue),
            itemsSubtotal,
          ).toDecimalPlaces(2);
        }
      }
      const netAfterDiscount = itemsSubtotal.minus(saleDiscount);

      // IVA / Tax calculation
      const taxRateNum = Math.min(100, Math.max(0, dto.taxRate ?? 0));
      const taxRate = new Prisma.Decimal(taxRateNum);
      const taxIncluded = dto.taxIncluded ?? true;
      let subtotalBeforeTax = netAfterDiscount;
      let taxAmount = new Prisma.Decimal(0);
      let total = netAfterDiscount;

      if (taxRateNum > 0) {
        const factor = new Prisma.Decimal(1).plus(taxRate.div(100));
        if (taxIncluded) {
          total = netAfterDiscount;
          subtotalBeforeTax = total.div(factor).toDecimalPlaces(2);
          taxAmount = total.minus(subtotalBeforeTax).toDecimalPlaces(2);
        } else {
          subtotalBeforeTax = netAfterDiscount;
          taxAmount = subtotalBeforeTax.mul(taxRate.div(100)).toDecimalPlaces(2);
          total = subtotalBeforeTax.plus(taxAmount).toDecimalPlaces(2);
        }
      }

      const tipAmount = new Prisma.Decimal(Math.max(0, dto.tipAmount ?? 0)).toDecimalPlaces(2);
      const totalWithTip = total.plus(tipAmount);
      let cashAmount = new Prisma.Decimal(0);
      let cardAmount = new Prisma.Decimal(0);
      let transferAmount = new Prisma.Decimal(0);
      let cashReceived = new Prisma.Decimal(0);
      let changeAmount = new Prisma.Decimal(0);

      if (dto.paymentMethod === 'mixed') {
        cashAmount = new Prisma.Decimal(Math.max(0, dto.cashAmount ?? 0)).toDecimalPlaces(2);
        cardAmount = new Prisma.Decimal(Math.max(0, dto.cardAmount ?? 0)).toDecimalPlaces(2);
        transferAmount = new Prisma.Decimal(Math.max(0, dto.transferAmount ?? 0)).toDecimalPlaces(2);
        const mixedSum = cashAmount.plus(cardAmount).plus(transferAmount);
        if (mixedSum.lessThan(totalWithTip)) {
          throw new BadRequestException(
            `Pago mixto incompleto. Falta cubrir $${totalWithTip.minus(mixedSum).toFixed(2)}`,
          );
        }
        cashReceived = dto.cashReceived > 0 ? new Prisma.Decimal(dto.cashReceived) : cashAmount;
        if (cashReceived.lessThan(cashAmount)) {
          throw new BadRequestException(
            `Efectivo recibido insuficiente para la parte en efectivo ($${cashAmount.toFixed(2)})`,
          );
        }
        changeAmount = cashReceived.minus(cashAmount);
      } else {
        if (dto.paymentMethod === 'cash') {
          cashAmount = totalWithTip;
          cashReceived = new Prisma.Decimal(dto.cashReceived);
          if (cashReceived.lessThan(totalWithTip)) {
            throw new BadRequestException(
              `Efectivo insuficiente. Total: $${totalWithTip.toFixed(2)}`,
            );
          }
          changeAmount = cashReceived.minus(totalWithTip);
        } else if (dto.paymentMethod === 'card') {
          cardAmount = totalWithTip;
        } else if (dto.paymentMethod === 'transfer') {
          transferAmount = totalWithTip;
        }
      }

      // Collect all direct ingredient IDs needed for recipes & modifiers
      const directIngredientIds = new Set<string>();
      for (const item of preparedItems) {
        for (const recipe of item.product.ingredients) {
          directIngredientIds.add(recipe.ingredientId);
        }
        for (const option of item.options) {
          for (const recipe of option.ingredients) {
            directIngredientIds.add(recipe.ingredientId);
          }
        }
      }

      // Resolve sub-recipes for ingredients (auto_on_sale or hybrid)
      const ingredientRecipes = await tx.inventoryRecipe.findMany({
        where: {
          outputIngredientId: { in: Array.from(new Set([...consumption.keys(), ...directIngredientIds])) },
        },
        include: { items: true },
      });
      const recipeMap = new Map(
        ingredientRecipes.map((r) => [r.outputIngredientId, r]),
      );

      if (ingredientRecipes.length > 0) {
        const candidateStocks = await tx.inventoryStock.findMany({
          where: {
            branchId: dto.branchId,
            ingredientId: { in: [...consumption.keys()] },
          },
        });
        const candidateStockMap = new Map(
          candidateStocks.map((s) => [s.ingredientId, s]),
        );

        for (const [ingredientId, required] of Array.from(consumption.entries())) {
          const recipe = recipeMap.get(ingredientId);
          if (!recipe || recipe.deductMode === 'manual_prep') continue;

          const currentStock = candidateStockMap.get(ingredientId);
          const availableStock = currentStock
            ? new Prisma.Decimal(currentStock.quantity)
            : new Prisma.Decimal(0);

          let rawToDeduct = required;
          if (recipe.deductMode === 'hybrid') {
            if (availableStock.gte(required)) {
              continue;
            }
            if (availableStock.gt(0)) {
              consumption.set(ingredientId, availableStock);
              rawToDeduct = required.minus(availableStock);
            } else {
              consumption.delete(ingredientId);
            }
          } else {
            consumption.delete(ingredientId);
          }

          const multiplier = rawToDeduct.div(recipe.outputQuantity);
          for (const item of recipe.items) {
            const itemQuantity = new Prisma.Decimal(item.quantity).mul(multiplier);
            const current = consumption.get(item.ingredientId) ?? new Prisma.Decimal(0);
            consumption.set(item.ingredientId, current.plus(itemQuantity));
          }
        }
      }

      // Query all ingredients needed for stock deduction AND cost calculations
      const allIngredientIds = new Set<string>([
        ...directIngredientIds,
        ...consumption.keys(),
      ]);

      const stocks = await tx.inventoryStock.findMany({
        where: {
          branchId: dto.branchId,
          ingredientId: { in: Array.from(allIngredientIds) },
        },
        include: { ingredient: true },
      });
      const stockMap = new Map(stocks.map((stock) => [stock.ingredientId, stock]));
      let costTotal = new Prisma.Decimal(0);

      // Deduct actual raw materials from inventory
      for (const [ingredientId, required] of consumption) {
        if (required.isZero() || required.isNegative()) continue;
        const stock = stockMap.get(ingredientId);
        if (!stock) {
          throw new ConflictException(
            'Falta configurar existencia en inventario para un ingrediente de la venta',
          );
        }
        const updated = await tx.inventoryStock.updateMany({
          where: { id: stock.id, quantity: { gte: required } },
          data: { quantity: { decrement: required } },
        });
        if (updated.count !== 1) {
          throw new ConflictException(
            `Inventario insuficiente de ${stock.ingredient.name}. Se requieren ${required.toFixed(3)} ${stock.ingredient.unit}.`,
          );
        }
        const current = await tx.inventoryStock.findUniqueOrThrow({
          where: { id: stock.id },
        });
        await tx.inventoryMovement.create({
          data: {
            tenantId,
            stockId: stock.id,
            type: 'sale',
            quantity: required.negated(),
            balanceBefore: stock.quantity,
            balanceAfter: current.quantity,
            unitCost: stock.averageUnitCost,
            totalCost: required.mul(stock.averageUnitCost),
            reason: 'sale',
            note: 'Consumo por venta',
          },
        });
      }

      // Calculate cost per item accurately (using direct stock or sub-recipe decomposition)
      const getIngredientUnitCost = (ingredientId: string): Prisma.Decimal => {
        const stock = stockMap.get(ingredientId);
        if (stock && new Prisma.Decimal(stock.averageUnitCost).gt(0)) {
          return new Prisma.Decimal(stock.averageUnitCost);
        }
        const subRecipe = recipeMap.get(ingredientId);
        if (subRecipe && subRecipe.items.length > 0) {
          let subTotal = new Prisma.Decimal(0);
          for (const item of subRecipe.items) {
            const itemStock = stockMap.get(item.ingredientId);
            const itemCost = itemStock ? new Prisma.Decimal(itemStock.averageUnitCost) : new Prisma.Decimal(0);
            subTotal = subTotal.plus(new Prisma.Decimal(item.quantity).mul(itemCost));
          }
          return subTotal.div(subRecipe.outputQuantity);
        }
        return stock ? new Prisma.Decimal(stock.averageUnitCost) : new Prisma.Decimal(0);
      };

      for (const item of preparedItems) {
        let itemCost = new Prisma.Decimal(0);
        for (const recipe of item.product.ingredients) {
          const unitCost = getIngredientUnitCost(recipe.ingredientId);
          itemCost = itemCost.plus(
            recipe.quantity.mul(item.quantity).mul(unitCost),
          );
        }
        for (const option of item.options) {
          for (const recipe of option.ingredients) {
            const unitCost = getIngredientUnitCost(recipe.ingredientId);
            itemCost = itemCost.plus(
              recipe.quantity.mul(item.quantity).mul(unitCost),
            );
          }
        }
        item.costTotal = itemCost;
        item.unitCost = itemCost.div(item.quantity);
        item.grossProfit = item.subtotal.minus(itemCost);
        item.grossMargin = item.subtotal.isZero()
          ? new Prisma.Decimal(0)
          : item.grossProfit.div(item.subtotal).mul(100);
        costTotal = costTotal.plus(itemCost);
      }
      const grossProfit = total.minus(costTotal);
      const grossMargin = total.isZero()
        ? new Prisma.Decimal(0)
        : grossProfit.div(total).mul(100);

      const cashierUser = await tx.user.findUnique({
        where: { id: cashierId },
        select: { firstName: true, lastName: true },
      });
      const cashierName = cashierUser
        ? `${cashierUser.firstName} ${cashierUser.lastName}`.trim()
        : null;

      const sale = await tx.sale.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          terminalId: dto.terminalId,
          cashSessionId: dto.cashSessionId,
          cashierId,
          cashierName,
          subtotal: subtotalBeforeTax,
          discountAmount: saleDiscount,
          discountReason: dto.discountReason?.trim() || null,
          taxRate,
          taxAmount,
          taxIncluded,
          total,
          tipAmount,
          cashAmount,
          cardAmount,
          transferAmount,
          costTotal,
          grossProfit,
          grossMargin,
          cashReceived,
          changeAmount,
          paymentMethod: dto.paymentMethod,
        },
      });

      for (const item of preparedItems) {
        const saleItem = await tx.saleItem.create({
          data: {
            tenantId,
            saleId: sale.id,
            productId: item.product.id,
            productName: item.product.name,
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            isCourtesy: item.isCourtesy,
            discountAmount: item.discountAmount,
            subtotal: item.subtotal,
            unitCost: item.unitCost,
            costTotal: item.costTotal,
            grossProfit: item.grossProfit,
            grossMargin: item.grossMargin,
          },
        });
        if (item.options.length > 0) {
          await tx.saleItemModifier.createMany({
            data: item.options.map((option) => ({
              tenantId,
              saleItemId: saleItem.id,
              modifierOptionId: option.id,
              name: option.name,
              priceDelta: option.priceDelta,
            })),
          });
        }
      }

      return tx.sale.findUniqueOrThrow({
        where: { id: sale.id },
        include: {
          branch: true,
          terminal: true,
          items: { include: { modifiers: true } },
        },
      });
    });
  }

  listOrders(branchId: string, status?: string) {
    return this.prisma.withTenantContext((tx) => {
      const where: Prisma.OrderWhereInput = { branchId };
      if (status) {
        const statuses = status
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        where.status = statuses.length > 1 ? { in: statuses } : statuses[0];
      } else {
        where.status = { in: ['open', 'printed'] };
      }
      return tx.order.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        include: {
          items: {
            include: {
              modifiers: true,
            },
          },
        },
      });
    });
  }

  getOrder(orderId: string) {
    return this.prisma.withTenantContext((tx) =>
      tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: {
          items: {
            include: {
              modifiers: true,
            },
          },
        },
      }),
    );
  }

  createOrder(userId: string, dto: CreateOrderDto) {
    const { tenantId } = getTenantContext();
    return this.prisma.withTenantContext(async (tx) => {
      const productIds = [...new Set(dto.items.map((item) => item.productId))];
      const products = await tx.product.findMany({
        where: { id: { in: productIds }, active: true },
        include: {
          modifierGroups: {
            include: {
              options: {
                where: { active: true },
              },
            },
          },
        },
      });
      if (products.length !== productIds.length) {
        throw new NotFoundException('Uno o más productos no existen o están inactivos');
      }
      const productMap = new Map(products.map((p) => [p.id, p]));

      let totalAmount = new Prisma.Decimal(0);
      const computedItems = dto.items.map((item) => {
        const prod = productMap.get(item.productId)!;
        const availableOptions = prod.modifierGroups.flatMap((g) => g.options);
        const selectedOptions = availableOptions.filter((opt) =>
          item.modifierOptionIds.includes(opt.id),
        );
        const optionsPriceDelta = selectedOptions.reduce(
          (acc, opt) => acc.plus(opt.priceDelta),
          new Prisma.Decimal(0),
        );
          const isCourtesy = Boolean(item.isCourtesy);
          const unitPrice = isCourtesy
            ? new Prisma.Decimal(0)
            : new Prisma.Decimal(prod.price).plus(optionsPriceDelta);
          const subtotal = unitPrice.mul(item.quantity);
          totalAmount = totalAmount.plus(subtotal);

          return {
            productId: prod.id,
            productName: prod.name,
            unitPrice,
            quantity: item.quantity,
            isCourtesy,
            subtotal,
            notes: item.notes,
            options: selectedOptions,
          };
        });

      const order = await tx.order.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          terminalId: dto.terminalId,
          tableName: dto.tableName,
          customerName: dto.customerName,
          notes: dto.notes,
          createdByUserId: userId,
          status: 'open',
          subtotal: totalAmount,
          total: totalAmount,
        },
      });

      for (const item of computedItems) {
        const orderItem = await tx.orderItem.create({
          data: {
            tenantId,
            orderId: order.id,
            productId: item.productId,
            productName: item.productName,
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            isCourtesy: item.isCourtesy,
            subtotal: item.subtotal,
            notes: item.notes,
          },
        });
        if (item.options.length > 0) {
          await tx.orderItemModifier.createMany({
            data: item.options.map((opt) => ({
              tenantId,
              orderItemId: orderItem.id,
              modifierOptionId: opt.id,
              name: opt.name,
              priceDelta: opt.priceDelta,
            })),
          });
        }
      }

      return tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: {
          items: {
            include: {
              modifiers: true,
            },
          },
        },
      });
    });
  }

  updateOrder(orderId: string, dto: UpdateOrderDto) {
    const { tenantId } = getTenantContext();
    return this.prisma.withTenantContext(async (tx) => {
      const existing = await tx.order.findUnique({
        where: { id: orderId },
      });
      if (!existing || (existing.status !== 'open' && existing.status !== 'printed')) {
        throw new NotFoundException('La comanda no existe o ya fue cerrada');
      }

      const updateData: Prisma.OrderUpdateInput = {};
      if (dto.tableName !== undefined) updateData.tableName = dto.tableName;
      if (dto.customerName !== undefined) updateData.customerName = dto.customerName;
      if (dto.notes !== undefined) updateData.notes = dto.notes;

      if (dto.items && dto.items.length > 0) {
        const productIds = [...new Set(dto.items.map((item) => item.productId))];
        const products = await tx.product.findMany({
          where: { id: { in: productIds }, active: true },
          include: {
            modifierGroups: {
              include: {
                options: {
                  where: { active: true },
                },
              },
            },
          },
        });
        const productMap = new Map(products.map((p) => [p.id, p]));

        let totalAmount = new Prisma.Decimal(0);
        const computedItems = dto.items.map((item) => {
          const prod = productMap.get(item.productId);
          if (!prod) throw new NotFoundException('Uno o más productos no existen');
          const availableOptions = prod.modifierGroups.flatMap((g) => g.options);
          const selectedOptions = availableOptions.filter((opt) =>
            item.modifierOptionIds.includes(opt.id),
          );
          const optionsPriceDelta = selectedOptions.reduce(
            (acc, opt) => acc.plus(opt.priceDelta),
            new Prisma.Decimal(0),
          );
          const isCourtesy = Boolean(item.isCourtesy);
          const unitPrice = isCourtesy
            ? new Prisma.Decimal(0)
            : new Prisma.Decimal(prod.price).plus(optionsPriceDelta);
          const subtotal = unitPrice.mul(item.quantity);
          totalAmount = totalAmount.plus(subtotal);

          return {
            productId: prod.id,
            productName: prod.name,
            unitPrice,
            quantity: item.quantity,
            isCourtesy,
            subtotal,
            notes: item.notes,
            options: selectedOptions,
          };
        });

        await tx.orderItem.deleteMany({
          where: { orderId },
        });

        for (const item of computedItems) {
          const orderItem = await tx.orderItem.create({
            data: {
              tenantId,
              orderId,
              productId: item.productId,
              productName: item.productName,
              unitPrice: item.unitPrice,
              quantity: item.quantity,
              isCourtesy: item.isCourtesy,
              subtotal: item.subtotal,
              notes: item.notes,
            },
          });
          if (item.options.length > 0) {
            await tx.orderItemModifier.createMany({
              data: item.options.map((opt) => ({
                tenantId,
                orderItemId: orderItem.id,
                modifierOptionId: opt.id,
                name: opt.name,
                priceDelta: opt.priceDelta,
              })),
            });
          }
        }

        updateData.subtotal = totalAmount;
        updateData.total = totalAmount;
      }

      await tx.order.update({
        where: { id: orderId },
        data: updateData,
      });

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: {
          items: {
            include: {
              modifiers: true,
            },
          },
        },
      });
    });
  }

  markOrderPrinted(orderId: string) {
    return this.prisma.withTenantContext((tx) =>
      tx.order.update({
        where: { id: orderId },
        data: {
          status: 'printed',
          printedAt: new Date(),
        },
        include: {
          items: {
            include: {
              modifiers: true,
            },
          },
        },
      }),
    );
  }

  async chargeOrder(userId: string, orderId: string, dto: ChargeOrderDto) {
    const order = await this.prisma.withTenantContext((tx) =>
      tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: {
          items: {
            include: {
              modifiers: true,
            },
          },
        },
      }),
    );

    if (order.status !== 'open' && order.status !== 'printed') {
      throw new BadRequestException('Esta comanda ya está cerrada o cancelada');
    }

    if (order.items.length === 0) {
      throw new BadRequestException('La comanda no tiene productos para cobrar');
    }

    const splitSet =
      dto.splitItemIds && dto.splitItemIds.length > 0
        ? new Set(dto.splitItemIds)
        : null;
    const itemsToCharge = splitSet
      ? order.items.filter((item) => splitSet.has(item.id))
      : order.items;
    if (itemsToCharge.length === 0) {
      throw new BadRequestException('Selecciona al menos un producto válido para dividir la cuenta');
    }
    const isPartialSplit =
      splitSet !== null && itemsToCharge.length < order.items.length;

    const saleItems = itemsToCharge.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      isCourtesy: item.isCourtesy,
      modifierOptionIds: item.modifiers.map((m) => m.modifierOptionId),
    }));

    let resolvedTerminalId = dto.terminalId ?? order.terminalId ?? undefined;
    if (!resolvedTerminalId) {
      const cashSession = await this.prisma.withTenantContext((tx) =>
        tx.cashSession.findUnique({
          where: { id: dto.cashSessionId },
          select: { terminalId: true },
        }),
      );
      resolvedTerminalId = cashSession?.terminalId ?? undefined;
    }

    if (!resolvedTerminalId) {
      throw new BadRequestException('No se pudo determinar la terminal de cobro');
    }

    const sale = await this.create(userId, {
      branchId: order.branchId,
      terminalId: resolvedTerminalId,
      cashSessionId: dto.cashSessionId,
      items: saleItems,
      paymentMethod: dto.paymentMethod,
      cashReceived: dto.cashReceived,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      discountReason: dto.discountReason,
      taxRate: dto.taxRate,
      taxIncluded: dto.taxIncluded,
      tipAmount: dto.tipAmount,
      cashAmount: dto.cashAmount,
      cardAmount: dto.cardAmount,
      transferAmount: dto.transferAmount,
    });

    if (isPartialSplit) {
      const remainingItems = order.items.filter((item) => !splitSet!.has(item.id));
      const newSubtotal = remainingItems.reduce(
        (acc, item) => acc.plus(item.subtotal),
        new Prisma.Decimal(0),
      );
      await this.prisma.withTenantContext(async (tx) => {
        await tx.orderItem.deleteMany({
          where: { id: { in: itemsToCharge.map((i) => i.id) } },
        });
        await tx.order.update({
          where: { id: orderId },
          data: {
            subtotal: newSubtotal,
            total: newSubtotal,
          },
        });
      });
    } else {
      await this.prisma.withTenantContext((tx) =>
        tx.order.update({
          where: { id: orderId },
          data: {
            status: 'closed',
            closedAt: new Date(),
            saleId: sale.id,
          },
        }),
      );
    }

    return sale;
  }

  cancelOrder(orderId: string) {
    return this.prisma.withTenantContext(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
      });
      if (order.status === 'closed') {
        throw new BadRequestException('No se puede cancelar una comanda que ya fue cobrada');
      }
      return tx.order.update({
        where: { id: orderId },
        data: {
          status: 'cancelled',
          closedAt: new Date(),
        },
      });
    });
  }
}

