import { engineeringArtifactIdentity } from '@jaryan/shared-domain';
import type { EngineeringSiteContext } from '@jaryan/shared-domain';

export interface GeographicCoordinates {
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
}

export interface GeographicElevationObservation {
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly elevationM: number;
}

export interface GeographicObservationMetadata {
  readonly provider: string;
  readonly sourceIdentifier: string;
  readonly retrievedAt: string;
  readonly queryCoordinates: GeographicCoordinates;
  readonly retrievalContext: string;
  readonly authorityStatus: 'NON_AUTHORITATIVE' | 'UNKNOWN';
}

export interface GeographicObservationResult {
  readonly status: 'AVAILABLE' | 'UNKNOWN';
  readonly metadata: GeographicObservationMetadata;
  readonly center: GeographicElevationObservation | null;
  readonly north: GeographicElevationObservation | null;
  readonly east: GeographicElevationObservation | null;
  readonly diagnostic: string | null;
}

export interface GeographicEvidenceProvider {
  observe(coordinates: GeographicCoordinates): Promise<GeographicObservationResult>;
}

export interface EnvironmentalObservationResult {
  readonly status: 'AVAILABLE' | 'UNKNOWN';
  readonly metadata: GeographicObservationMetadata;
  readonly weather: string | null;
  readonly temperatureC: number | null;
  readonly precipitationMm: number | null;
  readonly rainfallMm: number | null;
  readonly windMps: number | null;
  readonly diagnostic: string | null;
}

export interface EnvironmentalEvidenceProvider {
  observe(coordinates: GeographicCoordinates): Promise<EnvironmentalObservationResult>;
}

export function mapGeographicObservationToSiteContext(
  observation: GeographicObservationResult,
): EngineeringSiteContext {
  const context = unknownSiteContext();
  if (observation.status !== 'AVAILABLE' || observation.center === null) return context;

  const provenance = {
    source: `${observation.metadata.provider} (${observation.metadata.sourceIdentifier})`,
    evidenceReference: engineeringArtifactIdentity({ type: 'SOURCE', systemCode: 'GEO', slug: 'OPENMETEO', sequence: 1, name: 'Open-Meteo elevation observation', version: '1', metadata: { provider: observation.metadata.provider, sourceIdentifier: observation.metadata.sourceIdentifier } }),
    retrievalContext: observation.metadata.retrievalContext,
    retrievedAt: observation.metadata.retrievedAt,
    authorityStatus: observation.metadata.authorityStatus,
  } as const;
  const coordinateFact = (value: number) => ({ value, unit: 'deg', status: 'UNVERIFIED' as const, provenance });
  const externalFact = <T>(value: T, unit: string | null = null) => ({ value, unit, status: 'UNVERIFIED' as const, provenance });
  const slopePercent = deriveSlopePercent(observation);

  return {
    ...context,
    location: {
      ...context.location,
      latitudeDeg: coordinateFact(observation.metadata.queryCoordinates.latitudeDeg),
      longitudeDeg: coordinateFact(observation.metadata.queryCoordinates.longitudeDeg),
      locationIdentity: externalFact(`${observation.metadata.queryCoordinates.latitudeDeg.toFixed(6)},${observation.metadata.queryCoordinates.longitudeDeg.toFixed(6)}`),
      coordinateSource: externalFact(observation.metadata.provider),
    },
    terrain: {
      ...context.terrain,
      elevationM: externalFact(observation.center.elevationM, 'm'),
      slopePercent: slopePercent === null ? context.terrain.slopePercent : externalFact(slopePercent, '%'),
    },
  };
}

