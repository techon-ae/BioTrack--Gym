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
  MAX_ENTRY_NAME_LENGTH,
  MAX_ENTRY_NOTE_LENGTH,
  MAX_LOAN_INSTALMENTS,
  PAYROLL_ENTRY_KINDS,
  type PayrollEntryKind,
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

export class PayrollEntryQueryDto extends PayrollListQueryDto {
  /** YYYY-MM */
  @IsOptional()
  @IsString()
  @MaxLength(7)
  month?: string;

  @IsOptional()
  @IsIn(PAYROLL_ENTRY_KINDS)
  kind?: PayrollEntryKind;

  @IsOptional()
  @IsUUID()
  employeeId?: string;
}

export class SavePayrollEntryDto {
  @IsUUID()
  employeeId: string;

  @IsIn(PAYROLL_ENTRY_KINDS)
  kind: PayrollEntryKind;

  /** YYYY-MM */
  @IsString()
  @MaxLength(7)
  month: string;

  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_ENTRY_NAME_LENGTH)
  name: string;

  @IsIn(FORMULA_EFFECTS)
  effect: FormulaEffect;

  /** Text, so no decimal is lost on the way. */
  @Trimmed()
  @IsString()
  @MaxLength(20)
  amount: string;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(MAX_ENTRY_NOTE_LENGTH)
  note?: string | null;
}

export class PayrollLoanQueryDto extends PayrollListQueryDto {
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  /** Also loans that are paid back or closed. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  @IsBoolean()
  all?: boolean;
}

export class SavePayrollLoanDto {
  @IsUUID()
  employeeId: string;

  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_ENTRY_NAME_LENGTH)
  name: string;

  @Trimmed()
  @IsString()
  @MaxLength(20)
  amount: string;

  /** YYYY-MM: the month the loan is given. */
  @IsString()
  @MaxLength(7)
  loanMonth: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LOAN_INSTALMENTS)
  instalments: number;

  @Trimmed()
  @IsString()
  @MaxLength(20)
  instalmentAmount: string;

  @IsBoolean()
  payWithSalary: boolean;

  @IsOptional()
  @Trimmed()
  @IsString()
  @MaxLength(MAX_ENTRY_NOTE_LENGTH)
  note?: string | null;
}

export class PayrollMonthDto {
  /** YYYY-MM */
  @IsString()
  @MaxLength(7)
  month: string;
}

export class PayrollReportQueryDto extends PayrollListQueryDto {
  /** YYYY-MM, first month. */
  @IsString()
  @MaxLength(7)
  from: string;

  /** YYYY-MM, last month. */
  @IsString()
  @MaxLength(7)
  to: string;

  /** Only for the export route. */
  @IsOptional()
  @IsIn(["csv", "xlsx", "pdf"])
  format?: "csv" | "xlsx" | "pdf";
}
