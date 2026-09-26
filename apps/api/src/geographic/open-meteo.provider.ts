import type { GeographicCoordinates, GeographicEvidenceProvider, GeographicObservationResult } from '@jaryan/shared-application';

export class OpenMeteoGeographicEvidenceProvider implements GeographicEvidenceProvider {
  async observe(coordinates: GeographicCoordinates): Promise<GeographicObservationResult> {
    const retrievedAt = new Date().toISOString();
    const points = [
      coordinates,
      { latitudeDeg: coordinates.latitudeDeg + 0.01, longitudeDeg: coordinates.longitudeDeg },
      { latitudeDeg: coordinates.latitudeDeg, longitudeDeg: coordinates.longitudeDeg + 0.01 },
    ];
    const url = new URL('https://api.open-meteo.com/v1/elevation');
    url.searchParams.set('latitude', points.map((point) => point.latitudeDeg).join(','));
    url.searchParams.set('longitude', points.map((point) => point.longitudeDeg).join(','));
    try {
      const response = await fetch(url, { headers: { accept: 'application/json' } });
      if (!response.ok) return this.unknown(retrievedAt, coordinates, `Provider returned HTTP ${response.status}.`);
      const payload = await response.json() as { readonly elevation?: unknown };
      const elevations = payload.elevation;
      if (!Array.isArray(elevations) || elevations.length !== 3 || !elevations.every(isFiniteNumber)) {
        return this.unknown(retrievedAt, coordinates, 'Provider response did not contain three finite elevation values.');
      }
      const makePoint = (index: number): { latitudeDeg: number; longitudeDeg: number; elevationM: number } => ({ ...points[index], elevationM: elevations[index] });
      return {
        status: 'AVAILABLE',
        metadata: { provider: 'Open-Meteo Elevation API', sourceIdentifier: 'open-meteo-elevation', retrievedAt, queryCoordinates: coordinates, retrievalContext: `Elevation query for center, north, and east points from ${url.pathname}.`, authorityStatus: 'NON_AUTHORITATIVE' },
        center: makePoint(0), north: makePoint(1), east: makePoint(2), diagnostic: null,
      };
    } catch (error) {
      return this.unknown(retrievedAt, coordinates, error instanceof Error ? error.message : 'Provider request failed.');
    }
  }

  private unknown(retrievedAt: string, coordinates: GeographicCoordinates, diagnostic: string): GeographicObservationResult {
    return { status: 'UNKNOWN', metadata: { provider: 'Open-Meteo Elevation API', sourceIdentifier: 'open-meteo-elevation', retrievedAt, queryCoordinates: coordinates, retrievalContext: 'Elevation provider request.', authorityStatus: 'UNKNOWN' }, center: null, north: null, east: null, diagnostic };
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
