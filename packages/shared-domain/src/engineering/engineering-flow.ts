import {
  contentFingerprint,
  stableSerialize,
} from './content-fingerprint.ts';
import {
  engineeringArtifactIdentity,
  validateEngineeringArtifactIdentity,
  type EngineeringArtifactIdentity,
} from './artifact-identity.ts';
import {
  knowledgeGraphEndpoint,
  type KnowledgeGraphEndpoint,
} from './graph-endpoint.ts';
import {
  executionRelationshipFingerprint,
  type DurableCalculationSnapshotReference,
} from './engineering-execution-calculation-reference.ts';

export const ENGINEERING_FLOW_FORMAT_VERSION = '1';
export const ENGINEERING_INTENT_IDENTITY_AUTHORITY = 'EngineeringArtifactIdentity' as const;
export const ENGINEERING_INTENT_IDENTITY_KIND = 'ENGINEERING_INTENT' as const;

export interface EngineeringTemporalValidity {
  readonly validFrom: string;
  readonly validTo?: string | null;
}

export interface EngineeringIntentIdentity extends EngineeringArtifactIdentity {
  readonly type: 'ENGINEERING_INTENT';
  readonly identityAuthority: typeof ENGINEERING_INTENT_IDENTITY_AUTHORITY;
  readonly identityKind: typeof ENGINEERING_INTENT_IDENTITY_KIND;
  readonly provenance: Readonly<Record<string, unknown>>;
  readonly temporalValidity: EngineeringTemporalValidity;
  readonly revision: string;
}

export interface EngineeringIntentIdentityInput {
  readonly systemCode: string;
  readonly slug: string;
  readonly sequence: number;
  readonly name: string;
  readonly version: string;
  readonly revision?: string;
  readonly provenance: Readonly<Record<string, unknown>>;
  readonly temporalValidity: EngineeringTemporalValidity;
  readonly metadata?: Readonly<Record<string, string>>;
}

export function engineeringIntentIdentity(
  input: EngineeringIntentIdentityInput,
): EngineeringIntentIdentity {
  const base = engineeringArtifactIdentity({
    type: 'ENGINEERING_INTENT',
    systemCode: input.systemCode,
    slug: input.slug,
    sequence: input.sequence,
    name: input.name,
    version: input.version,
    metadata: input.metadata,
  });
  const identity = {
    ...base,
    identityAuthority: ENGINEERING_INTENT_IDENTITY_AUTHORITY,
    identityKind: ENGINEERING_INTENT_IDENTITY_KIND,
    provenance: clone(input.provenance),
    temporalValidity: clone(input.temporalValidity),
    revision: input.revision ?? input.version,
  } as EngineeringIntentIdentity;
  const errors = validateEngineeringIntentIdentity(identity);
  if (errors.length > 0) throw new Error(`Invalid engineering intent identity: ${errors.join('; ')}`);
  return deepFreeze(identity);
}

export function validateEngineeringIntentIdentity(
  identity: EngineeringIntentIdentity,
): readonly string[] {
  const errors: string[] = [];
  if (identity.type !== 'ENGINEERING_INTENT') errors.push('Intent identity must use ENGINEERING_INTENT.');
  if (identity.identityAuthority !== ENGINEERING_INTENT_IDENTITY_AUTHORITY) errors.push('Intent identity must use EngineeringArtifactIdentity authority.');
  if (identity.identityKind !== ENGINEERING_INTENT_IDENTITY_KIND) errors.push('Intent identity must use ENGINEERING_INTENT identity kind.');
  if (identity.revision.trim().length === 0) errors.push('Intent revision must be non-empty.');
  if (!identity.provenance || typeof identity.provenance !== 'object') errors.push('Intent provenance must be present.');
  errors.push(...validateTemporalValidity(identity.temporalValidity));
  return errors;
}

export type DynamicInputValueType = 'NUMBER' | 'STRING' | 'BOOLEAN' | 'DATE' | 'ENUM' | 'JSON';

export interface DynamicInputDescriptorProvenance {
  readonly source: string;
  readonly recordedAt: string;
  readonly authority?: string | null;
}

export interface DynamicInputDescriptor {
  readonly identity: string;
  readonly semanticKey: string;
  readonly displayLabel: string;
  readonly type: DynamicInputValueType;
  readonly unit: string | null;
  readonly requirementIdentity: EngineeringArtifactIdentity;
  readonly requirementRevision: string;
  readonly provenance: DynamicInputDescriptorProvenance;
}

