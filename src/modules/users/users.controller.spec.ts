import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { AuthService } from '../auth/auth.service.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';

const actorRequest = {
  user: {
    id: 'manager-1',
    email: 'manager@example.com',
    firstname: null,
    lastname: null,
    role: 'MANAGER',
    createdAt: new Date(),
  },
} as AuthenticatedRequest;

describe('UsersController', () => {
  let controller: UsersController;
  const usersService = {
    findAll: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  const callFindAll = () => controller.findAll(actorRequest);
  const callFindOne = (id: string) => controller.findOne(id, actorRequest);
  const callCreate = (body: unknown) => controller.create(body, actorRequest);
  const callUpdate = (id: string, body: unknown) =>
    controller.update(id, body, actorRequest);
  const callRemove = (id: string) => controller.remove(id, actorRequest);

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: usersService },
        { provide: AuthGuard, useValue: { canActivate: vi.fn(() => true) } },
        { provide: AuthService, useValue: { authenticate: vi.fn() } },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('lists and fetches users', async () => {
    const users = [{ id: 'user-1', email: 'user@example.com' }];
    usersService.findAll.mockResolvedValue(users);
    usersService.findOne.mockResolvedValue(users[0]);

    await expect(callFindAll()).resolves.toBe(users);
    await expect(callFindOne('user-1')).resolves.toBe(users[0]);
    expect(usersService.findAll).toHaveBeenCalledWith(actorRequest.user);
    expect(usersService.findOne).toHaveBeenCalledWith('user-1', actorRequest.user);
  });

  it('creates a user after validating its fields', async () => {
    const body = {
      email: ' person@example.com ',
      firstname: 'Person',
      role: 'REQUESTER',
    };
    const created = { id: 'user-1', ...body, email: 'person@example.com' };
    usersService.create.mockResolvedValue(created);

    await expect(callCreate(body)).resolves.toBe(created);
    expect(usersService.create).toHaveBeenCalledWith({
      email: 'person@example.com',
      firstname: 'Person',
      lastname: undefined,
      role: 'REQUESTER',
    }, actorRequest.user);
  });

  it('updates and deletes users', async () => {
    const body = { role: 'OPERATOR' };
    usersService.update.mockResolvedValue({ id: 'user-1', ...body });
    usersService.remove.mockResolvedValue({ id: 'user-1' });

    await expect(callUpdate('user-1', body)).resolves.toEqual({
      id: 'user-1',
      role: 'OPERATOR',
    });
    expect(usersService.update).toHaveBeenCalledWith('user-1', body, actorRequest.user);
    await expect(callRemove('user-1')).resolves.toEqual({
      id: 'user-1',
    });
    expect(usersService.remove).toHaveBeenCalledWith(
      'user-1',
      actorRequest.user,
    );
  });

  it('rejects invalid user fields and empty identifiers', () => {
    expect(() =>
      callCreate({ email: 'not-an-email', role: 'REQUESTER' }),
    ).toThrow('email must be a valid email address');
    expect(() =>
      callCreate({ email: 'user@example.com', role: 'INVALID' }),
    ).toThrow('role must be one of');
    expect(() => callUpdate('user-1', {})).toThrow(
      'At least one user field is required',
    );
    expect(() => callFindOne(' ')).toThrow(
      'User id must be a non-empty string',
    );
    expect(usersService.create).not.toHaveBeenCalled();
    expect(usersService.update).not.toHaveBeenCalled();
  });
});
