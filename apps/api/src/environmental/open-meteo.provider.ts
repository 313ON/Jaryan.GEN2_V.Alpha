import type { EnvironmentalEvidenceProvider, EnvironmentalObservationResult, GeographicCoordinates } from '@jaryan/shared-application';

export class OpenMeteoEnvironmentalEvidenceProvider implements EnvironmentalEvidenceProvider {
  async observe(coordinates: GeographicCoordinates): Promise<EnvironmentalObservationResult> {
    const retrievedAt = new Date().toISOString();
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', String(coordinates.latitudeDeg));
    url.searchParams.set('longitude', String(coordinates.longitudeDeg));
    url.searchParams.set('current', 'temperature_2m,precipitation,rain,weather_code,wind_speed_10m');
    url.searchParams.set('timezone', 'UTC');
    const metadata = { provider: 'Open-Meteo Forecast API', sourceIdentifier: 'open-meteo-current-environment', retrievedAt, queryCoordinates: coordinates, retrievalContext: `Current environmental query from ${url.pathname}.`, authorityStatus: 'NON_AUTHORITATIVE' as const };
    try {
      const response = await fetch(url, { headers: { accept: 'application/json' } });
      if (!response.ok) return this.unknown(metadata, `Provider returned HTTP ${response.status}.`);
      const payload = await response.json() as { current?: Record<string, unknown> };
      const current = payload.current;
      if (!current || !isFiniteNumber(current.temperature_2m) || !isFiniteNumber(current.precipitation) || !isFiniteNumber(current.rain) || !isFiniteNumber(current.wind_speed_10m) || !isFiniteNumber(current.weather_code)) return this.unknown(metadata, 'Provider response did not contain complete current observations.');
      return { status: 'AVAILABLE', metadata, weather: weatherCodeLabel(current.weather_code), temperatureC: current.temperature_2m, precipitationMm: current.precipitation, rainfallMm: current.rain, windMps: current.wind_speed_10m, diagnostic: null };
    } catch (error) {
      return this.unknown(metadata, error instanceof Error ? error.message : 'Provider request failed.');
    }
  }

  private unknown(metadata: EnvironmentalObservationResult['metadata'], diagnostic: string): EnvironmentalObservationResult {
    return { status: 'UNKNOWN', metadata: { ...metadata, authorityStatus: 'UNKNOWN' }, weather: null, temperatureC: null, precipitationMm: null, rainfallMm: null, windMps: null, diagnostic };
  }
}

function isFiniteNumber(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value); }
function weatherCodeLabel(code: number): string { return code === 0 ? 'Clear sky' : code < 4 ? 'Partly cloudy' : code < 70 ? 'Cloudy or foggy' : code < 80 ? 'Rain or snow' : 'Showers or thunderstorm'; }
