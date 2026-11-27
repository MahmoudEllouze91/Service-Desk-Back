import { BadRequestException } from '@nestjs/common';

export interface LoginDto {
  email: string;
  password: string;
}

export function validateLogin(value: unknown): LoginDto {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Login body must be an object');
  }

  const body = value as Record<string, unknown>;
  if (
    typeof body.email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
  ) {
    throw new BadRequestException('email must be a valid email address');
  }
  if (
    typeof body.password !== 'string' ||
    body.password.length === 0 ||
    body.password.length > 1024
  ) {
    throw new BadRequestException('password must be a non-empty string');
  }

  return { email: body.email.trim().toLowerCase(), password: body.password };
}
