import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  RuntimeSecurityError,
  RuntimeSecurityService,
} from '@jaryan/shared-application/runtime-security.js';

@Controller()
export class SecurityController {
  constructor(private readonly security: RuntimeSecurityService) {}

  @Get('health')
  health(): { readonly status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('projects/:projectId/access')
  async authorizeProject(
    @Param('projectId') projectId: string,
    @Headers('cookie') cookieHeader?: string,
  ) {
    try {
      const context = await this.security.authorize(
        readSessionCookie(cookieHeader),
        projectId,
      );
      return {
        projectId: context.projectId,
        userId: context.principal.userId,
        membershipRole: context.membershipRole,
      };
    } catch (error) {
      throw toHttpError(error);
    }
  }

  @Get('projects')
  async projects(@Headers('cookie') cookieHeader?: string) {
    try {
      const projects = await this.security.listProjects(readSessionCookie(cookieHeader));
      return projects.map((project) => ({
        projectId: project.id,
        name: project.name ?? project.id,
        description: project.description ?? null,
      }));
    } catch (error) {
      throw toHttpError(error);
    }
  }

  /** Developer transport for an existing session fixture; it does not create credentials. */
  @Post('auth/developer-session')
  async developerSession(
    @Body() body: { readonly sessionId?: string },
    @Res({ passthrough: true }) response: Response,
  ) {
    const sessionId = body?.sessionId;
    try {
      await this.security.authenticate(sessionId);
      response.cookie('jaryan_session', sessionId, {
        httpOnly: true,
        sameSite: 'lax',
        secure: false,
        path: '/',
      });
      return { authenticated: true };
    } catch (error) {
      throw toHttpError(error);
    }
  }
}

function readSessionCookie(cookieHeader: string | undefined): string | null {
  if (cookieHeader === undefined) return null;
  const value = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('jaryan_session='));
  return value === undefined
    ? null
    : decodeURIComponent(value.slice('jaryan_session='.length));
}

function toHttpError(error: unknown): Error {
  if (!(error instanceof RuntimeSecurityError)) {
    return error instanceof Error ? error : new Error(String(error));
  }
  if (error.code === 'UNAUTHENTICATED' || error.code === 'INVALID_SESSION') {
    return new UnauthorizedException({
      code: error.code,
      message: error.message,
    });
  }
  if (error.code === 'PROJECT_NOT_FOUND') {
    return new NotFoundException({
      code: error.code,
      message: error.message,
    });
  }
  return new ForbiddenException({
    code: error.code,
    message: error.message,
  });
}
