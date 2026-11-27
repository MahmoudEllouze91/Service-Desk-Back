import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  AuthGuard,
  type AuthenticatedRequest,
} from '../auth/auth.guard.js';
import {
  validateCreateStatusHistory,
  validateRequestId,
  validateStatusHistoryId,
} from './status-history.dto.js';
import { StatusHistoryService } from './status-history.service.js';

@Controller('status-history')
@UseGuards(AuthGuard)
export class StatusHistoryController {
  constructor(private readonly statusHistoryService: StatusHistoryService) {}

  @Get()
  findAll(
    @Query('requestId') requestId: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.statusHistoryService.findAll(
      requestId === undefined ? undefined : validateRequestId(requestId),
      request.user,
    );
  }

  @Get(':id')
  findOne(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.statusHistoryService.findOne(
      validateStatusHistoryId(id),
      request.user,
    );
  }

  @Post()
  create(
    @Body() body: unknown,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.statusHistoryService.create(
      validateCreateStatusHistory(body),
      request.user,
    );
  }
}
