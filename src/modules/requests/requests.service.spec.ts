import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RequestsService } from './requests.service.js';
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

describe('RequestsService', () => {
  let service: RequestsService;
  const transaction = {
    request: {
      findUnique: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    statusHistory: {
      create: vi.fn(),
    },
  };
  const prisma = {
    request: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RequestsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<RequestsService>(RequestsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('fetches a page of requests and the total count from Prisma', async () => {
    const requests = [{ id: 'request-1' }];
    prisma.request.findMany.mockResolvedValue(requests);
    prisma.request.count.mockResolvedValue(21);

    await expect(
      service.findAll({
        page: 2,
        pageSize: 10,
        status: 'NEW',
        urgency: 'HIGH',
        title: 'login',
        sortBy: 'title',
        sortOrder: 'asc',
      }, operator),
    ).resolves.toEqual({
      items: requests,
      page: 2,
      pageSize: 10,
      total: 21,
      totalPages: 3,
    });
    expect(prisma.request.findMany).toHaveBeenCalledWith({
      where: {
        title: { contains: 'login' },
        status: 'NEW',
        urgency: 'HIGH',
      },
      include: {
        userCreator: {
          select: { firstname: true, lastname: true, email: true },
        },
        assignedOperator: {
          select: { firstname: true, lastname: true, email: true },
        },
      },
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
      skip: 10,
      take: 10,
    });
    expect(prisma.request.count).toHaveBeenCalledWith({
      where: {
        title: { contains: 'login' },
        status: 'NEW',
        urgency: 'HIGH',
      },
    });
  });

  it('fetches a request by id', async () => {
    const request = { id: 'request-1' };
    prisma.request.findFirst.mockResolvedValue(request);

    await expect(service.findOne('request-1', operator)).resolves.toBe(request);
    expect(prisma.request.findFirst).toHaveBeenCalledWith({
      where: { id: 'request-1' },
      include: {
        userCreator: {
          select: { firstname: true, lastname: true, email: true },
        },
        assignedOperator: {
          select: { firstname: true, lastname: true, email: true },
        },
        statusHistory: {
          include: {
            assigningUser: {
              select: { firstname: true, lastname: true, email: true },
            },
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
      },
    });
  });

  it('throws not found when a request does not exist', async () => {
    prisma.request.findFirst.mockResolvedValue(null);

    await expect(service.findOne('missing', requester)).rejects.toThrow(
      'Request missing was not found',
    );
    expect(prisma.request.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'missing', userCreatorId: requester.id },
      }),
    );
  });

  it('creates a request with the validated fields', async () => {
    const data = {
      title: 'Cannot sign in',
      description: 'Sign-in fails',
      category: 'Access',
      status: 'NEW' as const,
      urgency: 'HIGH' as const,
    };
    const created = { id: 'request-1', ...data, userCreatorId: requester.id };
    transaction.request.create.mockResolvedValue(created);
    transaction.statusHistory.create.mockResolvedValue({});

    await expect(service.create(data, requester)).resolves.toBe(created);
    expect(transaction.request.create).toHaveBeenCalledWith({
      data: { ...data, userCreatorId: requester.id },
    });
    expect(transaction.statusHistory.create).toHaveBeenCalledWith({
      data: {
        requestId: 'request-1',
        status: 'NEW',
        assigningUserId: null,
      },
    });
  });

  it('does not allow operators to create requests', async () => {
    const data = {
      title: 'Cannot sign in',
      description: 'Sign-in fails',
      category: 'Access',
      status: 'NEW' as const,
      urgency: 'HIGH' as const,
    };

    await expect(service.create(data, operator)).rejects.toThrow(
      'Operators cannot create requests',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('filters operators to assigned requests when requested', async () => {
    prisma.request.findMany.mockResolvedValue([]);
    prisma.request.count.mockResolvedValue(0);

    await service.findAll(
      {
        page: 1,
        pageSize: 10,
        sortBy: 'createdAt',
        sortOrder: 'desc',
        assignedToMe: true,
      },
      operator,
    );

    expect(prisma.request.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { assignedOperatorId: operator.id },
      }),
    );
    expect(prisma.request.count).toHaveBeenCalledWith({
      where: { assignedOperatorId: operator.id },
    });
  });

  it('updates a request by id', async () => {
    const data = { status: 'RESOLVED' as const };
    const updated = { id: 'request-1', ...data };
    prisma.request.update.mockResolvedValue(updated);

    await expect(service.update('request-1', data, operator)).resolves.toBe(updated);
    expect(prisma.request.update).toHaveBeenCalledWith({
      where: { id: 'request-1' },
      data,
    });
  });

  it('advances to the next status and records history without an actor', async () => {
    const request = {
      id: 'request-1',
      status: 'NEW' as const,
      title: 'Cannot sign in',
    };
    transaction.request.findUnique.mockResolvedValue(request);
    transaction.request.updateMany.mockResolvedValue({ count: 1 });
    transaction.statusHistory.create.mockResolvedValue({});

    await expect(service.advanceStatus('request-1', operator)).resolves.toEqual({
      ...request,
      status: 'IN_PROGRESS',
    });
    expect(transaction.request.updateMany).toHaveBeenCalledWith({
      where: { id: 'request-1', status: 'NEW' },
      data: { status: 'IN_PROGRESS' },
    });
    expect(transaction.statusHistory.create).toHaveBeenCalledWith({
      data: {
        requestId: 'request-1',
        status: 'IN_PROGRESS',
        assigningUserId: null,
      },
    });
  });

  it('advances in progress requests to resolved', async () => {
    transaction.request.findUnique.mockResolvedValue({
      id: 'request-1',
      status: 'IN_PROGRESS',
    });
    transaction.request.updateMany.mockResolvedValue({ count: 1 });
    transaction.statusHistory.create.mockResolvedValue({});

    await expect(service.advanceStatus('request-1', operator)).resolves.toMatchObject({
      status: 'RESOLVED',
    });
    expect(transaction.statusHistory.create).toHaveBeenCalledWith({
      data: {
        requestId: 'request-1',
        status: 'RESOLVED',
        assigningUserId: null,
      },
    });
  });

  it('rejects missing, resolved, or concurrently changed requests', async () => {
    transaction.request.findUnique.mockResolvedValueOnce(null);
    await expect(service.advanceStatus('missing', operator)).rejects.toThrow(
      'Request missing was not found',
    );

    transaction.request.findUnique.mockResolvedValueOnce({
      id: 'request-1',
      status: 'RESOLVED',
    });
    await expect(service.advanceStatus('request-1', operator)).rejects.toThrow(
      'A resolved request cannot advance to another status',
    );

    transaction.request.findUnique.mockResolvedValueOnce({
      id: 'request-1',
      status: 'NEW',
    });
    transaction.request.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.advanceStatus('request-1', operator)).rejects.toThrow(
      'The request status changed before this update could be applied',
    );
    expect(transaction.statusHistory.create).not.toHaveBeenCalled();
  });

  it('limits requesters to their requests and denies request mutations', async () => {
    prisma.request.findMany.mockResolvedValue([]);
    prisma.request.count.mockResolvedValue(0);

    await service.findAll(
      {
        page: 1,
        pageSize: 10,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      },
      requester,
    );

    expect(prisma.request.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userCreatorId: requester.id },
      }),
    );
    expect(prisma.request.count).toHaveBeenCalledWith({
      where: { userCreatorId: requester.id },
    });

    await expect(
      service.update('request-1', { assignedOperatorId: 'operator-1' }, requester),
    ).rejects.toThrow('Requesters cannot modify requests');
    await expect(
      service.advanceStatus('request-1', requester),
    ).rejects.toThrow('Requesters cannot modify requests');
    expect(prisma.request.update).not.toHaveBeenCalled();
    expect(transaction.request.findUnique).not.toHaveBeenCalled();
  });
});
