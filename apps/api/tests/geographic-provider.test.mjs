import assert from 'node:assert/strict';
import test from 'node:test';
import { OpenMeteoGeographicEvidenceProvider } from '../dist/geographic/open-meteo.provider.js';
import { NominatimGeocodingProvider } from '../dist/geographic/nominatim.provider.js';

const coordinates = { latitudeDeg: 35.6892, longitudeDeg: 51.389 };

test('Open-Meteo adapter maps a provider response without promoting authority', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ elevation: [1200, 1210, 1205] }), { status: 200, headers: { 'content-type': 'application/json' } });
  try {
    const result = await new OpenMeteoGeographicEvidenceProvider().observe(coordinates);
    assert.equal(result.status, 'AVAILABLE');
    assert.equal(result.center.elevationM, 1200);
    assert.equal(result.metadata.queryCoordinates.latitudeDeg, coordinates.latitudeDeg);
    assert.equal(result.metadata.authorityStatus, 'NON_AUTHORITATIVE');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Open-Meteo adapter preserves UNKNOWN for invalid provider responses', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ elevation: [1200] }), { status: 200 });
  try {
    const result = await new OpenMeteoGeographicEvidenceProvider().observe(coordinates);
    assert.equal(result.status, 'UNKNOWN');
    assert.equal(result.center, null);
    assert.equal(result.metadata.authorityStatus, 'UNKNOWN');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Nominatim adapter maps live string coordinates deterministically', async () => { const originalFetch = globalThis.fetch; globalThis.fetch = async () => new Response(JSON.stringify([{ display_name: 'Tehran, Iran', lat: '35.6892', lon: '51.3890', type: 'city' }]), { status: 200, headers: { 'content-type': 'application/json' } }); try { const result = await new NominatimGeocodingProvider().search('Tehran'); assert.equal(result.length, 1); assert.equal(result[0].coordinates.latitudeDeg, 35.6892); assert.equal(result[0].coordinates.longitudeDeg, 51.389); assert.equal(result[0].sourceIdentifier, 'nominatim-osm'); } finally { globalThis.fetch = originalFetch; } });
