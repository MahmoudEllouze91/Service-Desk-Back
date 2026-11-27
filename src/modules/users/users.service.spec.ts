import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UsersService } from './users.service.js';
import type { PublicUser } from '../auth/auth.service.js';

const manager: PublicUser = {
  id: 'manager-1',
  email: 'manager@example.com',
  firstname: null,
  lastname: null,
  role: 'MANAGER',
  createdAt: new Date(),
};
const requester: PublicUser = { ...manager, id: 'requester-1', role: 'REQUESTER' };

describe('UsersService', () => {
  let service: UsersService;
  const prisma = {
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('lists users ordered by email', async () => {
    const users = [{ id: 'user-1', email: 'user@example.com' }];
    prisma.user.findMany.mockResolvedValue(users);

    await expect(service.findAll(manager)).resolves.toBe(users);
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      orderBy: { email: 'asc' },
      select: {
        id: true,
        email: true,
        firstname: true,
        lastname: true,
        role: true,
        createdAt: true,
      },
    });
  });

  it('fetches a user by id and reports missing users', async () => {
    const user = { id: 'user-1', email: 'user@example.com' };
    prisma.user.findUnique
      .mockResolvedValueOnce(user)
      .mockResolvedValueOnce(null);

    await expect(service.findOne('user-1', manager)).resolves.toBe(user);
    await expect(service.findOne('missing', manager)).rejects.toThrow(
      'User missing was not found',
    );
  });

  it('creates, updates, and deletes users', async () => {
    const data = {
      email: 'new@example.com',
      firstname: 'New',
      role: 'REQUESTER' as const,
    };
    const created = { id: 'user-1', ...data };
    const update = { firstname: 'Updated' };
    const updated = { ...created, ...update };
    prisma.user.create.mockResolvedValue(created);
    prisma.user.update.mockResolvedValue(updated);
    prisma.user.delete.mockResolvedValue(updated);

    await expect(service.create(data, manager)).resolves.toBe(created);
    expect(prisma.user.create).toHaveBeenCalledWith({
      data,
      select: {
        id: true,
        email: true,
        firstname: true,
        lastname: true,
        role: true,
        createdAt: true,
      },
    });
    await expect(service.update('user-1', update, manager)).resolves.toBe(updated);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: update,
      select: {
        id: true,
        email: true,
        firstname: true,
        lastname: true,
        role: true,
        createdAt: true,
      },
    });
    await expect(service.remove('user-1', manager)).resolves.toBe(updated);
    expect(prisma.user.delete).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      select: {
        id: true,
        email: true,
        firstname: true,
        lastname: true,
        role: true,
        createdAt: true,
      },
    });
  });

  it('prevents requesters from listing users or managing accounts', async () => {
    expect(() => service.findAll(requester)).toThrow(
      'Requesters cannot list users',
    );
    await expect(
      service.update('requester-1', { role: 'MANAGER' }, requester),
    ).rejects.toThrow('Only managers can manage users');
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
