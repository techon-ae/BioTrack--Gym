import { Module } from "@nestjs/common";
import { JwtModule, type JwtSignOptions } from "@nestjs/jwt";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { PassportModule } from "@nestjs/passport";
import { SuperAdminController } from "./super-admin.controller";
import { SuperAdminService } from "./super-admin.service";
import { SuperAdminPasswordService } from "./super-admin-password.service";
import { CompanyExpiryService } from "./company-expiry.service";
import { ExpiryNoticeController } from "./expiry-notice.controller";
import { MailModule } from "../../common/mail/mail.module";
import { SuperAdminJwtStrategy } from "./guards/super-admin-jwt.strategy";
import { DatabaseModule } from "../../database/database.module";
import { DevicesModule } from "../devices/devices.module";
import { getJwtSecret } from "../../common/config/jwt-secret";

@Module({
  imports: [
    DatabaseModule,
    DevicesModule,
    MailModule,
    PassportModule.register({ defaultStrategy: "super-admin-jwt" }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: getJwtSecret(configService),
        signOptions: {
          expiresIn: configService.get<string>("JWT_EXPIRES_IN", "7d") as JwtSignOptions["expiresIn"],
        },
      }),
    }),
  ],
  controllers: [SuperAdminController, ExpiryNoticeController],
  providers: [SuperAdminService, SuperAdminPasswordService, CompanyExpiryService, SuperAdminJwtStrategy],
  exports: [SuperAdminService],
})
export class SuperAdminModule {}
