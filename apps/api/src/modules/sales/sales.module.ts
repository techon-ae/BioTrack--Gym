import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { OrganizationModule } from "../organization/organization.module";
import { SalesController } from "./sales.controller";
import { SalesReceiptService } from "./sales-receipt.service";
import { SalesService } from "./sales.service";

@Module({
  imports: [DatabaseModule, OrganizationModule],
  controllers: [SalesController],
  providers: [SalesService, SalesReceiptService],
  exports: [SalesService],
})
export class SalesModule {}