export interface DynamicInputDescriptorInput extends Omit<DynamicInputDescriptor, 'identity'> {
  readonly identity?: string;
}

export function dynamicInputDescriptorIdentity(
  input: Pick<DynamicInputDescriptor, 'semanticKey' | 'type' | 'unit' | 'requirementIdentity' | 'requirementRevision'>,
): string {
  return `DID-${contentFingerprint({
    kind: 'DYNAMIC_INPUT_DESCRIPTOR',
    semanticKey: input.semanticKey,
    type: input.type,
    unit: input.unit,
    requirementIdentity: input.requirementIdentity.id,
    requirementRevision: input.requirementRevision,
  })}`;
}

export function dynamicInputDescriptor(input: DynamicInputDescriptorInput): DynamicInputDescriptor {
  const identity = dynamicInputDescriptorIdentity(input);
  if (input.identity !== undefined && input.identity !== identity) {
    throw new Error('Dynamic input descriptor identity does not match semantic content.');
  }
  if (!input.semanticKey.trim() || !input.requirementRevision.trim()) {
    throw new Error('Dynamic input descriptor semanticKey and requirementRevision are mandatory.');
  }
  return deepFreeze({ ...clone(input), identity });
}

export type SubmittedInput = Readonly<Record<string, unknown>>;

export function submittedInputFingerprint(submittedInput: SubmittedInput): string {
  return contentFingerprint({ kind: 'SUBMITTED_INPUT', submittedInput });
}

export interface ExplanationBasis {
  readonly guideline: { readonly identity: EngineeringArtifactIdentity; readonly version: string };
  readonly requirement: { readonly identity: EngineeringArtifactIdentity; readonly version: string };
  readonly rule: { readonly identity: EngineeringArtifactIdentity; readonly version: string };
  readonly evaluatorVersion: string;
  readonly consumedContextFacts: readonly string[];
  readonly factResolution: Readonly<Record<string, 'KNOWN' | 'UNKNOWN' | 'UNRESOLVED' | 'CONFLICTING'>>;
  readonly applicabilityOutcome: 'APPLICABLE' | 'NOT_APPLICABLE' | 'UNKNOWN' | 'UNRESOLVED' | 'CONFLICTING';
  readonly activationOutcome: 'ACTIVATED' | 'NOT_ACTIVATED' | 'UNKNOWN' | 'UNRESOLVED' | 'CONFLICTING';
  readonly dependencies: readonly string[];
  readonly evidenceState: 'SUFFICIENT' | 'INSUFFICIENT' | 'UNKNOWN' | 'UNRESOLVED' | 'CONFLICTING';
  readonly provenance: Readonly<Record<string, unknown>>;
  readonly explanationRuleVersion: string;
  readonly explanationFingerprint: string;
}

export type ExplanationBasisInput = Omit<ExplanationBasis, 'explanationFingerprint'> & { readonly explanationFingerprint?: string };

export function explanationBasisFingerprint(input: ExplanationBasisInput): string {
  const { explanationFingerprint: _ignored, ...content } = input;
  return contentFingerprint({ kind: 'EXPLANATION_BASIS', ...content });
}

export function explanationBasis(input: ExplanationBasisInput): ExplanationBasis {
  const fingerprint = explanationBasisFingerprint(input);
  if (input.explanationFingerprint !== undefined && input.explanationFingerprint !== fingerprint) {
    throw new Error('Explanation basis fingerprint does not match content.');
  }
  return deepFreeze({ ...clone(input), explanationFingerprint: fingerprint });
}

export interface EngineeringEvidence {
  readonly identity: string;
  readonly state: 'PRESENT' | 'MISSING' | 'UNKNOWN' | 'UNRESOLVED' | 'CONFLICTING';
  readonly content?: unknown;
  readonly provenance?: Readonly<Record<string, unknown>>;
}

export interface EvidenceFulfillment {
  readonly evidenceIdentity: string;
  readonly fulfilled: boolean | 'UNKNOWN' | 'UNRESOLVED' | 'CONFLICTING';
}

export interface EvidenceSufficiency {
  readonly status: 'SUFFICIENT' | 'INSUFFICIENT' | 'UNKNOWN' | 'UNRESOLVED' | 'CONFLICTING';
  readonly fulfilled: readonly EvidenceFulfillment[];
}

