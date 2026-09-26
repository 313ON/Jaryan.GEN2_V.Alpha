import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSiteBoundaryMetrics, validateSiteCoordinate } from '../src/engineering/site-geometry.ts';

test('validates coordinates and computes deterministic boundary metrics', () => {
  assert.equal(validateSiteCoordinate({ latitudeDeg: 91, longitudeDeg: 0 }).length, 1);
  const metrics = calculateSiteBoundaryMetrics([{ latitudeDeg: 35, longitudeDeg: 51 }, { latitudeDeg: 35, longitudeDeg: 51.001 }, { latitudeDeg: 35.001, longitudeDeg: 51.001 }, { latitudeDeg: 35.001, longitudeDeg: 51 }]);
  assert.ok(metrics); assert.equal(metrics.vertexCount, 4); assert.ok(metrics.areaM2 > 9_000 && metrics.areaM2 < 11_000); assert.ok(metrics.perimeterM > 400 && metrics.perimeterM < 500);
});

test('rejects an incomplete boundary', () => { assert.equal(calculateSiteBoundaryMetrics([{ latitudeDeg: 0, longitudeDeg: 0 }]), null); });
