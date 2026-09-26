import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpException,
  InternalServerErrorException,
  NotFoundException,
  Param,
  Post,
  Query,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  GovernedSuperAdobeRuntime,
  deriveEngineeringRequirementPackage,
} from '@jaryan/shared-application';
import {
  RuntimeSecurityError,
  RuntimeSecurityService,
} from '@jaryan/shared-application/runtime-security.js';
import {
  toGovernedSuperAdobeInput,
  toGovernedSuperAdobeResponse,
  toDurableCalculationSnapshotSummary,
  toHistoricalEvidenceResponse,
  type GovernedSuperAdobeRequestDto,
} from './contracts/engineering.contracts.ts';
import type { EngineeringSiteContext } from '@jaryan/shared-domain';
import { mapEnvironmentalObservationToSiteContext, mapGeographicObservationToSiteContext } from '@jaryan/shared-application';
import { ProjectRepository } from '@jaryan/shared-infrastructure/database/repositories/project.repository.js';
import { OpenMeteoGeographicEvidenceProvider } from './geographic/open-meteo.provider.ts';
import { NominatimGeocodingProvider } from './geographic/nominatim.provider.ts';
import { OpenMeteoEnvironmentalEvidenceProvider } from './environmental/open-meteo.provider.ts';
import type { Prisma } from '@prisma/client';
import { SiteIntelligenceService } from './site-intelligence.service.ts';

@Controller('projects/:projectId')
export class CalculationController {
  constructor(
    private readonly security: RuntimeSecurityService,
    private readonly runtime: GovernedSuperAdobeRuntime,
    private readonly geographicEvidence: OpenMeteoGeographicEvidenceProvider,
    private readonly geocoding: NominatimGeocodingProvider,
    private readonly environmentalEvidence: OpenMeteoEnvironmentalEvidenceProvider,
    private readonly projects: ProjectRepository,
    private readonly siteIntelligenceReader: SiteIntelligenceService,
  ) {}

  @Post('site-intelligence/acquire')
  async acquireSiteIntelligence(@Param('projectId') projectId: string, @Headers('cookie') cookieHeader: string | undefined) {
    try {
      await this.security.authorize(readSessionCookie(cookieHeader), projectId);
      return this.siteIntelligenceReader.acquireAndPersist(projectId);
    } catch (error) {
      throw toHttpError(error);
    }
  }

  @Get('site-intelligence/snapshots/:snapshotId')
  async siteIntelligenceSnapshot(@Param('projectId') projectId: string, @Param('snapshotId') snapshotId: string, @Headers('cookie') cookieHeader: string | undefined) {
    try {
      await this.security.authorize(readSessionCookie(cookieHeader), projectId);
      return this.siteIntelligenceReader.readEvidenceSnapshot(projectId, snapshotId);
    } catch (error) {
      throw toHttpError(error);
    }
  }

  @Get('architectural-site-analysis/snapshots/:snapshotId')
  async architecturalSiteAnalysisSnapshot(@Param('projectId') projectId: string, @Param('snapshotId') snapshotId: string, @Headers('cookie') cookieHeader: string | undefined) {
    try {
      await this.security.authorize(readSessionCookie(cookieHeader), projectId);
      return this.siteIntelligenceReader.readAnalysisSnapshot(projectId, snapshotId);
    } catch (error) {
      throw toHttpError(error);
    }
  }

  @Get('site-intelligence')
  async siteIntelligence(@Param('projectId') projectId: string, @Headers('cookie') cookieHeader: string | undefined) {
    await this.security.authorize(readSessionCookie(cookieHeader), projectId);
    return this.siteIntelligenceReader.read(projectId);
  }

  @Get('architectural-site-analysis')
  async architecturalSiteAnalysis(@Param('projectId') projectId: string, @Headers('cookie') cookieHeader: string | undefined) {
    await this.security.authorize(readSessionCookie(cookieHeader), projectId);
    return this.siteIntelligenceReader.readArchitecturalAnalysis(projectId);
  }

  @Get('site-location/search')
  async searchSiteLocation(@Param('projectId') projectId: string, @Headers('cookie') cookieHeader: string | undefined, @Query('q') query: string | undefined) {
    await this.security.authorize(readSessionCookie(cookieHeader), projectId);
    return this.geocoding.search(query ?? '');
  }

  @Get('site-location')
  async siteLocation(@Param('projectId') projectId: string, @Headers('cookie') cookieHeader: string | undefined) {
    await this.security.authorize(readSessionCookie(cookieHeader), projectId);
    return this.projects.findSiteLocation(projectId);
  }

  @Post('site-location')
  async saveSiteLocation(@Param('projectId') projectId: string, @Headers('cookie') cookieHeader: string | undefined, @Body() body: { latitudeDeg?: unknown; longitudeDeg?: unknown; locationIdentity?: unknown; state?: unknown; source?: unknown; provenance?: unknown; boundary?: unknown }) {
    await this.security.authorize(readSessionCookie(cookieHeader), projectId);
    if (!isFiniteNumber(body.latitudeDeg) || body.latitudeDeg < -90 || body.latitudeDeg > 90 || !isFiniteNumber(body.longitudeDeg) || body.longitudeDeg < -180 || body.longitudeDeg > 180) throw new BadRequestException({ code: 'INVALID_LOCATION', message: 'Latitude and longitude must be finite coordinates.' });
    if (!['KNOWN', 'DERIVED', 'ASSUMED', 'UNKNOWN', 'UNVERIFIED'].includes(String(body.state))) throw new BadRequestException({ code: 'INVALID_LOCATION_STATE' });
    if (typeof body.locationIdentity !== 'string' || !body.locationIdentity.trim()) throw new BadRequestException({ code: 'INVALID_LOCATION_IDENTITY' });
    if (body.provenance === null || typeof body.provenance !== 'object') throw new BadRequestException({ code: 'INVALID_LOCATION_PROVENANCE' });
    return this.projects.upsertSiteLocation(projectId, { locationIdentity: body.locationIdentity, latitudeDeg: body.latitudeDeg, longitudeDeg: body.longitudeDeg, state: String(body.state), source: typeof body.source === 'string' ? body.source : null, provenance: body.provenance as Prisma.InputJsonValue, boundary: Array.isArray(body.boundary) ? body.boundary as Prisma.InputJsonValue : null });
  }

