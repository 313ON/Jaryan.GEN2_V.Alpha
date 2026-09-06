import { contentFingerprint } from './content-fingerprint.ts';
import {
  validateEngineeringArtifactIdentity,
  type EngineeringArtifactIdentity,
} from './artifact-identity.ts';

export interface EngineeringExecutionCalculationSnapshotSource {
  readonly projectId: string;
  readonly durableCalculationReferences: readonly DurableCalculationSnapshotReference[];
  readonly relationshipFingerprint: string;
}

export interface EngineeringExecutionReference {
  readonly kind: 'ENGINEERING_EXECUTION_SNAPSHOT';
  readonly projectId: string;
  readonly executionId: string;
}

export interface DurableCalculationSnapshotReference {
  readonly kind: 'DURABLE_CALCULATION_SNAPSHOT';
  readonly projectId: string;
  readonly snapshotId: string;
  readonly calculationIdentity: EngineeringArtifactIdentity;
  readonly fingerprint: string;
}

export function engineeringExecutionReference(
  projectId: string,
  executionId: string,
): EngineeringExecutionReference {
  if (!nonEmptyString(projectId) || !nonEmptyString(executionId)) {
    throw new Error('Execution reference project and id are mandatory.');
  }
  return deepFreeze({
    kind: 'ENGINEERING_EXECUTION_SNAPSHOT',
    projectId,
    executionId,
  });
}

export function durableCalculationSnapshotReference(
  projectId: string,
  snapshot: Pick<DurableCalculationSnapshotReference, 'snapshotId' | 'calculationIdentity' | 'fingerprint'>,
): DurableCalculationSnapshotReference {
  if (!nonEmptyString(projectId) || !snapshot || typeof snapshot !== 'object' ||
      !nonEmptyString(snapshot.snapshotId) || !nonEmptyString(snapshot.fingerprint)) {
    throw new Error('Calculation reference project, snapshot, and fingerprint are mandatory.');
  }
  if (!snapshot.calculationIdentity || snapshot.calculationIdentity.type !== 'CALCULATION') {
    throw new Error('Calculation reference must use a CALCULATION identity.');
  }
  const identityErrors = validateEngineeringArtifactIdentity(snapshot.calculationIdentity);
  if (identityErrors.length > 0) {
    throw new Error(`Calculation reference identity is invalid: ${identityErrors.join('; ')}`);
  }
  return deepFreeze({ kind: 'DURABLE_CALCULATION_SNAPSHOT', projectId, ...clone(snapshot) });
}

export function engineeringExecutionCalculationSnapshotSource(
  projectId: string,
  durableCalculationReferences: readonly DurableCalculationSnapshotReference[],
): EngineeringExecutionCalculationSnapshotSource {
  if (!nonEmptyString(projectId) || !Array.isArray(durableCalculationReferences)) {
    throw new Error('Execution calculation source project and references are mandatory.');
  }
  for (const reference of durableCalculationReferences) {
    if (!isValidDurableCalculationSnapshotReference(reference) || reference.projectId !== projectId) {
      throw new Error('Execution calculation references must be valid and project-scoped.');
    }
  }
  return deepFreeze({
    projectId,
    durableCalculationReferences: clone(durableCalculationReferences),
    relationshipFingerprint: executionRelationshipFingerprint(durableCalculationReferences),
  });
}

export function executionRelationshipFingerprint(
  references: readonly DurableCalculationSnapshotReference[],
): string {
  return contentFingerprint({ kind: 'ENGINEERING_EXECUTION_RELATIONSHIPS', references });
}

export type EngineeringExecutionCalculationResolution =
  | { readonly status: 'RESOLVED'; readonly snapshots: readonly DurableCalculationSnapshotReference[] }
  | { readonly status: 'UNRESOLVED'; readonly snapshots: readonly DurableCalculationSnapshotReference[]; readonly reason: string };

export function reconstructEngineeringExecutionCalculationReferences(
  snapshot: EngineeringExecutionCalculationSnapshotSource,
  available: readonly DurableCalculationSnapshotReference[],
): EngineeringExecutionCalculationResolution {
  if (!snapshot || typeof snapshot !== 'object' || !nonEmptyString(snapshot.projectId) || !Array.isArray(snapshot.durableCalculationReferences) ||
      snapshot.relationshipFingerprint !== executionRelationshipFingerprint(snapshot.durableCalculationReferences)) {
    return { status: 'UNRESOLVED', snapshots: [], reason: 'Execution relationship fingerprint does not match snapshot content.' };
  }
  const resolved: DurableCalculationSnapshotReference[] = [];
  for (const reference of snapshot.durableCalculationReferences) {
    if (!isValidDurableCalculationSnapshotReference(reference)) {
      return { status: 'UNRESOLVED', snapshots: resolved, reason: `Durable calculation reference ${reference?.snapshotId ?? 'unknown'} is invalid.` };
    }
    if (reference.projectId !== snapshot.projectId) {
      return { status: 'UNRESOLVED', snapshots: resolved, reason: `Calculation reference ${reference.snapshotId} has a project-scope mismatch.` };
    }
    const matches = available.filter((candidate) =>
      isValidDurableCalculationSnapshotReference(candidate) &&
      candidate.projectId === reference.projectId &&
      candidate.snapshotId === reference.snapshotId &&
      candidate.calculationIdentity.id === reference.calculationIdentity.id &&
      candidate.fingerprint === reference.fingerprint,
    );
    if (matches.length !== 1) {
      return {
        status: 'UNRESOLVED',
        snapshots: resolved,
        reason: `Durable calculation snapshot ${reference.snapshotId} is missing or does not match its pinned identity/fingerprint.`,
      };
    }
    resolved.push(matches[0]);
  }
  return { status: 'RESOLVED', snapshots: Object.freeze(resolved) };
}

function isValidDurableCalculationSnapshotReference(
  value: unknown,
): value is DurableCalculationSnapshotReference {
  if (value === null || typeof value !== 'object') return false;
  const reference = value as Partial<DurableCalculationSnapshotReference>;
  return reference.kind === 'DURABLE_CALCULATION_SNAPSHOT' &&
    nonEmptyString(reference.projectId) &&
    nonEmptyString(reference.snapshotId) &&
    nonEmptyString(reference.fingerprint) &&
    reference.calculationIdentity?.type === 'CALCULATION' &&
    validateEngineeringArtifactIdentity(reference.calculationIdentity).length === 0;
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const key of Object.getOwnPropertyNames(value)) deepFreeze((value as Record<string, unknown>)[key]);
  return value;
}
