import type { Request } from 'express';
import type { UserRole } from '../users/user.entity.js';

export interface RequestUser {
  id: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user: RequestUser;
}
