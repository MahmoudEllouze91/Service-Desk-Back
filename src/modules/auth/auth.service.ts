import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { hashPassword, verifyPassword } from './password.js';

export const SESSION_COOKIE_NAME = 'service_desk_session';
export const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;

export const publicUserSelect = {
  id: true,
  email: true,
  firstname: true,
  lastname: true,
  role: true,
  createdAt: true,
} as const;

export type PublicUser = {
  id: string;
  email: string;
  firstname: string | null;
  lastname: string | null;
  role: string;
  createdAt: Date;
};

function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { ...publicUserSelect, passwordHash: true },
    });

    let passwordMatches = false;
    if (user?.passwordHash) {
      passwordMatches = await verifyPassword(password, user.passwordHash);
    } else {
      await hashPassword(password);
    }
    if (!user?.passwordHash || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const token = randomBytes(32).toString('base64url');
    await this.prisma.session.create({
      data: {
        tokenHash: hashSessionToken(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
      },
    });

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        firstname: user.firstname,
        lastname: user.lastname,
        role: user.role,
        createdAt: user.createdAt,
      },
    };
  }

  async authenticate(token: string): Promise<PublicUser | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      select: {
        expiresAt: true,
        user: { select: publicUserSelect },
      },
    });

    if (!session) {
      return null;
    }
    if (session.expiresAt <= new Date()) {
      await this.prisma.session.deleteMany({
        where: { tokenHash: hashSessionToken(token) },
      });
      return null;
    }
    return session.user;
  }

  async logout(token: string | undefined): Promise<void> {
    if (token) {
      await this.prisma.session.deleteMany({
        where: { tokenHash: hashSessionToken(token) },
      });
    }
  }
}