export function mapEnvironmentalObservationToSiteContext(
  observation: EnvironmentalObservationResult,
  context: EngineeringSiteContext,
): EngineeringSiteContext {
  if (observation.status !== 'AVAILABLE') return context;
  const provenance = {
    source: `${observation.metadata.provider} (${observation.metadata.sourceIdentifier})`,
    evidenceReference: engineeringArtifactIdentity({ type: 'SOURCE', systemCode: 'ENV', slug: 'OPENMETEO', sequence: 1, name: 'Open-Meteo environmental observation', version: '1', metadata: { provider: observation.metadata.provider, sourceIdentifier: observation.metadata.sourceIdentifier } }),
    retrievalContext: observation.metadata.retrievalContext,
    retrievedAt: observation.metadata.retrievedAt,
    authorityStatus: observation.metadata.authorityStatus,
  } as const;
  const fact = <T>(value: T | null, unit: string | null = null) => value === null
    ? { value: null, unit, status: 'UNKNOWN' as const, provenance: { source: null, evidenceReference: null, retrievalContext: null, retrievedAt: null, authorityStatus: 'UNKNOWN' as const } }
    : { value, unit, status: 'UNVERIFIED' as const, provenance };
  return { ...context, environment: {
    weather: fact(observation.weather),
    temperature: fact(observation.temperatureC, '°C'),
    precipitation: fact(observation.precipitationMm, 'mm'),
    rainfall: fact(observation.rainfallMm, 'mm'),
    wind: fact(observation.windMps, 'm/s'),
  } };
}

function deriveSlopePercent(observation: GeographicObservationResult): number | null {
  if (observation.center === null || observation.north === null || observation.east === null) return null;
  const northDistanceM = haversineMeters(observation.center, observation.north);
  const eastDistanceM = haversineMeters(observation.center, observation.east);
  if (northDistanceM <= 0 || eastDistanceM <= 0) return null;
  const dzNorth = (observation.north.elevationM - observation.center.elevationM) / northDistanceM;
  const dzEast = (observation.east.elevationM - observation.center.elevationM) / eastDistanceM;
  return Number((Math.hypot(dzNorth, dzEast) * 100).toFixed(3));
}

function haversineMeters(a: GeographicElevationObservation, b: GeographicElevationObservation): number {
  const earthRadiusM = 6371008.8;
  const latitudeA = a.latitudeDeg * Math.PI / 180;
  const latitudeB = b.latitudeDeg * Math.PI / 180;
  const deltaLatitude = (b.latitudeDeg - a.latitudeDeg) * Math.PI / 180;
  const deltaLongitude = (b.longitudeDeg - a.longitudeDeg) * Math.PI / 180;
  const value = Math.sin(deltaLatitude / 2) ** 2 + Math.cos(latitudeA) * Math.cos(latitudeB) * Math.sin(deltaLongitude / 2) ** 2;
  return 2 * earthRadiusM * Math.asin(Math.sqrt(value));
}

function unknownSiteContext(): EngineeringSiteContext {
  return {
    location: {
      latitudeDeg: unknownFact('deg'), longitudeDeg: unknownFact('deg'), locationIdentity: unknownFact(), coordinateSource: unknownFact(),
    },
    terrain: {
      elevationM: unknownFact('m'), slopePercent: unknownFact('%'), terrainClassification: unknownFact(), surfaceCondition: unknownFact(), accessibility: unknownFact(),
    },
    vegetation: { presence: unknownFact(), type: unknownFact(), density: unknownFact(), clearanceRequirement: unknownFact() },
    access: { siteAccess: unknownFact(), accessClassification: unknownFact(), roadAccessDependency: unknownFact(), transportConstraint: unknownFact() },
    siteConditions: unknownFact(),
    environment: { weather: unknownFact(), temperature: unknownFact('°C'), precipitation: unknownFact('mm'), rainfall: unknownFact('mm'), wind: unknownFact('m/s') },
  };
}

function unknownFact<T>(unit: string | null = null) {
  return { value: null, unit, status: 'UNKNOWN' as const, provenance: { source: null, evidenceReference: null, retrievalContext: null, retrievedAt: null, authorityStatus: 'UNKNOWN' as const } };
}
