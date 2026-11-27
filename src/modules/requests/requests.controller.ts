import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthenticatedRequest } from '../auth/auth.guard.js';
import { RequestsService } from './requests.service.js';
import {
  validateCreateRequest,
  validateRequestPagination,
  validateRequestId,
  validateUpdateRequest,
} from './requests.dto.js';

@Controller('requests')
@UseGuards(AuthGuard)
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @Get()
  findAll(
    @Req() request: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('title') title?: string,
    @Query('status') status?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: string,
    @Query('urgency') urgency?: string,
    @Query('assignedToMe') assignedToMe?: string,
  ) {
    return this.requestsService.findAll(
      validateRequestPagination(
        page,
        pageSize,
        title,
        status,
        sortBy,
        sortOrder,
        urgency,
        assignedToMe,
      ),
      request.user,
    );
  }

  @Get(':id')
  findOne(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.requestsService.findOne(
      validateRequestId(id),
      request.user,
    );
  }

  @Post()
  create(
    @Body() body: unknown,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.requestsService.create(
      validateCreateRequest(body),
      request.user,
    );
  }

  @Post(':id/advance-status')
  advanceStatus(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.requestsService.advanceStatus(
      validateRequestId(id),
      request.user,
    );
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.requestsService.update(
      validateRequestId(id),
      validateUpdateRequest(body),
      request.user,
    );
  }
}
