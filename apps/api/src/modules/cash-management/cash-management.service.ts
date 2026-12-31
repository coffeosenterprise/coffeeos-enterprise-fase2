import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/database/prisma.service';
import { getTenantContext } from '../../common/tenant/tenant-context';
import type {
  CloseCashSessionDto,
  CreateCashMovementDto,
  OpenCashSessionDto,
} from './cash-management.dto';

@Injectable()
export class CashManagementService {
  constructor(private readonly prisma: PrismaService) {}

  async current(terminalId: string) {
    return this.prisma.withTenantContext(async (tx) => {
      const session = await tx.cashSession.findFirst({
        where: { terminalId, status: 'open' },
        include: {
          branch: true,
          terminal: true,
          sales: { orderBy: { createdAt: 'desc' }, take: 20 },
          movements: { orderBy: { createdAt: 'desc' } },
        },
      });
      if (!session) return null;
      const cashTotals = await tx.sale.aggregate({
        where: {
          cashSessionId: session.id,
          status: 'completed',
          paymentMethod: 'cash',
        },
        _sum: { total: true },
      });
      const cashInTotal = session.movements
        .filter((m) => m.type === 'in')
        .reduce((s, m) => s + Number(m.amount), 0);
      const cashOutTotal = session.movements
        .filter((m) => m.type === 'out')
        .reduce((s, m) => s + Number(m.amount), 0);
      const cashSalesTotal = Number(cashTotals._sum.total ?? 0);
      return {
        ...session,
        cashInTotal: cashInTotal.toFixed(2),
        cashOutTotal: cashOutTotal.toFixed(2),
        cashSalesTotal: cashSalesTotal.toFixed(2),
        expectedCashNow: (
          Number(session.openingAmount) +
          cashSalesTotal +
          cashInTotal -
          cashOutTotal
        ).toFixed(2),
      };
    });
  }

  listMovements(sessionId: string) {
    return this.prisma.withTenantContext((tx) =>
      tx.cashMovement.findMany({
        where: { cashSessionId: sessionId },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  addMovement(actorId: string, sessionId: string, dto: CreateCashMovementDto) {
    const { tenantId } = getTenantContext();
    return this.prisma.withTenantContext(async (tx) => {
      const session = await tx.cashSession.findFirst({
        where: { id: sessionId, status: 'open' },
      });
      if (!session) {
        throw new NotFoundException('Caja abierta no encontrada');
      }
      const user = await tx.user.findUnique({
        where: { id: actorId },
        select: { firstName: true, lastName: true },
      });
      const actorName = user
        ? `${user.firstName} ${user.lastName}`.trim()
        : null;
      return tx.cashMovement.create({
        data: {
          tenantId,
          cashSessionId: sessionId,
          actorId,
          actorName,
          type: dto.type,
          amount: dto.amount,
          reason: dto.reason.trim(),
        },
      });
    });
  }

  history(branchId?: string, requestedLimit?: number) {
    const limit = Math.min(Math.max(requestedLimit ?? 50, 1), 200);
    return this.prisma.withTenantContext((tx) =>
      tx.cashSession.findMany({
        where: {
          status: 'closed',
          ...(branchId ? { branchId } : {}),
        },
        include: {
          branch: true,
          terminal: true,
        },
        orderBy: { closedAt: 'desc' },
        take: limit,
      }),
    );
  }

  open(actorId: string, dto: OpenCashSessionDto) {
    const { tenantId } = getTenantContext();
    return this.prisma.withTenantContext(async (tx) => {
      const terminal = await tx.terminal.findFirst({
        where: {
          id: dto.terminalId,
          branchId: dto.branchId,
          status: 'active',
          deletedAt: null,
        },
      });
      if (!terminal) {
        throw new NotFoundException('Terminal o sucursal no encontrada');
      }
      const existing = await tx.cashSession.findFirst({
        where: { terminalId: dto.terminalId, status: 'open' },
      });
      if (existing) {
        throw new ConflictException('Esta terminal ya tiene una caja abierta');
      }
      return tx.cashSession.create({
        data: {
          tenantId,
          branchId: dto.branchId,
          terminalId: dto.terminalId,
          openedById: actorId,
          openingAmount: dto.openingAmount,
        },
        include: { branch: true, terminal: true },
      });
    });
  }

  close(actorId: string, sessionId: string, dto: CloseCashSessionDto) {
    return this.prisma.withTenantContext(async (tx) => {
      const session = await tx.cashSession.findFirst({
        where: { id: sessionId, status: 'open' },
      });
      if (!session) throw new NotFoundException('Caja abierta no encontrada');

      const totals = await tx.sale.aggregate({
        where: { cashSessionId: session.id, status: 'completed' },
        _sum: { total: true },
        _count: { id: true },
      });
      const cashTotals = await tx.sale.aggregate({
        where: {
          cashSessionId: session.id,
          status: 'completed',
          paymentMethod: 'cash',
        },
        _sum: { total: true },
      });
      const paymentTotals = await tx.sale.groupBy({
        by: ['paymentMethod'],
        where: { cashSessionId: session.id, status: 'completed' },
        _sum: { total: true },
      });
      const paymentAmount = (method: string) =>
        Number(
          paymentTotals.find((item) => item.paymentMethod === method)?._sum
            .total ?? 0,
        ).toFixed(2);
      const [cashInAgg, cashOutAgg] = await Promise.all([
        tx.cashMovement.aggregate({
          where: { cashSessionId: session.id, type: 'in' },
          _sum: { amount: true },
        }),
        tx.cashMovement.aggregate({
          where: { cashSessionId: session.id, type: 'out' },
          _sum: { amount: true },
        }),
      ]);
      const cashInTotal = Number(cashInAgg._sum.amount ?? 0);
      const cashOutTotal = Number(cashOutAgg._sum.amount ?? 0);
      const salesTotal = Number(totals._sum.total ?? 0);
      const cashSalesTotal = Number(cashTotals._sum.total ?? 0);
      const expectedCash =
        Number(session.openingAmount) +
        cashSalesTotal +
        cashInTotal -
        cashOutTotal;
      const difference = dto.countedCash - expectedCash;
      if (!Number.isFinite(difference)) {
        throw new BadRequestException('El efectivo contado no es valido');
      }

      const closed = await tx.cashSession.update({
        where: { id: session.id },
        data: {
          status: 'closed',
          closedById: actorId,
          closedAt: new Date(),
          expectedCash,
          countedCash: dto.countedCash,
          difference,
          salesTotal,
          cashInTotal,
          cashOutTotal,
          saleCount: totals._count.id,
        },
        include: { branch: true, terminal: true, movements: true },
      });

      const allStocks = await tx.inventoryStock.findMany({
        where: { branchId: session.branchId },
        include: { ingredient: true },
      });
      const lowStock = allStocks.filter(
        (stock) => Number(stock.quantity) <= Number(stock.minQuantity),
      );
      return {
        ...closed,
        lowStock,
        cashSalesTotal: paymentAmount('cash'),
        cardSalesTotal: paymentAmount('card'),
        transferSalesTotal: paymentAmount('transfer'),
      };
    });
  }
}
