import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/user.entity.js';
import { UsersModule } from '../users/users.module.js';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';
import { AuthCookies } from './auth-cookies.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { DeviceTrustService } from './devices/device-trust.service.js';
import { EmailToken } from './email-tokens/email-token.entity.js';
import { EmailTokenService } from './email-tokens/email-token.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { LoginAttemptsService } from './login-attempts/login-attempts.service.js';
import { OriginGuard } from './origin.guard.js';
import { PasswordService } from './password.service.js';
import { RefreshToken } from './refresh-token.entity.js';
import { RolesGuard } from './roles.guard.js';
import { TokenService } from './token.service.js';
import { RecoveryCode } from './two-factor/recovery-code.entity.js';
import { TwoFactorService } from './two-factor/two-factor.service.js';

@Module({
  imports: [
    JwtModule.register({}),
    TypeOrmModule.forFeature([RefreshToken, EmailToken, RecoveryCode, User]),
    UsersModule,
  ],
  controllers: [AuthController, AccountController],
  providers: [
    AuthService,
    AccountService,
    AuthCookies,
    PasswordService,
    TokenService,
    EmailTokenService,
    TwoFactorService,
    DeviceTrustService,
    LoginAttemptsService,
    JwtAuthGuard,
    RolesGuard,
    OriginGuard,
  ],
  exports: [TokenService, JwtAuthGuard, RolesGuard, UsersModule],
})
export class AuthModule {}
