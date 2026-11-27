import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { CreateStatusHistoryDto } from './status-history.dto.js';
import type { PublicUser } from '../auth/auth.service.js';

const historyRelations = {
  request: { select: { id: true, title: true } },
  assigningUser: {
    select: { id: true, firstname: true, lastname: true, email: true },
  },
} as const;

@Injectable()
export class StatusHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(requestId: string | undefined, actor: PublicUser) {
    return this.prisma.statusHistory.findMany({
      where: {
        ...(requestId ? { requestId } : {}),
        ...(actor.role === 'REQUESTER'
          ? { request: { is: { userCreatorId: actor.id } } }
          : {}),
      },
      include: historyRelations,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  async findOne(id: string, actor: PublicUser) {
    const history = await this.prisma.statusHistory.findFirst({
      where: {
        id,
        ...(actor.role === 'REQUESTER'
          ? { request: { is: { userCreatorId: actor.id } } }
          : {}),
      },
      include: historyRelations,
    });
    if (!history) {
      throw new NotFoundException(`Status history ${id} was not found`);
    }
    return history;
  }

  async create(data: CreateStatusHistoryDto, actor: PublicUser) {
    if (actor.role === 'REQUESTER') {
      throw new ForbiddenException('Requesters cannot create status history');
    }
    try {
      return await this.prisma.statusHistory.create({
        data,
        include: historyRelations,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new BadRequestException(
          'The referenced request or assigning user does not exist',
        );
      }
      throw error;
    }
  }
}
