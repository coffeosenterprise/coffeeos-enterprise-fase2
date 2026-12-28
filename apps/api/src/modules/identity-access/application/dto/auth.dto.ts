import { IsEmail, IsOptional, IsString, Length, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @IsOptional()
  @IsString()
  tenantSlug?: string;

  @IsEmail()
  email!: string;

  @IsString()
  password!: string;
}

export class SwitchPinDto {
  @IsString()
  @Matches(/^\d{4,6}$/, { message: 'El PIN debe tener entre 4 y 6 dígitos' })
  pin!: string;
}

export class RefreshTokenDto {
  @IsString()
  refreshToken!: string;
}

export class RequestPasswordResetDto {
  @IsString()
  tenantSlug!: string;

  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  token!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}

export class ChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}

export class VerifyEmailDto {
  @IsString()
  tenantSlug!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @Length(6, 6)
  code!: string;
}

export class ResendVerificationDto {
  @IsString()
  tenantSlug!: string;

  @IsEmail()
  email!: string;
}

export class ManualVerificationCodeDto {
  @IsString()
  tenantSlug!: string;

  @IsEmail()
  email!: string;
}
