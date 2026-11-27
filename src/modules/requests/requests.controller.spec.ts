import { Test, TestingModule } from '@nestjs/testing';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';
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

describe('RequestsController', () => {
  let controller: RequestsController;
  const requestsService = {
    findAll: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    advanceStatus: vi.fn(),
  };
  const callFindAll = (
    ...query: [
      string?,
      string?,
      string?,
      string?,
      string?,
      string?,
      string?,
      string?,
    ]
  ) => controller.findAll(actorRequest, ...query);
  const callFindOne = (id: string) => controller.findOne(id, actorRequest);
  const callCreate = (body: unknown) =>
    controller.create(body, actorRequest);
  const callUpdate = (id: string, body: unknown) =>
    controller.update(id, body, actorRequest);
  const callAdvanceStatus = (id: string) =>
    controller.advanceStatus(id, actorRequest);

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RequestsController],
      providers: [
        { provide: RequestsService, useValue: requestsService },
        { provide: AuthGuard, useValue: { canActivate: vi.fn(() => true) } },
        { provide: AuthService, useValue: { authenticate: vi.fn() } },
      ],
    }).compile();

    controller = module.get<RequestsController>(RequestsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('returns all requests from the service', async () => {
    const result = {
      items: [{ id: 'request-1' }],
      page: 1,
      pageSize: 10,
      total: 1,
      totalPages: 1,
    };
    requestsService.findAll.mockResolvedValue(result);

    await expect(callFindAll()).resolves.toBe(result);
    expect(requestsService.findAll).toHaveBeenCalledWith({
      page: 1,
      pageSize: 10,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    }, actor);
  });

  it('passes validated pagination query parameters to the service', async () => {
    requestsService.findAll.mockResolvedValue({});

    await callFindAll('3', '25');

    expect(requestsService.findAll).toHaveBeenCalledWith({
      page: 3,
      pageSize: 25,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    }, actor);
  });

  it('passes validated filters and sorting parameters to the service', async () => {
    requestsService.findAll.mockResolvedValue({});

    await callFindAll(
      '2',
      '10',
      'printer',
      'IN_PROGRESS',
      'title',
      'asc',
      'HIGH',
    );

    expect(requestsService.findAll).toHaveBeenCalledWith({
      page: 2,
      pageSize: 10,
      title: 'printer',
      status: 'IN_PROGRESS',
      urgency: 'HIGH',
      sortBy: 'title',
      sortOrder: 'asc',
    }, actor);
  });

  it('passes the assigned-to-me filter to the service', async () => {
    requestsService.findAll.mockResolvedValue({});

    await callFindAll(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      'true',
    );

    expect(requestsService.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ assignedToMe: true }),
      actor,
    );
  });

  it('rejects invalid pagination query parameters', () => {
    expect(() => callFindAll('0', '10')).toThrow(
      'page must be a positive integer',
    );
    expect(() => callFindAll('1', '101')).toThrow(
      'pageSize must not exceed 100',
    );
    expect(() => callFindAll('1', '10', undefined, 'INVALID')).toThrow(
      'status must be one of:',
    );
    expect(() =>
      callFindAll('1', '10', undefined, undefined, 'unknown'),
    ).toThrow('sortBy must be one of:');
    expect(() =>
      callFindAll('1', '10', undefined, undefined, 'title', 'sideways'),
    ).toThrow('sortOrder must be one of:');
    expect(() =>
      callFindAll(
        '1',
        '10',
        undefined,
        undefined,
        undefined,
        undefined,
        'URGENT',
      ),
    ).toThrow('urgency must be one of:');
    expect(() =>
      callFindAll(
        '1',
        '10',
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        'yes',
      ),
    ).toThrow('assignedToMe must be true or false');
    expect(requestsService.findAll).not.toHaveBeenCalled();
  });

  it('returns a request by id', async () => {
    const request = { id: 'request-1' };
    requestsService.findOne.mockResolvedValue(request);

    await expect(callFindOne('request-1')).resolves.toBe(request);
    expect(requestsService.findOne).toHaveBeenCalledWith('request-1', actor);
  });

  it('creates a request after validating its fields', async () => {
    const body = {
      title: 'Cannot sign in',
      description: 'Sign-in fails',
      category: 'Access',
      status: 'NEW',
      urgency: 'HIGH',
    };
    const created = { id: 'request-1', ...body };
    requestsService.create.mockResolvedValue(created);

    await expect(callCreate(body)).resolves.toBe(created);
    expect(requestsService.create).toHaveBeenCalledWith(body, actor);
    expect(() => callCreate({ ...body, userCreatorId: 'other-user' })).toThrow(
      'Unknown request field(s): userCreatorId',
    );
  });

  it('rejects invalid create fields', () => {
    expect(() =>
      callCreate({
        title: ' ',
        description: 'Sign-in fails',
        category: 'Access',
        status: 'INVALID',
        urgency: 'HIGH',
      }),
    ).toThrow('title must be a non-empty string');
    expect(requestsService.create).not.toHaveBeenCalled();
  });

  it('enforces title and description length limits when creating a request', () => {
    const request = {
      title: 'Valid title',
      description: 'A valid request description',
      category: 'Access',
      status: 'NEW',
      urgency: 'HIGH',
    };

    for (const title of ['ab', 't'.repeat(101)]) {
      expect(() => callCreate({ ...request, title })).toThrow(
        'title must be between 3 and 100 characters',
      );
    }
    for (const description of ['short', 'd'.repeat(2001)]) {
      expect(() =>
        callCreate({ ...request, description }),
      ).toThrow('description must be between 10 and 2000 characters');
    }
    expect(requestsService.create).not.toHaveBeenCalled();
  });

  it('trims valid title and description when creating a request', async () => {
    requestsService.create.mockResolvedValue({});

    await callCreate({
      title: '  Valid title  ',
      description: '  A valid request description  ',
      category: 'Access',
      status: 'NEW',
      urgency: 'HIGH',
    });

    expect(requestsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Valid title',
        description: 'A valid request description',
      }),
      actor,
    );
  });

  it('updates a request after validating its fields', async () => {
    const body = { status: 'IN_PROGRESS', assignedOperatorId: null };
    const updated = { id: 'request-1', ...body };
    requestsService.update.mockResolvedValue(updated);

    await expect(callUpdate('request-1', body)).resolves.toBe(updated);
    expect(requestsService.update).toHaveBeenCalledWith('request-1', body, actor);
  });

  it('advances the status of a request by id', async () => {
    const updated = { id: 'request-1', status: 'IN_PROGRESS' };
    requestsService.advanceStatus.mockResolvedValue(updated);

    await expect(callAdvanceStatus('request-1')).resolves.toBe(updated);
    expect(requestsService.advanceStatus).toHaveBeenCalledWith('request-1', actor);
    expect(() => callAdvanceStatus(' ')).toThrow(
      'Request id must be a non-empty string',
    );
  });

  it('rejects empty or invalid update fields', () => {
    expect(() => callUpdate('request-1', {})).toThrow(
      'At least one request field is required',
    );
    expect(() => callUpdate('request-1', { urgency: 'URGENT' })).toThrow(
      'urgency must be one of',
    );
    expect(requestsService.update).not.toHaveBeenCalled();
  });

  it('enforces title and description length limits when updating a request', () => {
    expect(() => callUpdate('request-1', { title: 'ab' })).toThrow(
      'title must be between 3 and 100 characters',
    );
    expect(() =>
      callUpdate('request-1', { description: 'too short' }),
    ).toThrow('description must be between 10 and 2000 characters');
    expect(requestsService.update).not.toHaveBeenCalled();
  });
});
