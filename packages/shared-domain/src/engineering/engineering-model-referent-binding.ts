import { contentFingerprint } from './content-fingerprint.ts';
import {
  type EngineeringArtifactIdentity,
  validateEngineeringArtifactIdentity,
} from './artifact-identity.ts';
import {
  type PhysicalReferentIdentity,
  validatePhysicalReferentIdentity,
} from './physical-referent-identity.ts';

export type EngineeringModelReferentBindingResolution =
  | 'RESOLVED'
  | 'UNRESOLVED'
  | 'AMBIGUOUS'
  | 'INVALID'
  | 'CONFLICTING';

export interface EngineeringModelReferentBinding {
  readonly bindingKind: 'ENGINEERING_MODEL_REFERENT_BINDING';
  readonly modelIdentity: EngineeringArtifactIdentity;
  readonly referentIdentity: PhysicalReferentIdentity;
  readonly projectId: string;
  readonly applicabilityContext: string | null;
  readonly validFrom: string | null;
  readonly validTo: string | null;
  readonly recordedAt: string;
  readonly evidenceReferences: readonly EngineeringArtifactIdentity[];
  readonly resolution: EngineeringModelReferentBindingResolution;
  readonly provenance: Readonly<Record<string, unknown>>;
  readonly fingerprint: string;
}

export type EngineeringModelReferentBindingInput = Omit<
  EngineeringModelReferentBinding,
  'bindingKind' | 'fingerprint'
> & { readonly bindingKind?: 'ENGINEERING_MODEL_REFERENT_BINDING' };

export function engineeringModelReferentBinding(
  input: EngineeringModelReferentBindingInput,
): EngineeringModelReferentBinding {
  const errors = validateEngineeringModelReferentBinding(input);
  if (errors.length > 0) {
    throw new Error(`Invalid engineering model referent binding: ${errors.join('; ')}`);
  }
  const evidenceReferences = canonicalEvidence(input.evidenceReferences);
  const withoutFingerprint = {
    bindingKind: 'ENGINEERING_MODEL_REFERENT_BINDING' as const,
    modelIdentity: clone(input.modelIdentity),
    referentIdentity: clone(input.referentIdentity),
    projectId: input.projectId,
    applicabilityContext: input.applicabilityContext,
    validFrom: input.validFrom,
    validTo: input.validTo,
    recordedAt: input.recordedAt,
    evidenceReferences,
    resolution: input.resolution,
    provenance: clone(input.provenance),
  };
  return deepFreeze({
    ...withoutFingerprint,
    fingerprint: contentFingerprint(withoutFingerprint),
  });
}

export function validateEngineeringModelReferentBinding(
  input: EngineeringModelReferentBindingInput,
): readonly string[] {
  if (!input || typeof input !== 'object') return ['Binding must be provided.'];
  const errors: string[] = [];
  if (input.bindingKind !== undefined && input.bindingKind !== 'ENGINEERING_MODEL_REFERENT_BINDING') {
    errors.push('Binding kind is invalid.');
  }
  errors.push(...validateEngineeringArtifactIdentity(input.modelIdentity).map((e) => `Model identity: ${e}`));
  errors.push(...validatePhysicalReferentIdentity(input.referentIdentity).map((e) => `Referent identity: ${e}`));
  if (typeof input.projectId !== 'string' || input.projectId.trim().length === 0) errors.push('Project id must be non-empty.');
  if (input.applicabilityContext !== null && (typeof input.applicabilityContext !== 'string' || input.applicabilityContext.trim().length === 0)) errors.push('Applicability context must be non-empty or null.');
  for (const [label, value, nullable] of [['validFrom', input.validFrom, true], ['validTo', input.validTo, true], ['recordedAt', input.recordedAt, false]] as const) {
    if (nullable && value === null) continue;
    if (typeof value !== 'string' || !isIsoTimestamp(value)) errors.push(`${label} must be an ISO-8601 timestamp or null.`);
  }
  if (input.validFrom !== null && input.validTo !== null && isIsoTimestamp(input.validFrom) && isIsoTimestamp(input.validTo) && Date.parse(input.validFrom) > Date.parse(input.validTo)) errors.push('validFrom must not be after validTo.');
  if (!Array.isArray(input.evidenceReferences)) errors.push('Evidence references must be an array.');
  else input.evidenceReferences.forEach((identity, index) => errors.push(...validateEngineeringArtifactIdentity(identity).map((e) => `Evidence reference ${index}: ${e}`)));
  if (!['RESOLVED', 'UNRESOLVED', 'AMBIGUOUS', 'INVALID', 'CONFLICTING'].includes(input.resolution)) errors.push('Resolution is invalid.');
  if (!input.provenance || typeof input.provenance !== 'object' || Array.isArray(input.provenance) || Object.keys(input.provenance).length === 0) errors.push('Provenance must be a non-empty object.');
  return errors;
}

export function validateEngineeringModelReferentBindingFingerprint(
  binding: EngineeringModelReferentBinding,
): readonly string[] {
  const errors = [...validateEngineeringModelReferentBinding(binding)];
  const { fingerprint: _fingerprint, ...content } = binding;
  if (binding.fingerprint !== contentFingerprint(content)) errors.push('Binding fingerprint does not match content.');
  return errors;
}

function canonicalEvidence(references: readonly EngineeringArtifactIdentity[]): readonly EngineeringArtifactIdentity[] {
  return [...new Map(references.map((reference) => [reference.id, clone(reference)])).values()].sort((a, b) => a.id.localeCompare(b.id));
}
function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.includes('T') && !Number.isNaN(Date.parse(value));
}
function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const key of Object.getOwnPropertyNames(value)) deepFreeze((value as Record<string, unknown>)[key]);
  return value;
}
