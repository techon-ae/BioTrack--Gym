import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsUUID, IsString, Max, MaxLength, Min } from "class-validator";
import {
  FORMULA_EFFECTS,
  FORMULA_KINDS,
  MAX_FORMULA_LENGTH,
  MAX_FORMULA_NAME_LENGTH,
  MAX_LEAVE_TYPE_LENGTH,
  MAX_STRUCTURE_FORMULAS,
  MAX_STRUCTURE_PEOPLE,
  PAYMENT_METHODS,
  type FormulaEffect,
  type FormulaKind,
  type PaymentMethod,
} from "@biometric/shared";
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

export class SaveFormulaDto {
  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_FORMULA_NAME_LENGTH)
  name: string;

  @IsIn(FORMULA_KINDS)
  kind: FormulaKind;

  /** Read for a leave formula only; the kind decides for the others. */
  @IsOptional()
  @IsIn(FORMULA_EFFECTS)
  effect?: FormulaEffect;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_LEAVE_TYPE_LENGTH)
  leaveType?: string;

  @Trimmed()
  @IsString()
  @MaxLength(MAX_FORMULA_LENGTH)
  expression: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(200)
  remarks?: string;
}

export class SaveStructureDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_STRUCTURE_PEOPLE)
  @IsUUID("all", { each: true })
  employeeIds: string[];

  /** Empty takes every formula away. */
  @IsArray()
  @ArrayMaxSize(MAX_STRUCTURE_FORMULAS)
  @IsUUID("all", { each: true })
  formulaIds: string[];
}

export class CalculatePayrollDto {
  /** YYYY-MM */
  @IsString()
  @MaxLength(7)
  month: string;
}

export class FinalisePayrollDto {
  /** `calculatedAt` of the draft that was looked at. */
  @IsString()
  @MaxLength(40)
  calculatedAt: string;
}

export class PayrollRunQueryDto extends PayrollListQueryDto {
  /** Only people with a problem or a warning. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  @IsBoolean()
  attention?: boolean;
}
