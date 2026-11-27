import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { hashPassword } from './password.js';

describe('AuthService', () => {
  let service: AuthService;
  const prisma = {
    user: { findUnique: vi.fn() },
    session: {
      create: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [AuthService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('creates a session and returns only safe user fields on successful login', async () => {
    const passwordHash = await hashPassword('a-long-enough-password');
    const user = {
      id: 'user-1',
      email: 'person@example.com',
      firstname: 'Person',
      lastname: null,
      role: 'REQUESTER',
      createdAt: new Date(),
      passwordHash,
    };
    prisma.user.findUnique.mockResolvedValue(user);
    prisma.session.create.mockResolvedValue({});

    const result = await service.login(user.email, 'a-long-enough-password');

    expect(result.token).toHaveLength(43);
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(prisma.session.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: user.id,
        tokenHash: expect.any(String),
        expiresAt: expect.any(Date),
      }),
    });
  });

  it('uses the same unauthorized response for unknown and unprovisioned users', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.login('missing@example.com', 'password')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    prisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      passwordHash: null,
    });
    await expect(service.login('unprovisioned@example.com', 'password')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