export interface EvidenceAuthority {
  readonly status: 'AUTHORITATIVE' | 'NON_AUTHORITATIVE' | 'UNKNOWN' | 'UNRESOLVED' | 'CONFLICTING';
  readonly authorityIdentity?: string;
}

export interface EngineeringFlow {
  readonly intent: EngineeringIntentIdentity;
  readonly context: Readonly<Record<string, unknown>>;
  readonly guideline: EngineeringArtifactIdentity;
  readonly requirements: readonly EngineeringArtifactIdentity[];
  readonly rules: readonly EngineeringArtifactIdentity[];
  readonly inputContract: readonly DynamicInputDescriptor[];
  readonly evidenceRequirements: readonly string[];
  readonly flowFingerprint: string;
}

export function engineeringFlowFingerprint(input: Omit<EngineeringFlow, 'flowFingerprint'>): string {
  return contentFingerprint({ kind: 'ENGINEERING_FLOW', ...input });
}

export interface EngineeringExecutionSnapshot {
  readonly formatVersion: string;
  readonly projectId: string;
  readonly intent: EngineeringIntentIdentity;
  readonly context: Readonly<Record<string, unknown>>;
  readonly flow: EngineeringFlow;
  readonly guideline: EngineeringArtifactIdentity;
  readonly requirements: readonly EngineeringArtifactIdentity[];
  readonly rules: readonly EngineeringArtifactIdentity[];
  readonly applicability: Readonly<Record<string, unknown>>;
  readonly activations: Readonly<Record<string, unknown>>;
  readonly inputContract: readonly DynamicInputDescriptor[];
  readonly submittedInput: SubmittedInput;
  readonly submittedInputFingerprint: string;
  readonly evidenceRequirements: readonly string[];
  readonly evidence: readonly EngineeringEvidence[];
  readonly validation: Readonly<Record<string, unknown>>;
  readonly decisionReferences: readonly EngineeringArtifactIdentity[];
  readonly explanationBasis: readonly ExplanationBasis[];
  readonly status: 'COMPLETED' | 'REVIEW_REQUIRED' | 'INVALID' | 'UNRESOLVED';
  readonly recordedAt: string;
  readonly validAt: string;
  readonly durableCalculationReferences?: readonly DurableCalculationSnapshotReference[];
  readonly relationshipFingerprint?: string;
  readonly flowFingerprint: string;
  readonly executionFingerprint: string;
}

export type EngineeringExecutionSnapshotInput = Omit<EngineeringExecutionSnapshot, 'formatVersion' | 'submittedInputFingerprint' | 'flowFingerprint' | 'executionFingerprint'> & {
  readonly submittedInputFingerprint?: string;
  readonly flowFingerprint?: string;
  readonly executionFingerprint?: string;
};

export function executionSnapshotFingerprint(snapshot: Omit<EngineeringExecutionSnapshot, 'executionFingerprint'>): string {
  return contentFingerprint({ kind: 'ENGINEERING_EXECUTION_SNAPSHOT', ...snapshot });
}

export function createEngineeringExecutionSnapshot(input: EngineeringExecutionSnapshotInput): EngineeringExecutionSnapshot {
  const submittedFingerprint = submittedInputFingerprint(input.submittedInput);
  if (input.submittedInputFingerprint !== undefined && input.submittedInputFingerprint !== submittedFingerprint) {
    throw new Error('Submitted input fingerprint does not match content.');
  }
  const flowFingerprint = engineeringFlowFingerprint(input.flow);
  if (input.flowFingerprint !== undefined && input.flowFingerprint !== flowFingerprint) {
    throw new Error('Flow fingerprint does not match content.');
  }
  const explanation = input.explanationBasis.map((basis) => explanationBasis(basis));
  const snapshotWithoutFingerprint = {
    formatVersion: ENGINEERING_FLOW_FORMAT_VERSION,
    ...clone(input),
    explanationBasis: explanation,
    submittedInputFingerprint: submittedFingerprint,
    flowFingerprint,
  } as Omit<EngineeringExecutionSnapshot, 'executionFingerprint'>;
  const executionFingerprint = executionSnapshotFingerprint(snapshotWithoutFingerprint);
  if (input.executionFingerprint !== undefined && input.executionFingerprint !== executionFingerprint) {
    throw new Error('Execution fingerprint does not match content.');
  }
  return deepFreeze({ ...snapshotWithoutFingerprint, executionFingerprint });
}

