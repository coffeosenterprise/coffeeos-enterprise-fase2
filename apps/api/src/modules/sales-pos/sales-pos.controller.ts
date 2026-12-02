import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { PermissionsGuard } from '../../common/auth/permissions.guard';
import { RequirePermissions } from '../../common/auth/permissions.decorator';
import type { AccessTokenPayload } from '../../common/auth/jwt.types';
import { SalesPosService } from './sales-pos.service';
import {
  CreateSaleDto,
  CreateOrderDto,
  UpdateOrderDto,
  ChargeOrderDto,
} from './sales-pos.dto';

@Controller('sales')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('sales.create')
export class SalesPosController {
  constructor(private readonly salesService: SalesPosService) {}

  @Get()
  recent(@Query('cashSessionId') cashSessionId: string) {
    return this.salesService.recent(cashSessionId);
  }

  @Get('summary')
  summary(@Query('cashSessionId') cashSessionId: string) {
    return this.salesService.summary(cashSessionId);
  }

  @Post()
  create(
    @Req() req: Request & { user: AccessTokenPayload },
    @Body() dto: CreateSaleDto,
  ) {
    return this.salesService.create(req.user.sub, dto);
  }

  // ── COMANDAS / MESAS (Fase 2) ─────────────────────────────
  @Get('orders')
  listOrders(
    @Query('branchId') branchId: string,
    @Query('status') status?: string,
  ) {
    return this.salesService.listOrders(branchId, status);
  }

  @Get('orders/:id')
  getOrder(@Param('id') id: string) {
    return this.salesService.getOrder(id);
  }

  @Post('orders')
  createOrder(
    @Req() req: Request & { user: AccessTokenPayload },
    @Body() dto: CreateOrderDto,
  ) {
    return this.salesService.createOrder(req.user.sub, dto);
  }

  @Patch('orders/:id')
  updateOrder(
    @Param('id') id: string,
    @Body() dto: UpdateOrderDto,
  ) {
    return this.salesService.updateOrder(id, dto);
  }

  @Post('orders/:id/pre-ticket')
  markOrderPrinted(@Param('id') id: string) {
    return this.salesService.markOrderPrinted(id);
  }

  @Post('orders/:id/charge')
  chargeOrder(
    @Req() req: Request & { user: AccessTokenPayload },
    @Param('id') id: string,
    @Body() dto: ChargeOrderDto,
  ) {
    return this.salesService.chargeOrder(req.user.sub, id, dto);
  }

  @Delete('orders/:id')
  cancelOrder(@Param('id') id: string) {
    return this.salesService.cancelOrder(id);
  }
}
