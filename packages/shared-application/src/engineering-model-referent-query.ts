import {
  validateEngineeringModelReferentBindingFingerprint,
  type EngineeringModelReferentBinding,
  type EngineeringModelReferentBindingResolution,
} from '@jaryan/shared-domain';

export interface EngineeringModelReferentReconstruction {
  readonly status: EngineeringModelReferentBindingResolution;
  readonly binding: EngineeringModelReferentBinding | null;
  readonly reason?: string;
}

export interface EngineeringModelReferentQuery {
  reconstruct(binding: EngineeringModelReferentBinding): EngineeringModelReferentReconstruction;
  find(bindingFingerprint: string): EngineeringModelReferentBinding | null;
}

export function createEngineeringModelReferentQuery(
  bindings: readonly EngineeringModelReferentBinding[],
): EngineeringModelReferentQuery {
  const byFingerprint = new Map<string, EngineeringModelReferentBinding>();
  for (const binding of bindings) {
    if (validateEngineeringModelReferentBindingFingerprint(binding).length === 0) {
      byFingerprint.set(binding.fingerprint, binding);
    }
  }
  return Object.freeze({
    reconstruct(binding: EngineeringModelReferentBinding): EngineeringModelReferentReconstruction {
      const errors = validateEngineeringModelReferentBindingFingerprint(binding);
      if (errors.length > 0) return { status: 'INVALID', binding: null, reason: errors.join('; ') };
      const candidate = byFingerprint.get(binding.fingerprint);
      if (!candidate) return { status: 'UNRESOLVED', binding: null, reason: 'Exact model-referent binding fingerprint was not found.' };
      if (candidate.projectId !== binding.projectId || candidate.modelIdentity.id !== binding.modelIdentity.id || candidate.referentIdentity.canonicalIdentity !== binding.referentIdentity.canonicalIdentity) return { status: 'CONFLICTING', binding: null, reason: 'Stored binding conflicts with the requested project, model revision, or physical referent.' };
      return { status: candidate.resolution, binding: candidate };
    },
    find(bindingFingerprint: string): EngineeringModelReferentBinding | null {
      return typeof bindingFingerprint === 'string' ? byFingerprint.get(bindingFingerprint) ?? null : null;
    },
  });
}
