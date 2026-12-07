import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { PayrollController } from "./payroll.controller";
import { PayrollService } from "./payroll.service";
import { PayrollStructureService } from "./payroll-structure.service";
import { PayrollFormulasController } from "./payroll-formulas.controller";
import { PayrollFormulasService } from "./payroll-formulas.service";
import { PayrollRunsController } from "./payroll-runs.controller";
import { PayrollRunsService } from "./payroll-runs.service";
import { PayrollEntriesController } from "./payroll-entries.controller";
import { PayrollEntriesService } from "./payroll-entries.service";
import { PayrollLoansService } from "./payroll-loans.service";

@Module({
  imports: [DatabaseModule],
  controllers: [PayrollController, PayrollFormulasController, PayrollRunsController, PayrollEntriesController],
  providers: [PayrollService, PayrollFormulasService, PayrollStructureService, PayrollRunsService, PayrollEntriesService, PayrollLoansService],
})
export class PayrollModule {}
