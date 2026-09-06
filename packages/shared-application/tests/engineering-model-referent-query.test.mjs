import test from 'node:test';
import assert from 'node:assert/strict';
import {
  engineeringArtifactIdentity,
  physicalReferentIdentity,
  engineeringModelReferentBinding,
} from '@jaryan/shared-domain';
import { createEngineeringModelReferentQuery } from '../dist/engineering-model-referent-query.js';

const model = engineeringArtifactIdentity({ type: 'PRIMITIVE', systemCode: 'SA', slug: 'MODEL', sequence: 1, name: 'Governed model', version: '2' });
const referent = physicalReferentIdentity({ referentKey: 'governed:PHASE-17:ASSET-001' });
const binding = engineeringModelReferentBinding({
  modelIdentity: model, referentIdentity: referent, projectId: 'project-17',
  applicabilityContext: null, validFrom: null, validTo: null,
  recordedAt: '2026-09-06T00:00:00.000Z', evidenceReferences: [],
  resolution: 'RESOLVED', provenance: { origin: 'SYSTEM' },
});

test('query reconstructs only an exact pinned binding', () => {
  const query = createEngineeringModelReferentQuery([binding]);
  assert.equal(query.reconstruct(binding).status, 'RESOLVED');
  assert.equal(query.find(binding.fingerprint)?.fingerprint, binding.fingerprint);
  assert.equal(query.reconstruct({ ...binding, fingerprint: 'tampered' }).status, 'INVALID');
});

test('query preserves unresolved binding state and missing history', () => {
  const unresolved = engineeringModelReferentBinding({ ...binding, resolution: 'UNRESOLVED' });
  const query = createEngineeringModelReferentQuery([unresolved]);
  assert.equal(query.reconstruct(unresolved).status, 'UNRESOLVED');
  assert.equal(query.find('missing'), null);
});
