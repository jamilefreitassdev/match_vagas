import { Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { AppConfigService } from '../../config/app-config.service.js';
import { REFRESH_COOKIE, REFRESH_COOKIE_PATH } from './auth.constants.js';
import type { AuthSession } from './auth.service.js';
import {
  DEVICE_COOKIE,
  DEVICE_COOKIE_MAX_AGE_MS,
} from './devices/device-trust.service.js';
import type { PublicUser } from '../users/users.service.js';

export interface SessionResponse {
  user: PublicUser;
  accessToken: string;
}

@Injectable()
export class AuthCookies {
  constructor(private readonly config: AppConfigService) {}

  respondWithSession(res: Response, session: AuthSession): SessionResponse {
    res.cookie(REFRESH_COOKIE, session.refreshToken, {
      ...this.options(),
      expires: session.refreshTokenExpiresAt,
    });
    res.cookie(DEVICE_COOKIE, session.deviceToken, {
      ...this.options(),
      maxAge: DEVICE_COOKIE_MAX_AGE_MS,
    });
    return { user: session.user, accessToken: session.accessToken };
  }

  clearSession(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, this.options());
  }

  readRefresh(req: Request): string | undefined {
    return this.read(req, REFRESH_COOKIE);
  }

  readDevice(req: Request): string | undefined {
    return this.read(req, DEVICE_COOKIE);
  }

  private read(req: Request, name: string): string | undefined {
    const value: unknown = req.cookies?.[name];
    return typeof value === 'string' ? value : undefined;
  }

  private options(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.isProduction,
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
    };
  }
}
