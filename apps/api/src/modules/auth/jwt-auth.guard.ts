import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UsersService } from '../users/users.service.js';
import { IS_PUBLIC_KEY } from './auth.constants.js';
import type { AuthenticatedRequest } from './auth.types.js';
import { TokenService } from './token.service.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token, ...rest] =
      request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token || rest.length > 0) {
      throw new UnauthorizedException('Autenticação necessária');
    }

    const payload = await this.tokens.verifyAccessToken(token);
    const user = await this.users.findById(payload.sub);
    const passwordChanged =
      user !== null &&
      user.passwordChangedAt.getTime() !== payload.passwordVersion;
    if (!user || passwordChanged) {
      throw new UnauthorizedException('Sessão inválida ou expirada');
    }

    request.user = { id: user.id, role: user.role };
    return true;
  }
}
