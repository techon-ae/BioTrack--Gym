import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from "./modules/auth/auth.module";
import { SuperAdminModule } from "./modules/super-admin/super-admin.module";
import { OrganizationModule } from "./modules/organization/organization.module";
import { MembersModule } from "./modules/members/members.module";
import { UsersModule } from "./modules/users/users.module";
import { DevicesModule } from "./modules/devices/devices.module";
import { PunchesModule } from "./modules/punches/punches.module";
import { ReportsModule } from "./modules/reports/reports.module";
import { GymSetupModule } from "./modules/gym-setup/gym-setup.module";
import { MembershipsModule } from "./modules/memberships/memberships.module";
import { PaymentsModule } from "./modules/payments/payments.module";
import { InventoryModule } from "./modules/inventory/inventory.module";
import { AccessControlModule } from "./modules/access-control/access-control.module";
import { SalesModule } from "./modules/sales/sales.module";
import { DashboardModule } from "./modules/dashboard/dashboard.module";
import { StorageModule } from "./common/storage/storage.module";
import { GymSettingsModule } from "./modules/gym-settings/gym-settings.module";
import { DeviceCommandsModule } from "./modules/device-commands/device-commands.module";
import { DevicePushModule } from "./modules/device-push/device-push.module";
import { DeviceSyncModule } from "./modules/device-sync/device-sync.module";
import { DeviceSyncSignalModule } from "./modules/device-sync/device-sync-signal";
import { AppController } from "./app.controller";
import { DatabaseExceptionFilter } from "./common/filters/database-exception.filter";
import { TenantContextInterceptor } from "./common/interceptors/tenant-context.interceptor";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ".env",
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60000,
          limit: 100, // 100 requests per minute global baseline
        },
      ],
      // Only the automated API tests turn the limits off (THROTTLE_DISABLED=true); never in production.
      skipIf: () => process.env.THROTTLE_DISABLED === "true" && process.env.NODE_ENV !== "production",
    }),
    DatabaseModule,
    AuthModule,
    SuperAdminModule,
    OrganizationModule,
    MembersModule,
    UsersModule,
    DevicesModule,
    PunchesModule,
    GymSetupModule,
    MembershipsModule,
    PaymentsModule,
    InventoryModule,
    AccessControlModule,
    DeviceCommandsModule,
    SalesModule,
    DashboardModule,
    GymSettingsModule,
    StorageModule,
    ReportsModule,
    DevicePushModule,
    DeviceSyncSignalModule,
    DeviceSyncModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: DatabaseExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TenantContextInterceptor,
    },
  ],
})
export class AppModule {}
