import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AccountService } from './account.service.js';
import { AuthCookies, type SessionResponse } from './auth-cookies.js';
import { STRICT_LIMIT } from './auth.controller.js';
import type { RequestUser } from './auth.types.js';
import { CurrentUser, Public } from './decorators.js';
import {
  ChangePasswordDto,
  CodeDto,
  DisableTwoFactorDto,
  EmailDto,
  PasswordDto,
  ResetPasswordDto,
  TokenDto,
} from './dto/account.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import type { TwoFactorSetup } from './two-factor/two-factor.service.js';

const ACCEPTED = {
  message:
    'Se o e-mail puder ser usado, você receberá as instruções em alguns minutos.',
};

const EMAIL_LIMIT = { default: { limit: 3, ttl: 60_000 } };

@ApiTags('account')
@Controller('auth')
export class AccountController {
  constructor(
    private readonly account: AccountService,
    private readonly cookies: AuthCookies,
  ) {}

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  async register(@Body() dto: RegisterDto): Promise<typeof ACCEPTED> {
    await this.account.register(dto);
    return ACCEPTED;
  }

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  verifyEmail(@Body() dto: TokenDto): Promise<void> {
    return this.account.verifyEmail(dto.token);
  }

  @Public()
  @Throttle(EMAIL_LIMIT)
  @Post('resend-verification')
  @HttpCode(HttpStatus.ACCEPTED)
  async resendVerification(@Body() dto: EmailDto): Promise<typeof ACCEPTED> {
    await this.account.resendVerification(dto.email);
    return ACCEPTED;
  }

  @Public()
  @Throttle(EMAIL_LIMIT)
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  async forgotPassword(@Body() dto: EmailDto): Promise<typeof ACCEPTED> {
    await this.account.requestPasswordReset(dto.email);
    return ACCEPTED;
  }

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this.account.resetPassword(dto);
  }

  @ApiBearerAuth()
  @Throttle(STRICT_LIMIT)
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @CurrentUser() user: RequestUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionResponse> {
    const session = await this.account.changePassword(user.id, dto);
    return this.cookies.respondWithSession(res, session);
  }

  @ApiBearerAuth()
  @Throttle(STRICT_LIMIT)
  @Post('2fa/setup')
  @HttpCode(HttpStatus.OK)
  setupTwoFactor(
    @CurrentUser() user: RequestUser,
    @Body() dto: PasswordDto,
  ): Promise<TwoFactorSetup> {
    return this.account.startTwoFactorSetup(user.id, dto.password);
  }

  @ApiBearerAuth()
  @Throttle(STRICT_LIMIT)
  @Post('2fa/enable')
  @HttpCode(HttpStatus.OK)
  async enableTwoFactor(
    @CurrentUser() user: RequestUser,
    @Body() dto: CodeDto,
  ): Promise<{ recoveryCodes: string[] }> {
    return {
      recoveryCodes: await this.account.enableTwoFactor(user.id, dto.code),
    };
  }

  @ApiBearerAuth()
  @Throttle(STRICT_LIMIT)
  @Post('2fa/disable')
  @HttpCode(HttpStatus.NO_CONTENT)
  disableTwoFactor(
    @CurrentUser() user: RequestUser,
    @Body() dto: DisableTwoFactorDto,
  ): Promise<void> {
    return this.account.disableTwoFactor(user.id, dto.password, dto.code);
  }

  @ApiBearerAuth()
  @Throttle(STRICT_LIMIT)
  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAccount(
    @CurrentUser() user: RequestUser,
    @Body() dto: PasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.account.deleteAccount(user.id, dto.password);
    this.cookies.clearSession(res);
  }
}
