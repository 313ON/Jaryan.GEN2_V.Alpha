export interface SiteCoordinate { readonly latitudeDeg: number; readonly longitudeDeg: number; }

export interface SiteBoundaryMetrics { readonly areaM2: number; readonly perimeterM: number; readonly vertexCount: number; readonly boundingBox: { readonly minLatitudeDeg: number; readonly maxLatitudeDeg: number; readonly minLongitudeDeg: number; readonly maxLongitudeDeg: number; }; }

const EARTH_RADIUS_M = 6_371_008.8;

export function validateSiteCoordinate(coordinate: SiteCoordinate): readonly string[] {
  const errors: string[] = [];
  if (!Number.isFinite(coordinate.latitudeDeg) || coordinate.latitudeDeg < -90 || coordinate.latitudeDeg > 90) errors.push('Latitude must be a finite value between -90 and 90 degrees.');
  if (!Number.isFinite(coordinate.longitudeDeg) || coordinate.longitudeDeg < -180 || coordinate.longitudeDeg > 180) errors.push('Longitude must be a finite value between -180 and 180 degrees.');
  return errors;
}

export function calculateSiteBoundaryMetrics(boundary: readonly SiteCoordinate[]): SiteBoundaryMetrics | null {
  if (boundary.length < 3 || boundary.some((coordinate) => validateSiteCoordinate(coordinate).length > 0)) return null;
  const latitudes = boundary.map((point) => point.latitudeDeg);
  const longitudes = boundary.map((point) => point.longitudeDeg);
  const latitude0 = latitudes.reduce((sum, value) => sum + value, 0) / latitudes.length;
  const projected = boundary.map((point) => ({ x: toRadians(point.longitudeDeg - longitudes[0]) * EARTH_RADIUS_M * Math.cos(toRadians(latitude0)), y: toRadians(point.latitudeDeg - latitudes[0]) * EARTH_RADIUS_M }));
  let twiceArea = 0; let perimeterM = 0;
  for (let index = 0; index < projected.length; index += 1) { const current = projected[index]; const next = projected[(index + 1) % projected.length]; twiceArea += current.x * next.y - next.x * current.y; perimeterM += Math.hypot(next.x - current.x, next.y - current.y); }
  return { areaM2: Math.abs(twiceArea) / 2, perimeterM, vertexCount: boundary.length, boundingBox: { minLatitudeDeg: Math.min(...latitudes), maxLatitudeDeg: Math.max(...latitudes), minLongitudeDeg: Math.min(...longitudes), maxLongitudeDeg: Math.max(...longitudes) } };
}
function toRadians(value: number): number { return value * Math.PI / 180; }
