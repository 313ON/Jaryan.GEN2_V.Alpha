import assert from 'node:assert/strict';
import test from 'node:test';
import { mapGeographicObservationToSiteContext } from '@jaryan/shared-application';

const metadata = {
  provider: 'Test provider', sourceIdentifier: 'test-elevation', retrievedAt: '2026-09-13T00:00:00.000Z',
  queryCoordinates: { latitudeDeg: 35, longitudeDeg: 51 }, retrievalContext: 'deterministic unit fixture', authorityStatus: 'NON_AUTHORITATIVE',
};

test('geographic observation maps elevation and deterministic slope with external authority preserved', () => {
  const context = mapGeographicObservationToSiteContext({
    status: 'AVAILABLE', metadata,
    center: { ...metadata.queryCoordinates, elevationM: 100 },
    north: { latitudeDeg: 35.01, longitudeDeg: 51, elevationM: 110 },
    east: { latitudeDeg: 35, longitudeDeg: 51.01, elevationM: 100 },
    diagnostic: null,
  });
  assert.equal(context.location.latitudeDeg.value, 35);
  assert.equal(context.location.latitudeDeg.status, 'UNVERIFIED');
  assert.equal(context.terrain.elevationM.value, 100);
  assert.equal(context.terrain.elevationM.provenance.authorityStatus, 'NON_AUTHORITATIVE');
  assert.ok(context.terrain.slopePercent.value > 0);
  assert.equal(context.terrain.slopePercent.status, 'UNVERIFIED');
  assert.equal(context.vegetation.presence.status, 'UNKNOWN');
});

test('unavailable geographic observation remains entirely unknown', () => {
  const context = mapGeographicObservationToSiteContext({ status: 'UNKNOWN', metadata, center: null, north: null, east: null, diagnostic: 'unavailable' });
  assert.equal(context.terrain.elevationM.value, null);
  assert.equal(context.terrain.slopePercent.status, 'UNKNOWN');
  assert.equal(context.location.latitudeDeg.status, 'UNKNOWN');
});
