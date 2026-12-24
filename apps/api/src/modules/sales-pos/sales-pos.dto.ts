import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class SaleItemDto {
  @IsUUID()
  productId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000)
  quantity!: number;

  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  modifierOptionIds!: string[];
}

export class CreateSaleDto {
  @IsUUID()
  branchId!: string;

  @IsUUID()
  terminalId!: string;

  @IsUUID()
  cashSessionId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items!: SaleItemDto[];

  @IsIn(['cash', 'card', 'transfer'])
  paymentMethod!: 'cash' | 'card' | 'transfer';

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  cashReceived!: number;
}

export class OrderItemDto {
  @IsUUID()
  productId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000)
  quantity!: number;

  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  modifierOptionIds!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(250)
  notes?: string;
}

export class CreateOrderDto {
  @IsUUID()
  branchId!: string;

  @IsOptional()
  @IsUUID()
  terminalId?: string;

  @IsString()
  @MaxLength(100)
  tableName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];
}

export class UpdateOrderDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  tableName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items?: OrderItemDto[];
}

export class ChargeOrderDto {
  @IsOptional()
  @IsUUID()
  terminalId?: string;

  @IsUUID()
  cashSessionId!: string;

  @IsIn(['cash', 'card', 'transfer'])
  paymentMethod!: 'cash' | 'card' | 'transfer';

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  cashReceived!: number;
}
