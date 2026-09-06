import test from 'node:test';
import assert from 'node:assert/strict';
import {
  engineeringArtifactIdentity,
  physicalReferentIdentity,
  engineeringModelReferentBinding,
  validateEngineeringModelReferentBindingFingerprint,
} from '../dist/index.js';

const model = engineeringArtifactIdentity({ type: 'PRIMITIVE', systemCode: 'SA', slug: 'MODEL', sequence: 1, name: 'Governed model', version: '2' });
const evidence = engineeringArtifactIdentity({ type: 'SOURCE', systemCode: 'SA', slug: 'SURVEY', sequence: 1, name: 'Survey evidence', version: '1' });
const referent = physicalReferentIdentity({ referentKey: 'governed:PHASE-17:ASSET-001' });
const base = {
  modelIdentity: model,
  referentIdentity: referent,
  projectId: 'project-17',
  applicabilityContext: 'DESIGN-BASIS',
  validFrom: '2026-01-01T00:00:00.000Z',
  validTo: null,
  recordedAt: '2026-09-06T00:00:00.000Z',
  evidenceReferences: [evidence],
  resolution: 'RESOLVED',
  provenance: { origin: 'SURVEY_CAPTURE', recordedBy: 'engineer-1' },
};

test('binding is immutable, complete, and deterministic', () => {
  const first = engineeringModelReferentBinding(base);
  const second = engineeringModelReferentBinding({ ...base, evidenceReferences: [evidence, evidence] });
  assert.equal(first.fingerprint, second.fingerprint);
  assert.equal(Object.isFrozen(first), true);
  assert.equal(Object.isFrozen(first.modelIdentity), true);
  assert.deepEqual(validateEngineeringModelReferentBindingFingerprint(first), []);
});

test('binding rejects non-canonical identities and malformed temporal input', () => {
  assert.throws(() => engineeringModelReferentBinding({ ...base, modelIdentity: { ...model, id: 'fake' } }), /Model identity/);
  assert.throws(() => engineeringModelReferentBinding({ ...base, validFrom: 'unknown' }), /validFrom/);
  assert.throws(() => engineeringModelReferentBinding({ ...base, provenance: null }), /Provenance/);
});

test('unknown and conflicting states remain explicit', () => {
  const unresolved = engineeringModelReferentBinding({ ...base, resolution: 'UNRESOLVED', evidenceReferences: [] });
  assert.equal(unresolved.resolution, 'UNRESOLVED');
  assert.throws(() => engineeringModelReferentBinding({ ...base, resolution: 'RESOLVED', referentIdentity: null }), /Referent identity/);
});
