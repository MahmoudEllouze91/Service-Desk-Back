import { BadRequestException } from '@nestjs/common';
import {
  RequestStatus,
  Urgency,
} from '../../generated/prisma/client.js';

export interface CreateRequestDto {
  title: string;
  description: string;
  category: string;
  status: RequestStatus;
  urgency: Urgency;
}

function parseAssignedToMe(value?: string): boolean {
  if (value === undefined || value === 'false') {
    return false;
  }
  if (value === 'true') {
    return true;
  }
  throw new BadRequestException('assignedToMe must be true or false');
}

export interface UpdateRequestDto {
  title?: string;
  description?: string;
  category?: string;
  status?: RequestStatus;
  urgency?: Urgency;
  assignedOperatorId?: string | null;
}

export interface RequestPagination {
  page: number;
  pageSize: number;
  title?: string;
  status?: RequestStatus;
  urgency?: Urgency;
  sortBy: RequestSortBy;
  sortOrder: RequestSortOrder;
  assignedToMe?: boolean;
}

export type RequestSortBy = 'createdAt' | 'title' | 'status';
export type RequestSortOrder = 'asc' | 'desc';

const defaultPage = 1;
const defaultPageSize = 10;
const maxPageSize = 100;
const titleLength = { min: 3, max: 100 };
const descriptionLength = { min: 10, max: 2000 };

const createFields = [
  'title',
  'description',
  'category',
  'status',
  'urgency',
] as const;

const updateFields = [
  'title',
  'description',
  'category',
  'status',
  'urgency',
  'assignedOperatorId',
] as const;

function requireObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Request body must be an object');
  }
  return value as Record<string, unknown>;
}

function rejectUnknownFields(
  body: Record<string, unknown>,
  allowedFields: readonly string[],
): void {
  const unknownFields = Object.keys(body).filter(
    (field) => !allowedFields.includes(field),
  );
  if (unknownFields.length > 0) {
    throw new BadRequestException(
      `Unknown request field(s): ${unknownFields.join(', ')}`,
    );
  }
}

function requireString(
  body: Record<string, unknown>,
  field: string,
): string {
  const value = body[field];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException(`${field} must be a non-empty string`);
  }
  return value;
}

function requireRequestText(
  body: Record<string, unknown>,
  field: 'title' | 'description',
): string {
  const value = requireString(body, field).trim();
  const limits = field === 'title' ? titleLength : descriptionLength;
  if (value.length < limits.min || value.length > limits.max) {
    throw new BadRequestException(
      `${field} must be between ${limits.min} and ${limits.max} characters`,
    );
  }
  return value;
}

function requireEnum<T extends string>(
  body: Record<string, unknown>,
  field: string,
  values: Record<string, T>,
): T {
  const value = body[field];
  const allowedValue = Object.values(values).find(
    (candidate) => candidate === value,
  );
  if (typeof value !== 'string' || allowedValue === undefined) {
    throw new BadRequestException(
      `${field} must be one of: ${Object.values(values).join(', ')}`,
    );
  }
  return allowedValue;
}

function optionalAssignedOperatorId(
  body: Record<string, unknown>,
): string | null | undefined {
  if (!Object.hasOwn(body, 'assignedOperatorId')) {
    return undefined;
  }
  if (body.assignedOperatorId === null) {
    return null;
  }
  return requireString(body, 'assignedOperatorId');
}

export function validateRequestId(id: string): string {
  if (id.trim().length === 0) {
    throw new BadRequestException('Request id must be a non-empty string');
  }
  return id;
}

function parsePositiveInteger(value: unknown, field: string): number {
  if (value === undefined) {
    return field === 'page' ? defaultPage : defaultPageSize;
  }

  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new BadRequestException(`${field} must be a positive integer`);
  }

  const parsedValue = Number(value);
  if (!Number.isSafeInteger(parsedValue) || parsedValue < 1) {
    throw new BadRequestException(`${field} must be a positive integer`);
  }
  return parsedValue;
}

