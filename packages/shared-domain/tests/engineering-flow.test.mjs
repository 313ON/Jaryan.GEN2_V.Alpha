import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEngineeringExecutionSnapshot,
  createSoilInvestigationGoldenFlow,
  dynamicInputDescriptor,
  engineeringArtifactIdentity,
  engineeringIntentEndpoint,
  engineeringIntentIdentity,
  explanationBasis,
  reconstructEngineeringExecutionSnapshot,
  serializeEngineeringExecutionSnapshot,
  submittedInputFingerprint,
} from '@jaryan/shared-domain';

const intentInput = {
  systemCode: 'SA',
  slug: 'FLOW-INTENT',
  sequence: 1,
  name: 'Flow intent',
  version: '1',
  revision: '1',
  provenance: { source: 'TEST', actor: 'fixture' },
  temporalValidity: { validFrom: '2026-01-01T00:00:00.000Z', validTo: null },
};

test('EngineeringIntent uses canonical identity authority and is deterministic', () => {
  const first = engineeringIntentIdentity(intentInput);
  const second = engineeringIntentIdentity({ ...intentInput, name: 'Renamed presentation' });
  assert.equal(first.type, 'ENGINEERING_INTENT');
  assert.equal(first.identityAuthority, 'EngineeringArtifactIdentity');
  assert.equal(first.identityKind, 'ENGINEERING_INTENT');
  assert.equal(first.id, second.id);
  assert.notEqual(first.type, 'RESULT');
  assert.equal(first.temporalValidity.validFrom, '2026-01-01T00:00:00.000Z');
});

test('EngineeringIntent is a canonical KnowledgeGraph artifact endpoint', () => {
  const endpoint = engineeringIntentEndpoint(engineeringIntentIdentity(intentInput));
  assert.equal(endpoint.kind, 'ARTIFACT');
  assert.equal(endpoint.identity.type, 'ENGINEERING_INTENT');
});

test('dynamic input identity excludes display label and localization', () => {
  const requirement = engineeringArtifactIdentity({ type: 'PRIMITIVE', systemCode: 'SA', slug: 'REQ', sequence: 1, name: 'Requirement', version: '1' });
  const base = { semanticKey: 'soil.classification', type: 'ENUM', unit: null, requirementIdentity: requirement, requirementRevision: '1', provenance: { source: 'TEST', recordedAt: '2026-01-01T00:00:00.000Z' } };
  const english = dynamicInputDescriptor({ ...base, displayLabel: 'Soil classification' });
  const persian = dynamicInputDescriptor({ ...base, displayLabel: 'طبقه‌بندی خاک' });
  assert.equal(english.identity, persian.identity);
  assert.notEqual(dynamicInputDescriptor({ ...base, displayLabel: 'Soil classification', requirementRevision: '2' }).identity, english.identity);
});

function buildSnapshot() {
  const flow = createSoilInvestigationGoldenFlow();
  const descriptor = flow.inputContract[0];
  const guideline = flow.guideline;
  const requirement = flow.requirements[0];
  const rule = engineeringArtifactIdentity({ type: 'CALCULATION', systemCode: 'SA', slug: 'SOIL-RULE', sequence: 1, name: 'Soil applicability rule', version: '1' });
  const basis = explanationBasis({
    guideline: { identity: guideline, version: guideline.version },
    requirement: { identity: requirement, version: requirement.version },
    rule: { identity: rule, version: rule.version },
    evaluatorVersion: '1', consumedContextFacts: ['fixture'], factResolution: { fixture: 'KNOWN' },
    applicabilityOutcome: 'APPLICABLE', activationOutcome: 'ACTIVATED', dependencies: [], evidenceState: 'UNKNOWN',
    provenance: { source: 'TEST' }, explanationRuleVersion: '1',
  });
  const submittedInput = { [descriptor.identity]: 'mixed-unknown' };
  return createEngineeringExecutionSnapshot({
    projectId: 'project-test', intent: flow.intent, context: flow.context, flow, guideline, requirements: flow.requirements, rules: [rule],
    applicability: { [requirement.id]: 'APPLICABLE' }, activations: { [requirement.id]: 'ACTIVATED' },
    inputContract: flow.inputContract, submittedInput, evidenceRequirements: flow.evidenceRequirements,
    evidence: [{ identity: 'SOIL_OBSERVATION', state: 'UNKNOWN' }], validation: { status: 'REVIEW_REQUIRED' },
    decisionReferences: [], explanationBasis: [basis], status: 'REVIEW_REQUIRED',
    recordedAt: '2026-01-01T00:00:00.000Z', validAt: '2026-01-01T00:00:00.000Z',
  });
}

test('snapshot preserves descriptor-keyed input and detects tampering', () => {
  const snapshot = buildSnapshot();
  assert.equal(snapshot.submittedInputFingerprint, submittedInputFingerprint(snapshot.submittedInput));
  assert.equal(snapshot.submittedInput[snapshot.inputContract[0].identity], 'mixed-unknown');
  assert.equal(reconstructEngineeringExecutionSnapshot(snapshot).status, 'RECONSTRUCTED');
  const tampered = { ...snapshot, submittedInput: { [snapshot.inputContract[0].identity]: 'sand' } };
  assert.equal(reconstructEngineeringExecutionSnapshot(tampered).status, 'INVALID');
  assert.throws(() => serializeEngineeringExecutionSnapshot(tampered), /fingerprint/);
});

test('explanation basis is structured, serializable, and tamper-evident', () => {
  const snapshot = buildSnapshot();
  assert.equal(snapshot.explanationBasis[0].explanationFingerprint.length, 64);
  const serialized = serializeEngineeringExecutionSnapshot(snapshot);
  assert.match(serialized, /explanationFingerprint/);
  const tampered = { ...snapshot, explanationBasis: [{ ...snapshot.explanationBasis[0], activationOutcome: 'NOT_ACTIVATED' }] };
  assert.equal(reconstructEngineeringExecutionSnapshot(tampered).status, 'INVALID');
});

test('unresolved historical state remains UNRESOLVED and does not become false', () => {
  const snapshot = buildSnapshot();
  const unresolved = { ...snapshot, evidence: [{ identity: 'SOIL_OBSERVATION', state: 'UNRESOLVED' }] };
  assert.equal(reconstructEngineeringExecutionSnapshot(unresolved).status, 'INVALID');
  const { executionFingerprint: _executionFingerprint, ...withoutFingerprint } = snapshot;
  const rebuilt = createEngineeringExecutionSnapshot({ ...withoutFingerprint, evidence: [{ identity: 'SOIL_OBSERVATION', state: 'UNRESOLVED' }] });
  assert.equal(reconstructEngineeringExecutionSnapshot(rebuilt).status, 'UNRESOLVED');
});
