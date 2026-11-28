import { Module } from "@nestjs/common";
import { JwtModule, type JwtSignOptions } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { getJwtSecret } from "../../common/config/jwt-secret";
import { MailModule } from "../../common/mail/mail.module";
import { PasswordController } from "./password.controller";
import { PasswordService } from "./password.service";
import { SignInService } from "./sign-in.service";
import { TwoStepController } from "./two-step.controller";
import { TwoStepService } from "./two-step.service";

@Module({
  imports: [
    MailModule,
    PassportModule.register({ defaultStrategy: "jwt" }),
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
  controllers: [AuthController, PasswordController, TwoStepController],
  providers: [AuthService, JwtStrategy, PasswordService, SignInService, TwoStepService],
  exports: [AuthService, PasswordService, JwtModule, PassportModule],
})
export class AuthModule {}
