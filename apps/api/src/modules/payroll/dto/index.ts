import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { PAYMENT_METHODS, type PaymentMethod } from "@biometric/shared";
import { Trimmed } from "../../../common/decorators/field.decorator";

export class PayrollListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class AddSalaryDto {
  /** Text, so no decimal is lost on the way. */
  @Trimmed()
  @IsString()
  @MaxLength(20)
  amount: string;

  @IsString()
  @MaxLength(10)
  effectiveFrom: string;
}

export class SavePaymentDto {
  @IsIn(PAYMENT_METHODS)
  method: PaymentMethod;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(100)
  bankName?: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(100)
  accountHolder?: string;

  /** Left out or empty: the saved number is kept. */
  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(60)
  accountNumber?: string;
}

export class SaveCurrencyDto {
  @Trimmed()
  @IsString()
  @MaxLength(3)
  currency: string;
}
