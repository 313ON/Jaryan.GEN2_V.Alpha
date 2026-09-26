import { contentFingerprint } from './content-fingerprint.ts';
import type { ArchitecturalSiteAnalysisResult } from './architectural-site-analysis.ts';

export interface ArchitecturalSiteAnalysisSnapshotInput {
  readonly snapshotId: string;
  readonly analysisId: string;
  readonly siteLocationId: string;
  readonly generatedAt: string;
  readonly algorithmVersion: string;
  readonly evidenceSnapshotIds: readonly string[];
  readonly result: ArchitecturalSiteAnalysisResult;
}

export interface ArchitecturalSiteAnalysisSnapshot extends ArchitecturalSiteAnalysisSnapshotInput {
  readonly formatVersion: '1';
  readonly fingerprint: string;
}

export function createArchitecturalSiteAnalysisSnapshot(input: ArchitecturalSiteAnalysisSnapshotInput): ArchitecturalSiteAnalysisSnapshot {
  if (!input.snapshotId || !input.analysisId || !input.siteLocationId || !input.algorithmVersion) throw new Error('Analysis snapshot identity is incomplete.');
  if (input.evidenceSnapshotIds.length === 0) throw new Error('Analysis snapshots require at least one evidence snapshot.');
  const snapshot = { ...clone(input), formatVersion: '1' as const, fingerprint: contentFingerprint({ kind: 'ARCHITECTURAL_SITE_ANALYSIS_SNAPSHOT', formatVersion: '1', ...input }) };
  return deepFreeze(snapshot);
}

export function verifyArchitecturalSiteAnalysisSnapshot(snapshot: ArchitecturalSiteAnalysisSnapshot): boolean {
  const { fingerprint: _fingerprint, formatVersion: _formatVersion, ...input } = snapshot;
  return contentFingerprint({ kind: 'ARCHITECTURAL_SITE_ANALYSIS_SNAPSHOT', formatVersion: '1', ...input }) === snapshot.fingerprint;
}

function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
function deepFreeze<T>(value: T): T { if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value; Object.freeze(value); for (const key of Object.keys(value as object)) deepFreeze((value as Record<string, unknown>)[key]); return value; }
