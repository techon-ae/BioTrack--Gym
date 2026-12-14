import { Module } from "@nestjs/common";
import { InventoryController } from "./inventory.controller";
import { CatalogService } from "./catalog.service";
import { ProductsService } from "./products.service";
import { StockInvoicesService } from "./stock-invoices.service";

@Module({
  controllers: [InventoryController],
  providers: [CatalogService, ProductsService, StockInvoicesService],
})
export class InventoryModule {}
