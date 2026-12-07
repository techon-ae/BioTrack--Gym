import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { PayrollController } from "./payroll.controller";
import { PayrollService } from "./payroll.service";
import { PayrollStructureService } from "./payroll-structure.service";
import { PayrollFormulasController } from "./payroll-formulas.controller";
import { PayrollFormulasService } from "./payroll-formulas.service";
import { PayrollRunsController } from "./payroll-runs.controller";
import { PayrollRunsService } from "./payroll-runs.service";

@Module({
  imports: [DatabaseModule],
  controllers: [PayrollController, PayrollFormulasController, PayrollRunsController],
  providers: [PayrollService, PayrollFormulasService, PayrollStructureService, PayrollRunsService],
})
export class PayrollModule {}
