import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { CookieOptions, Response } from 'express';
import { AuthGuard } from './auth.guard.js';
import type { AuthenticatedRequest } from './auth.guard.js';
import {
  AuthService,
  SESSION_COOKIE_NAME,
  SESSION_DURATION_MS,
} from './auth.service.js';
import { validateLogin } from './auth.dto.js';

function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_DURATION_MS,
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body() body: unknown, @Res({ passthrough: true }) response: Response) {
    const credentials = validateLogin(body);
    const result = await this.authService.login(
      credentials.email,
      credentials.password,
    );
    response.cookie(SESSION_COOKIE_NAME, result.token, sessionCookieOptions());
    return { user: result.user };
  }

  @Get('session')
  @UseGuards(AuthGuard)
  currentSession(@Req() request: AuthenticatedRequest) {
    return { user: request.user };
  }

  @Post('logout')
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const cookieHeader = request.headers.cookie;
    const cookie = cookieHeader
      ?.split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));
    const token = cookie?.slice(SESSION_COOKIE_NAME.length + 1);
    await this.authService.logout(token);
    const { maxAge: _maxAge, ...clearOptions } = sessionCookieOptions();
    response.clearCookie(SESSION_COOKIE_NAME, clearOptions);
    return { ok: true };
  }
}
