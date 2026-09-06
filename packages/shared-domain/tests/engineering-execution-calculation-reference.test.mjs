import assert from 'node:assert/strict';
import test from 'node:test';
import {
  durableCalculationSnapshotReference,
  engineeringExecutionCalculationSnapshotSource,
  engineeringExecutionReference,
  executionRelationshipFingerprint,
  reconstructEngineeringExecutionCalculationReferences,
  rowWeightPrimitive,
  createEngineeringKnowledgePackageFromPrimitive,
} from '@jaryan/shared-domain';

const calculation = createEngineeringKnowledgePackageFromPrimitive(
  rowWeightPrimitive({ volumeM3: 1, densityKgM3: 2000 }),
).definition.calculationIdentity;

const reference = (snapshotId = 'snapshot-1', fingerprint = 'fingerprint-1') =>
  durableCalculationSnapshotReference('project-1', {
    snapshotId,
    calculationIdentity: calculation,
    fingerprint,
  });

test('calculation references are typed, immutable, and deterministic', () => {
  const first = reference();
  const second = reference();
  assert.deepEqual(first, second);
  assert.equal(Object.isFrozen(first), true);
  assert.equal(Object.isFrozen(first.calculationIdentity), true);
  assert.equal(executionRelationshipFingerprint([first]), executionRelationshipFingerprint([second]));
});

test('execution calculation source pins project scope and relationship fingerprint', () => {
  const source = engineeringExecutionCalculationSnapshotSource('project-1', [reference()]);
  assert.equal(source.projectId, 'project-1');
  assert.equal(source.relationshipFingerprint, executionRelationshipFingerprint(source.durableCalculationReferences));
  assert.equal(Object.isFrozen(source), true);
  assert.throws(
    () => engineeringExecutionCalculationSnapshotSource('project-2', [reference()]),
    /project-scoped/,
  );
});

test('reconstruction resolves only an exact pinned snapshot', () => {
  const pinned = reference();
  const source = engineeringExecutionCalculationSnapshotSource('project-1', [pinned]);
  assert.deepEqual(
    reconstructEngineeringExecutionCalculationReferences(source, [pinned]),
    { status: 'RESOLVED', snapshots: [pinned] },
  );
  assert.equal(
    reconstructEngineeringExecutionCalculationReferences(source, [reference('snapshot-1', 'changed')]).status,
    'UNRESOLVED',
  );
  assert.equal(
    reconstructEngineeringExecutionCalculationReferences(source, [
      durableCalculationSnapshotReference('project-2', {
        snapshotId: 'snapshot-1',
        calculationIdentity: calculation,
        fingerprint: 'fingerprint-1',
      }),
    ]).status,
    'UNRESOLVED',
  );
});

test('tampered relationship fingerprints remain unresolved', () => {
  const pinned = reference();
  const source = {
    ...engineeringExecutionCalculationSnapshotSource('project-1', [pinned]),
    relationshipFingerprint: 'tampered',
  };
  const result = reconstructEngineeringExecutionCalculationReferences(source, [pinned]);
  assert.equal(result.status, 'UNRESOLVED');
  assert.match(result.reason, /fingerprint/);
});

test('execution reference rejects missing identity values', () => {
  assert.throws(() => engineeringExecutionReference('', 'execution-1'), /mandatory/);
  assert.throws(() => engineeringExecutionReference('project-1', ''), /mandatory/);
});

test('malformed calculation identities cannot enter relationship references', () => {
  assert.throws(
    () => durableCalculationSnapshotReference('project-1', {
      snapshotId: 'snapshot-invalid',
      calculationIdentity: { ...calculation, id: 'CALC-invalid' },
      fingerprint: 'fingerprint-invalid',
    }),
    /identity is invalid/,
  );
  const malformed = {
    kind: 'DURABLE_CALCULATION_SNAPSHOT',
    projectId: 'project-1',
    snapshotId: 'snapshot-invalid',
    calculationIdentity: { type: 'CALCULATION' },
    fingerprint: 'fingerprint-invalid',
  };
  const source = {
    projectId: 'project-1',
    durableCalculationReferences: [malformed],
    relationshipFingerprint: executionRelationshipFingerprint([malformed]),
  };
  assert.equal(reconstructEngineeringExecutionCalculationReferences(source, []).status, 'UNRESOLVED');
  assert.equal(
    reconstructEngineeringExecutionCalculationReferences({
      projectId: 'project-1',
      durableCalculationReferences: [null],
      relationshipFingerprint: executionRelationshipFingerprint([null]),
    }, []).status,
    'UNRESOLVED',
  );
});

test('execution snapshot validation rejects malformed pinned references', () => {
  const malformed = {
    kind: 'DURABLE_CALCULATION_SNAPSHOT',
    projectId: 'project-1',
    snapshotId: '',
    calculationIdentity: { ...calculation, id: 'CALC-invalid' },
    fingerprint: '',
  };
  const source = {
    projectId: 'project-1',
    durableCalculationReferences: [malformed],
    relationshipFingerprint: executionRelationshipFingerprint([malformed]),
  };
  assert.equal(reconstructEngineeringExecutionCalculationReferences(source, []).status, 'UNRESOLVED');
});
