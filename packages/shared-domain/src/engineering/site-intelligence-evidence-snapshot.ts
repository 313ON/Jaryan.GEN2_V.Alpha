import { contentFingerprint } from './content-fingerprint.ts';
import type { EngineeringArtifactIdentity } from './artifact-identity.ts';

export type EvidenceAcquisitionState = 'ACQUIRED' | 'PARTIAL' | 'UNKNOWN' | 'FAILED';
export type EvidenceValidationState = 'UNVALIDATED' | 'VALIDATED' | 'CONFLICTING';

export interface SiteIntelligenceEvidenceSnapshotInput {
  readonly snapshotId: string;
  readonly evidenceIdentity: EngineeringArtifactIdentity;
  readonly siteLocationId: string;
  readonly acquiredAt: string;
  readonly acquisitionState: EvidenceAcquisitionState;
  readonly validationState: EvidenceValidationState;
  readonly provider: string;
  readonly sourceIdentifier: string;
  readonly sourceRevision?: string | null;
  readonly package: Readonly<Record<string, unknown>>;
  readonly limitations: readonly string[];
  readonly supersedesSnapshotId?: string | null;
}

export interface SiteIntelligenceEvidenceSnapshot extends SiteIntelligenceEvidenceSnapshotInput {
  readonly formatVersion: '1';
  readonly fingerprint: string;
}

export function createSiteIntelligenceEvidenceSnapshot(input: SiteIntelligenceEvidenceSnapshotInput): SiteIntelligenceEvidenceSnapshot {
  if (!input.snapshotId || !input.siteLocationId || !input.acquiredAt) throw new Error('Evidence snapshot identity and acquisition time are required.');
  if (input.evidenceIdentity.type !== 'SOURCE') throw new Error('Evidence identity must use the SOURCE artifact type.');
  const snapshot = { ...clone(input), formatVersion: '1' as const, fingerprint: contentFingerprint({ kind: 'SITE_INTELLIGENCE_EVIDENCE_SNAPSHOT', formatVersion: '1', ...input }) };
  return deepFreeze(snapshot);
}

export function verifySiteIntelligenceEvidenceSnapshot(snapshot: SiteIntelligenceEvidenceSnapshot): boolean {
  const { fingerprint: _fingerprint, formatVersion: _formatVersion, ...input } = snapshot;
  return contentFingerprint({ kind: 'SITE_INTELLIGENCE_EVIDENCE_SNAPSHOT', formatVersion: '1', ...input }) === snapshot.fingerprint;
}

function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
function deepFreeze<T>(value: T): T { if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value; Object.freeze(value); for (const key of Object.keys(value as object)) deepFreeze((value as Record<string, unknown>)[key]); return value; }
