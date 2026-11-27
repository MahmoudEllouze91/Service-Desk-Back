import { Test, TestingModule } from '@nestjs/testing';
import { StatusHistoryController } from './status-history.controller.js';
import { StatusHistoryService } from './status-history.service.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { AuthService } from '../auth/auth.service.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';

const actor = {
  id: 'operator-1',
  email: 'operator@example.com',
  firstname: null,
  lastname: null,
  role: 'OPERATOR',
  createdAt: new Date(),
};
const actorRequest = { user: actor } as AuthenticatedRequest;

describe('StatusHistoryController', () => {
  let controller: StatusHistoryController;
  const statusHistoryService = {
    findAll: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
  };
  const callFindAll = (requestId?: string) =>
    controller.findAll(requestId, actorRequest);
  const callFindOne = (id: string) => controller.findOne(id, actorRequest);
  const callCreate = (body: unknown) =>
    controller.create(body, actorRequest);

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [StatusHistoryController],
      providers: [
        { provide: StatusHistoryService, useValue: statusHistoryService },
        { provide: AuthGuard, useValue: { canActivate: vi.fn(() => true) } },
        { provide: AuthService, useValue: { authenticate: vi.fn() } },
      ],
    }).compile();

    controller = module.get<StatusHistoryController>(StatusHistoryController);
  });

  it('lists all history or filters by request id', async () => {
    statusHistoryService.findAll.mockResolvedValue([]);

    await callFindAll();
    expect(statusHistoryService.findAll).toHaveBeenCalledWith(undefined, actor);
    await callFindAll('request-1');
    expect(statusHistoryService.findAll).toHaveBeenLastCalledWith('request-1', actor);
    expect(() => callFindAll(' ')).toThrow(
      'Request id must be a non-empty string',
    );
  });

  it('gets one status history record', async () => {
    const history = { id: 'history-1', status: 'NEW' };
    statusHistoryService.findOne.mockResolvedValue(history);

    await expect(callFindOne('history-1')).resolves.toBe(history);
    expect(statusHistoryService.findOne).toHaveBeenCalledWith('history-1', actor);
    expect(() => callFindOne(' ')).toThrow(
      'Status history id must be a non-empty string',
    );
  });

  it('validates and creates a history record', async () => {
    const data = {
      status: 'RESOLVED',
      requestId: 'request-1',
      assigningUserId: 'user-1',
    };
    statusHistoryService.create.mockResolvedValue({ id: 'history-1', ...data });

    await expect(callCreate(data)).resolves.toEqual({
      id: 'history-1',
      ...data,
    });
    expect(statusHistoryService.create).toHaveBeenCalledWith(data, actor);
    expect(() => callCreate({ ...data, status: 'INVALID' })).toThrow(
      'status must be one of',
    );
    expect(() => callCreate({ ...data, unexpected: true })).toThrow(
      'Unknown status history field(s): unexpected',
    );
    expect(statusHistoryService.create).toHaveBeenCalledTimes(1);
  });

  it('allows status history creation without an actor', async () => {
    const data = {
      status: 'IN_PROGRESS',
      requestId: 'request-1',
    };
    statusHistoryService.create.mockResolvedValue({ id: 'history-2', ...data });

    await expect(callCreate(data)).resolves.toEqual({
      id: 'history-2',
      ...data,
    });
    expect(statusHistoryService.create).toHaveBeenCalledWith(data, actor);
  });
});
