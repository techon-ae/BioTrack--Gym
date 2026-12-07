import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from "./modules/auth/auth.module";
import { SuperAdminModule } from "./modules/super-admin/super-admin.module";
import { OrganizationModule } from "./modules/organization/organization.module";
import { EmployeesModule } from "./modules/employees/employees.module";
import { UsersModule } from "./modules/users/users.module";
import { DevicesModule } from "./modules/devices/devices.module";
import { PunchesModule } from "./modules/punches/punches.module";
import { ShiftsModule } from "./modules/shifts/shifts.module";
import { MessagesModule } from "./modules/messages/messages.module";
import { RulesModule } from "./modules/rules/rules.module";
import { RequestsModule } from "./modules/requests/requests.module";
import { LeaveModule } from "./modules/leave/leave.module";
import { PayrollModule } from "./modules/payroll/payroll.module";
import { AttendanceModule } from "./modules/attendance/attendance.module";
import { PinsModule } from "./modules/pins/pins.module";
import { AlertsModule } from "./modules/alerts/alerts.module";
import { ReportsModule } from "./modules/reports/reports.module";
import { AssistantModule } from "./modules/assistant/assistant.module";
import { FaceModule } from "./modules/face/face.module";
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
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100, // 100 requests per minute global baseline
      },
    ]),
    DatabaseModule,
    AuthModule,
    SuperAdminModule,
    OrganizationModule,
    EmployeesModule,
    UsersModule,
    DevicesModule,
    PunchesModule,
    ShiftsModule,
    MessagesModule,
    RulesModule,
    RequestsModule,
    LeaveModule,
    PayrollModule,
    AttendanceModule,
    PinsModule,
    AlertsModule,
    ReportsModule,
    AssistantModule,
    FaceModule,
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