export function bindDurableCalculationReferencesToExecution(
  snapshot: EngineeringExecutionSnapshot,
  durableCalculationReferences: readonly DurableCalculationSnapshotReference[],
): EngineeringExecutionSnapshot {
  const references = durableCalculationReferences.map((reference) => ({ ...reference }));
  const rebound = createEngineeringExecutionSnapshot({
    ...snapshot,
    durableCalculationReferences: references,
    relationshipFingerprint: executionRelationshipFingerprint(references),
  });
  return rebound;
}

export type ReconstructionStatus = 'RECONSTRUCTED' | 'UNRESOLVED' | 'INVALID';

export interface HistoricalReconstruction {
  readonly status: ReconstructionStatus;
  readonly snapshot: EngineeringExecutionSnapshot | null;
  readonly explanationBasis: readonly ExplanationBasis[];
  readonly reason?: string;
}

export function reconstructEngineeringExecutionSnapshot(
  suppliedSnapshot: EngineeringExecutionSnapshot,
): HistoricalReconstruction {
  try {
    const errors = validateEngineeringExecutionSnapshot(suppliedSnapshot);
    if (errors.length > 0) return { status: 'INVALID', snapshot: null, explanationBasis: [], reason: errors.join('; ') };
    const unresolved = suppliedSnapshot.evidence.some((evidence) => evidence.state === 'UNRESOLVED') ||
      Object.values(suppliedSnapshot.applicability).some((value) => value === 'UNRESOLVED');
    if (unresolved) return { status: 'UNRESOLVED', snapshot: suppliedSnapshot, explanationBasis: suppliedSnapshot.explanationBasis, reason: 'Snapshot contains unresolved historical state.' };
    return { status: 'RECONSTRUCTED', snapshot: suppliedSnapshot, explanationBasis: suppliedSnapshot.explanationBasis };
  } catch (error) {
    return { status: 'INVALID', snapshot: null, explanationBasis: [], reason: error instanceof Error ? error.message : String(error) };
  }
}

export function validateEngineeringExecutionSnapshot(snapshot: EngineeringExecutionSnapshot): readonly string[] {
  const errors: string[] = [];
  if (snapshot.formatVersion !== ENGINEERING_FLOW_FORMAT_VERSION) errors.push('Unsupported execution snapshot format version.');
  if (snapshot.intent.type !== 'ENGINEERING_INTENT' || snapshot.intent.identityKind !== ENGINEERING_INTENT_IDENTITY_KIND) errors.push('Snapshot intent must be an ENGINEERING_INTENT identity.');
  errors.push(...validateEngineeringIntentIdentity(snapshot.intent));
  if (snapshot.submittedInputFingerprint !== submittedInputFingerprint(snapshot.submittedInput)) errors.push('Submitted input fingerprint does not match snapshot content.');
  if (snapshot.flowFingerprint !== engineeringFlowFingerprint(snapshot.flow)) errors.push('Flow fingerprint does not match snapshot content.');
  for (const basis of snapshot.explanationBasis) if (basis.explanationFingerprint !== explanationBasisFingerprint(basis)) errors.push('Explanation fingerprint does not match snapshot content.');
  if (snapshot.executionFingerprint !== executionSnapshotFingerprint(snapshotWithoutExecutionFingerprint(snapshot))) errors.push('Execution fingerprint does not match snapshot content.');
  if (!nonEmptyString(snapshot.projectId)) errors.push('Execution projectId must be non-empty.');
  if (snapshot.inputContract.some((descriptor) => snapshot.submittedInput[descriptor.identity] === undefined)) errors.push('Submitted input must be keyed by descriptor identity for every descriptor.');
  if (!isIsoTimestamp(snapshot.recordedAt) || !isIsoTimestamp(snapshot.validAt)) errors.push('Snapshot recordedAt and validAt must be ISO timestamps.');
  if (snapshot.durableCalculationReferences !== undefined) {
    if (!Array.isArray(snapshot.durableCalculationReferences)) {
      errors.push('Durable calculation references must be an array.');
    } else {
      for (const reference of snapshot.durableCalculationReferences) {
        if (!reference || typeof reference !== 'object' || reference.kind !== 'DURABLE_CALCULATION_SNAPSHOT') {
          errors.push('Durable calculation reference kind is invalid.');
          continue;
        }
        if (!nonEmptyString(reference.projectId) || !nonEmptyString(reference.snapshotId) || !nonEmptyString(reference.fingerprint)) {
          errors.push('Durable calculation references require project, snapshot, and fingerprint values.');
        }
        if (reference.projectId !== snapshot.projectId) errors.push('Durable calculation references must share execution project scope.');
        if (reference.calculationIdentity?.type !== 'CALCULATION') {
          errors.push('Durable calculation references must use CALCULATION identities.');
        } else {
          errors.push(...validateEngineeringArtifactIdentity(reference.calculationIdentity).map((error) => `Durable calculation reference identity is invalid: ${error}`));
        }
      }
      if (snapshot.relationshipFingerprint !== executionRelationshipFingerprint(snapshot.durableCalculationReferences)) {
        errors.push('Execution relationship fingerprint does not match snapshot content.');
      }
    }
  } else if (snapshot.relationshipFingerprint !== undefined) {
    errors.push('Execution relationship fingerprint requires durable calculation references.');
  }
  return errors;
}

