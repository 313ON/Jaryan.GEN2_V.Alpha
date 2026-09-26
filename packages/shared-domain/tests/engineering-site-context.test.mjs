import assert from 'node:assert/strict';
import test from 'node:test';
import {
  engineeringArtifactIdentity,
  unknownEngineeringSiteContext,
  unknownSiteFact,
  validateSiteContextFact,
} from '@jaryan/shared-domain';

test('unknown site context preserves every unsupported fact as UNKNOWN', () => {
  const context = unknownEngineeringSiteContext();
  assert.equal(context.location.latitudeDeg.status, 'UNKNOWN');
  assert.equal(context.terrain.elevationM.value, null);
  assert.equal(context.vegetation.presence.status, 'UNKNOWN');
  assert.equal(context.access.transportConstraint.provenance.evidenceReference, null);
});

test('site fact states distinguish known evidence from assumptions', () => {
  const evidence = engineeringArtifactIdentity({
    type: 'SOURCE', systemCode: 'SURVEY', slug: 'SITE-001', sequence: 1,
    name: 'Site survey artifact', version: '1',
  });
  const known = {
    value: 1240, unit: 'm', status: 'KNOWN',
    provenance: { source: 'site-survey', evidenceReference: evidence, retrievalContext: 'field survey', retrievedAt: '2026-09-13T00:00:00.000Z', authorityStatus: 'AUTHORITATIVE' },
  };
  assert.deepEqual(validateSiteContextFact(known), []);
  assert.ok(validateSiteContextFact({ ...unknownSiteFact('m'), value: 0 }).some((error) => /UNKNOWN/.test(error)));
  assert.ok(validateSiteContextFact({ ...known, status: 'ASSUMED', provenance: { ...known.provenance, authorityStatus: 'AUTHORITATIVE' } }).some((error) => /ASSUMED/.test(error)));
});