  @Post('calculations/superadobe')
  async execute(
    @Param('projectId') projectId: string,
    @Headers('cookie') cookieHeader: string | undefined,
    @Body() body: GovernedSuperAdobeRequestDto,
  ) {
    try {
      const context = await this.security.authorize(
        readSessionCookie(cookieHeader),
        projectId,
      );
      const result = await this.runtime.execute(
        context,
        toGovernedSuperAdobeInput(body),
      );
      const response = toGovernedSuperAdobeResponse(result);
      if (response.status === 'INVALID_INPUT') {
        throw new BadRequestException({
          code: response.status,
          errors: response.errors,
        });
      }
      if (response.status === 'PARTIAL') {
        throw new InternalServerErrorException({
          code: response.status,
          executionId: response.executionId,
          snapshotBindings: response.snapshotBindings,
          diagnostic: response.diagnostic,
        });
      }
      return response;
    } catch (error) {
      throw toHttpError(error);
    }
  }

  @Post('engineering-package')
  async engineeringPackage(
    @Param('projectId') projectId: string,
    @Headers('cookie') cookieHeader: string | undefined,
    @Body() body: GovernedSuperAdobeRequestDto & { readonly engineeringObjectId?: string; readonly siteContext?: EngineeringSiteContext; readonly geographicCoordinates?: { readonly latitudeDeg: number; readonly longitudeDeg: number } },
  ) {
    try {
      const context = await this.security.authorize(readSessionCookie(cookieHeader), projectId);
      const result = await this.runtime.execute(context, toGovernedSuperAdobeInput(body));
      if (result.status === 'INVALID_INPUT') {
        throw new BadRequestException({ code: result.status, errors: result.errors });
      }
      if (result.status === 'PARTIAL') {
        throw new InternalServerErrorException({ code: result.status, diagnostic: result.diagnostic });
      }
      const durableLocation = await this.projects.findSiteLocation(projectId);
      const coordinates = durableLocation === null ? null : { latitudeDeg: Number(durableLocation.latitudeDeg), longitudeDeg: Number(durableLocation.longitudeDeg) };
      const geographicObservation = coordinates === null ? null : await this.geographicEvidence.observe(coordinates);
      const environmentalObservation = coordinates === null ? null : await this.environmentalEvidence.observe(coordinates);
      const observedContext = geographicObservation === null ? undefined : mapGeographicObservationToSiteContext(geographicObservation);
      const siteContext = observedContext === undefined || environmentalObservation === null ? observedContext : mapEnvironmentalObservationToSiteContext(environmentalObservation, observedContext);
      return deriveEngineeringRequirementPackage({
        projectId,
        objectId: body.engineeringObjectId ?? `engineering-object:${projectId}:superadobe`,
        objectType: 'SUPERADOBE_STRUCTURE',
        execution: result.execution,
        siteContext: body.siteContext ?? siteContext,
      });
    } catch (error) {
      throw toHttpError(error);
    }
  }

  @Get('calculations/:calculationId/evidence/:snapshotId')
  async evidence(
    @Param('projectId') projectId: string,
    @Param('calculationId') calculationId: string,
    @Param('snapshotId') snapshotId: string,
    @Headers('cookie') cookieHeader: string | undefined,
  ) {
    try {
      const context = await this.security.authorize(
        readSessionCookie(cookieHeader),
        projectId,
      );
      const result = await this.runtime.readHistoricalEvidenceByCalculationId(
        context,
        calculationId,
        snapshotId,
      );
      if (result.status === 'NOT_FOUND') {
        throw new NotFoundException({ code: result.status });
      }
      if (result.status === 'INVALID') {
        throw new UnprocessableEntityException({
          code: result.status,
          diagnostic: result.diagnostic,
        });
      }
      if (result.status === 'AMBIGUOUS') {
        throw new ConflictException({ code: result.status });
      }
      if (result.status === 'UNKNOWN') {
        throw new InternalServerErrorException({
          code: result.status,
          diagnostic: result.diagnostic,
        });
      }
      return toHistoricalEvidenceResponse(result);
    } catch (error) {
      throw toHttpError(error);
    }
  }

  @Get('calculations/snapshots')
  async snapshots(
    @Param('projectId') projectId: string,
    @Headers('cookie') cookieHeader: string | undefined,
  ) {
    try {
      const context = await this.security.authorize(
        readSessionCookie(cookieHeader),
        projectId,
      );
      const snapshots = await this.runtime.listSnapshots(context);
      return snapshots.map(toDurableCalculationSnapshotSummary);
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
  if (error instanceof HttpException) return error;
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

function isFiniteNumber(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value); }