export function engineeringIntentEndpoint(intent: EngineeringIntentIdentity): KnowledgeGraphEndpoint {
  return knowledgeGraphEndpoint({ kind: 'ARTIFACT', status: 'RESOLVED', identity: intent });
}

export function createSoilInvestigationGoldenFlow(): EngineeringFlow {
  const intent = engineeringIntentIdentity({
    systemCode: 'SA', slug: 'SOIL-INVESTIGATION', sequence: 1,
    name: 'Soil investigation intent', version: '1', revision: '1',
    provenance: { source: 'ARCHITECTURE_FIXTURE', authority: 'EngineeringArtifactIdentity' },
    temporalValidity: { validFrom: '2026-01-01T00:00:00.000Z', validTo: null },
  });
  const guideline = engineeringArtifactIdentity({ type: 'SOURCE', systemCode: 'SA', slug: 'SOIL-GUIDELINE', sequence: 1, name: 'Soil investigation guideline', version: '1' });
  const requirement = engineeringArtifactIdentity({ type: 'PRIMITIVE', systemCode: 'SA', slug: 'SOIL-REQUIREMENT', sequence: 1, name: 'Soil classification requirement', version: '1' });
  const descriptor = dynamicInputDescriptor({
    semanticKey: 'soil.classification', displayLabel: 'Soil classification', type: 'ENUM', unit: null,
    requirementIdentity: requirement, requirementRevision: '1', provenance: { source: 'ARCHITECTURE_FIXTURE', recordedAt: '2026-01-01T00:00:00.000Z' },
  });
  const flow = { intent, context: { fixture: 'SOIL_INVESTIGATION' }, guideline, requirements: [requirement], rules: [], inputContract: [descriptor], evidenceRequirements: ['SOIL_OBSERVATION'] };
  return deepFreeze({ ...flow, flowFingerprint: engineeringFlowFingerprint(flow) });
}

function snapshotWithoutExecutionFingerprint(snapshot: EngineeringExecutionSnapshot): Omit<EngineeringExecutionSnapshot, 'executionFingerprint'> {
  const { executionFingerprint: _ignored, ...rest } = snapshot;
  return rest;
}

function validateTemporalValidity(value: EngineeringTemporalValidity): string[] {
  if (!value || !isIsoTimestamp(value.validFrom)) return ['Temporal validity validFrom must be an ISO timestamp.'];
  if (value.validTo !== undefined && value.validTo !== null && !isIsoTimestamp(value.validTo)) return ['Temporal validity validTo must be an ISO timestamp or null.'];
  return [];
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.includes('T') && !Number.isNaN(Date.parse(value));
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

export function serializeEngineeringExecutionSnapshot(snapshot: EngineeringExecutionSnapshot): string {
  const errors = validateEngineeringExecutionSnapshot(snapshot);
  if (errors.length > 0) throw new Error(`Invalid engineering execution snapshot: ${errors.join('; ')}`);
  return stableSerialize(snapshot);
}

export function deserializeEngineeringExecutionSnapshot(serialized: string): EngineeringExecutionSnapshot {
  const parsed = JSON.parse(serialized) as EngineeringExecutionSnapshot;
  const errors = validateEngineeringExecutionSnapshot(parsed);
  if (errors.length > 0) throw new Error(`Invalid serialized engineering execution snapshot: ${errors.join('; ')}`);
  return deepFreeze(parsed);
}
