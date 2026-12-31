import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';

export class OpenCashSessionDto {
  @IsUUID()
  branchId!: string;

  @IsUUID()
  terminalId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  openingAmount!: number;
}

export class CloseCashSessionDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  countedCash!: number;
}

export class CreateCashMovementDto {
  @IsIn(['in', 'out'])
  type!: 'in' | 'out';

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  reason!: string;
}
