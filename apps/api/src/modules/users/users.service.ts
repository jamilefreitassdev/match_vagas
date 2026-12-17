import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type Repository } from 'typeorm';
import { User, UserRole } from './user.entity.js';

export interface CreateUserInput {
  email: string;
  name: string;
  passwordHash: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: Date;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOneBy({ email: email.toLowerCase() });
  }

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  create(input: CreateUserInput): Promise<User> {
    const user = this.users.create({
      ...input,
      email: input.email.toLowerCase(),
      role: UserRole.User,
    });
    return this.users.save(user);
  }

  async markEmailVerified(id: string): Promise<void> {
    await this.users.update(
      { id, emailVerifiedAt: IsNull() },
      { emailVerifiedAt: new Date() },
    );
  }

  async updatePassword(id: string, passwordHash: string): Promise<void> {
    await this.users.update(
      { id },
      { passwordHash, passwordChangedAt: new Date() },
    );
  }

  async remove(id: string): Promise<void> {
    await this.users.delete({ id });
  }

  static toPublic(user: User): PublicUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerifiedAt !== null,
      twoFactorEnabled: user.totpEnabledAt !== null,
      createdAt: user.createdAt,
    };
  }
}