export function validateRequestPagination(
  pageValue?: string,
  pageSizeValue?: string,
  titleValue?: string,
  statusValue?: string,
  sortByValue?: string,
  sortOrderValue?: string,
  urgencyValue?: string,
  assignedToMeValue?: string,
): RequestPagination {
  const page = parsePositiveInteger(pageValue, 'page');
  const pageSize = parsePositiveInteger(pageSizeValue, 'pageSize');

  if (pageSize > maxPageSize) {
    throw new BadRequestException(`pageSize must not exceed ${maxPageSize}`);
  }
  if (!Number.isSafeInteger((page - 1) * pageSize)) {
    throw new BadRequestException('page is too large');
  }

  const title = parseOptionalQueryString(titleValue, 'title')?.trim();
  const status = statusValue
    ? requireQueryEnum(statusValue, 'status', RequestStatus)
    : undefined;
  const urgency = urgencyValue
    ? requireQueryEnum(urgencyValue, 'urgency', Urgency)
    : undefined;
  const allowedSortFields: RequestSortBy[] = ['createdAt', 'title', 'status'];
  const sortBy = allowedSortFields.find(
    (field) => field === (sortByValue ?? 'createdAt'),
  );
  if (!sortBy) {
    throw new BadRequestException(
      'sortBy must be one of: createdAt, title, status',
    );
  }
  const sortOrder = sortOrderValue ?? 'desc';
  if (sortOrder !== 'asc' && sortOrder !== 'desc') {
    throw new BadRequestException('sortOrder must be one of: asc, desc');
  }
  const assignedToMe = parseAssignedToMe(assignedToMeValue);

  return {
    page,
    pageSize,
    ...(title ? { title } : {}),
    ...(status ? { status } : {}),
    ...(urgency ? { urgency } : {}),
    sortBy,
    sortOrder,
    ...(assignedToMe ? { assignedToMe: true } : {}),
  };
}

function parseOptionalQueryString(value: unknown, field: string) {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} must be a string`);
  }
  return value;
}

function requireQueryEnum<T extends string>(
  value: unknown,
  field: string,
  values: Record<string, T>,
): T {
  const allowedValue =
    typeof value === 'string'
      ? Object.values(values).find((candidate) => candidate === value)
      : undefined;
  if (allowedValue === undefined) {
    throw new BadRequestException(
      `${field} must be one of: ${Object.values(values).join(', ')}`,
    );
  }
  return allowedValue;
}

export function validateCreateRequest(value: unknown): CreateRequestDto {
  const body = requireObject(value);
  rejectUnknownFields(body, createFields);

  return {
    title: requireRequestText(body, 'title'),
    description: requireRequestText(body, 'description'),
    category: requireString(body, 'category'),
    status: requireEnum(body, 'status', RequestStatus),
    urgency: requireEnum(body, 'urgency', Urgency),
  };
}

export function validateUpdateRequest(value: unknown): UpdateRequestDto {
  const body = requireObject(value);
  rejectUnknownFields(body, updateFields);
  if (Object.keys(body).length === 0) {
    throw new BadRequestException('At least one request field is required');
  }

  const update: UpdateRequestDto = {};
  if (Object.hasOwn(body, 'title')) {
    update.title = requireRequestText(body, 'title');
  }
  if (Object.hasOwn(body, 'description')) {
    update.description = requireRequestText(body, 'description');
  }
  if (Object.hasOwn(body, 'category')) {
    update.category = requireString(body, 'category');
  }
  if (Object.hasOwn(body, 'status')) {
    update.status = requireEnum(body, 'status', RequestStatus);
  }
  if (Object.hasOwn(body, 'urgency')) {
    update.urgency = requireEnum(body, 'urgency', Urgency);
  }
  if (Object.hasOwn(body, 'assignedOperatorId')) {
    update.assignedOperatorId = optionalAssignedOperatorId(body);
  }
  return update;
}
