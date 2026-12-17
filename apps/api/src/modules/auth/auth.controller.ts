import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { PublicUser } from '../users/users.service.js';
import { AuthCookies, type SessionResponse } from './auth-cookies.js';
import { AuthService } from './auth.service.js';
import type { RequestUser } from './auth.types.js';
import { CurrentUser, Public } from './decorators.js';
import { TwoFactorLoginDto } from './dto/account.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { OriginGuard } from './origin.guard.js';

export const STRICT_LIMIT = { default: { limit: 5, ttl: 60_000 } };

type LoginResponse =
  SessionResponse | { twoFactorRequired: true; challengeToken: string };

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookies: AuthCookies,
  ) {}

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const result = await this.auth.login(dto, this.cookies.readDevice(req));
    if (result.kind === 'two-factor') {
      return { twoFactorRequired: true, challengeToken: result.challengeToken };
    }
    return this.cookies.respondWithSession(res, result.session);
  }

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('2fa/login')
  @HttpCode(HttpStatus.OK)
  async twoFactorLogin(
    @Body() dto: TwoFactorLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionResponse> {
    const session = await this.auth.completeTwoFactorLogin(
      dto.challengeToken,
      dto.code,
      this.cookies.readDevice(req),
    );
    return this.cookies.respondWithSession(res, session);
  }

  @Public()
  @UseGuards(OriginGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionResponse> {
    try {
      const session = await this.auth.refresh(this.cookies.readRefresh(req));
      return this.cookies.respondWithSession(res, session);
    } catch (error) {
      this.cookies.clearSession(res);
      throw error;
    }
  }

  @Public()
  @UseGuards(OriginGuard)
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(this.cookies.readRefresh(req));
    this.cookies.clearSession(res);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: RequestUser): Promise<PublicUser> {
    return this.auth.me(user.id);
  }
}
