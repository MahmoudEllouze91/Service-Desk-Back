import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { publicUserSelect } from '../auth/auth.service.js';
import type { CreateUserDto, UpdateUserDto } from './users.dto.js';
import type { PublicUser } from '../auth/auth.service.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(actor: PublicUser) {
    if (actor.role === 'REQUESTER') {
      throw new ForbiddenException('Requesters cannot list users');
    }
    return this.prisma.user.findMany({
      orderBy: { email: 'asc' },
      select: publicUserSelect,
    });
  }

  async findOne(id: string, actor: PublicUser) {
    if (actor.role === 'REQUESTER' && actor.id !== id) {
      throw new NotFoundException(`User ${id} was not found`);
    }
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: publicUserSelect,
    });
    if (!user) {
      throw new NotFoundException(`User ${id} was not found`);
    }
    return user;
  }

  async create(data: CreateUserDto, actor: PublicUser) {
    this.requireManager(actor);
    try {
      return await this.prisma.user.create({
        data,
        select: publicUserSelect,
      });
    } catch (error) {
      this.throwForUserConflict(error);
      throw error;
    }
  }

  async update(id: string, data: UpdateUserDto, actor: PublicUser) {
    this.requireManager(actor);
    try {
      return await this.prisma.user.update({
        where: { id },
        data,
        select: publicUserSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException(`User ${id} was not found`);
      }
      this.throwForUserConflict(error);
      throw error;
    }
  }

  async remove(id: string, actor: PublicUser) {
    this.requireManager(actor);
    try {
      return await this.prisma.user.delete({
        where: { id },
        select: publicUserSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException(`User ${id} was not found`);
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'This user cannot be deleted because they are referenced by existing records',
        );
      }
      throw error;
    }
  }

  private throwForUserConflict(error: unknown): void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('A user with this email already exists');
    }
  }

  private requireManager(actor: PublicUser): void {
    if (actor.role !== 'MANAGER') {
      throw new ForbiddenException('Only managers can manage users');
    }
  }
}
