import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StatusHistoryService } from './status-history.service.js';
import type { PublicUser } from '../auth/auth.service.js';

const requester: PublicUser = {
  id: 'requester-1',
  email: 'requester@example.com',
  firstname: null,
  lastname: null,
  role: 'REQUESTER',
  createdAt: new Date(),
};
const operator: PublicUser = { ...requester, id: 'operator-1', role: 'OPERATOR' };

describe('StatusHistoryService', () => {
  let service: StatusHistoryService;
  const prisma = {
    statusHistory: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StatusHistoryService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<StatusHistoryService>(StatusHistoryService);
  });

  it('lists status history in chronological order, optionally by request', async () => {
    prisma.statusHistory.findMany.mockResolvedValue([]);

    await expect(service.findAll('request-1', operator)).resolves.toEqual([]);
    expect(prisma.statusHistory.findMany).toHaveBeenCalledWith({
      where: { requestId: 'request-1' },
      include: {
        request: { select: { id: true, title: true } },
        assigningUser: {
          select: { id: true, firstname: true, lastname: true, email: true },
        },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    await service.findAll(undefined, operator);
    expect(prisma.statusHistory.findMany).toHaveBeenLastCalledWith({
      where: {},
      include: {
        request: { select: { id: true, title: true } },
        assigningUser: {
          select: { id: true, firstname: true, lastname: true, email: true },
        },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  });

  it('fetches a history record and reports missing records', async () => {
    const history = { id: 'history-1', status: 'NEW' };
    prisma.statusHistory.findFirst
      .mockResolvedValueOnce(history)
      .mockResolvedValueOnce(null);

    await expect(service.findOne('history-1', operator)).resolves.toBe(history);
    await expect(service.findOne('missing', requester)).rejects.toThrow(
      'Status history missing was not found',
    );
    expect(prisma.statusHistory.findFirst).toHaveBeenCalledWith({
      where: { id: 'history-1' },
      include: {
        request: { select: { id: true, title: true } },
        assigningUser: {
          select: { id: true, firstname: true, lastname: true, email: true },
        },
      },
    });
  });

  it('creates a status history record with its related request and user', async () => {
    const data = {
      status: 'IN_PROGRESS' as const,
      requestId: 'request-1',
      assigningUserId: 'user-1',
    };
    const history = { id: 'history-1', ...data };
    prisma.statusHistory.create.mockResolvedValue(history);

    await expect(service.create(data, operator)).resolves.toBe(history);
    expect(prisma.statusHistory.create).toHaveBeenCalledWith({
      data,
      include: {
        request: { select: { id: true, title: true } },
        assigningUser: {
          select: { id: true, firstname: true, lastname: true, email: true },
        },
      },
    });
  });

  it('limits requesters to their own request history and denies history creation', async () => {
    prisma.statusHistory.findMany.mockResolvedValue([]);

    await service.findAll(undefined, requester);
    expect(prisma.statusHistory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          request: { is: { userCreatorId: requester.id } },
        },
      }),
    );

    await expect(
      service.create(
        {
          status: 'NEW',
          requestId: 'request-1',
        },
        requester,
      ),
    ).rejects.toThrow('Requesters cannot create status history');
    expect(prisma.statusHistory.create).not.toHaveBeenCalled();
  });
});
