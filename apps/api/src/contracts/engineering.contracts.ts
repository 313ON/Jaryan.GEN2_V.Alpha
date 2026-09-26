import type {
  GovernedSuperAdobeExecution,
  GovernedSuperAdobeInput,
  HistoricalEvidenceResult,
} from '@jaryan/shared-application';
import type {
  DurableCalculationSnapshot,
  EngineeringArtifactIdentity,
  EngineeringExecutionReference,
  FingerprintVerificationStatus,
  FingerprintGeneration,
} from '@jaryan/shared-domain';
import type { EngineeringRequirementPackage } from '@jaryan/shared-domain';
import type { EngineeringSiteContext } from '@jaryan/shared-domain';
import { verifyDurableCalculationSnapshotFingerprint } from '@jaryan/shared-domain';

export interface EngineeringArtifactIdentityDto {
  readonly id: string;
  readonly baseId: string;
  readonly type: string;
  readonly name: string;
  readonly version: string;
  readonly metadata: Readonly<Record<string, string>>;
  readonly identityAuthority?: string;
  readonly identityKind?: string;
  readonly provenance?: Readonly<Record<string, unknown>>;
  readonly temporalValidity?: Readonly<{ validFrom: string; validTo?: string | null }>;
  readonly revision?: string;
}

export interface GovernedSuperAdobeRequestDto {
  readonly innerDiameterM: number;
  readonly wallThicknessM: number;
  readonly bagWidthM: number;
  readonly rowHeightM: number;
  readonly domeHeightM: number;
  readonly geometryType: 'circular' | 'pointed' | 'parabolic';
  readonly compactedDensityKgM3: number;
  readonly lateralDemandKn?: number;
  readonly overturningMomentKnM?: number;
}

export interface EngineeringRequirementPackageResponseDto extends EngineeringRequirementPackage {}

export interface GovernedSnapshotBindingDto {
  readonly calculationIdentity: EngineeringArtifactIdentityDto;
  readonly snapshotId: string;
  readonly outcome: 'COMPLETED' | 'FAILED';
}

export type GovernedSuperAdobeResponseDto =
  | {
      readonly status: 'COMPLETED';
      readonly execution: unknown;
      readonly snapshotBindings: readonly GovernedSnapshotBindingDto[];
    }
  | {
      readonly status: 'INVALID_INPUT';
      readonly errors: readonly string[];
    }
  | {
      readonly status: 'PARTIAL';
      readonly executionId: string;
      readonly snapshotBindings: readonly GovernedSnapshotBindingDto[];
      readonly diagnostic: string;
    };

export interface DurableCalculationSnapshotDto {
  readonly formatVersion: string;
  readonly snapshotId: string;
  readonly calculationIdentity: EngineeringArtifactIdentityDto;
  readonly originExecution?: EngineeringExecutionReference;
  readonly executionReference: string;
  readonly outcome: 'COMPLETED' | 'FAILED';
  readonly algorithmVersion: string;
  readonly fingerprint: string;
  readonly method: string;
  readonly formula: string;
  readonly inputs: unknown;
  readonly effectiveAssumptions: readonly unknown[];
  readonly knowledgeBindings: readonly unknown[];
  readonly provenanceBindings: unknown;
  readonly provenanceGraph: unknown;
  readonly completedOutputs: unknown;
  readonly failedDiagnostics: readonly unknown[];
  readonly projectContext?: Readonly<Record<string, unknown>>;
  readonly chronology?: Readonly<Record<string, unknown>>;
}

export interface HistoricalEvidenceResponseDto {
  readonly status: HistoricalEvidenceResult['status'];
  readonly calculationIdentity: EngineeringArtifactIdentityDto | null;
  readonly snapshot: DurableCalculationSnapshotDto | null;
  readonly reconstruction: unknown | null;
  readonly fingerprintVerification: {
    readonly status: FingerprintVerificationStatus;
    readonly generation: FingerprintGeneration | null;
    readonly expectedFingerprint: string | null;
    readonly actualFingerprint: string;
    readonly diagnostic?: string;
  } | null;
  readonly diagnostic?: string;
}

export interface DurableCalculationSnapshotSummaryDto {
  readonly snapshotId: string;
  readonly calculationIdentity: EngineeringArtifactIdentityDto;
  readonly originExecution?: EngineeringExecutionReference;
  readonly executionReference: string;
  readonly outcome: 'COMPLETED' | 'FAILED';
  readonly algorithmVersion: string;
  readonly fingerprint: string;
  readonly fingerprintVerification: {
    readonly status: FingerprintVerificationStatus;
    readonly generation: FingerprintGeneration | null;
    readonly expectedFingerprint: string | null;
    readonly actualFingerprint: string;
    readonly diagnostic?: string;
  };
  readonly method: string;
  readonly formula: string;
  readonly projectContext?: Readonly<Record<string, unknown>>;
  readonly chronology?: Readonly<Record<string, unknown>>;
}

export function toGovernedSuperAdobeInput(
  dto: GovernedSuperAdobeRequestDto,
): GovernedSuperAdobeInput {
  return {
    innerDiameterM: dto.innerDiameterM,
    wallThicknessM: dto.wallThicknessM,
    bagWidthM: dto.bagWidthM,
    rowHeightM: dto.rowHeightM,
    domeHeightM: dto.domeHeightM,
    geometryType: dto.geometryType,
    compactedDensityKgM3: dto.compactedDensityKgM3,
    ...(dto.lateralDemandKn === undefined ? {} : { lateralDemandKn: dto.lateralDemandKn }),
    ...(dto.overturningMomentKnM === undefined ? {} : { overturningMomentKnM: dto.overturningMomentKnM }),
  };
}

export function toGovernedSuperAdobeResponse(
  result: GovernedSuperAdobeExecution,
): GovernedSuperAdobeResponseDto {
  if (result.status === 'COMPLETED') {
    return {
      status: 'COMPLETED',
      execution: result.execution,
      snapshotBindings: result.snapshotBindings.map((binding) => ({
        ...binding,
        calculationIdentity: toEngineeringArtifactIdentityDto(binding.calculationIdentity),
      })),
    };
  }
  if (result.status === 'INVALID_INPUT') {
    return { status: 'INVALID_INPUT', errors: result.errors };
  }
  return {
    status: 'PARTIAL',
    executionId: result.executionId,
    snapshotBindings: result.snapshotBindings.map((binding) => ({
      ...binding,
      calculationIdentity: toEngineeringArtifactIdentityDto(binding.calculationIdentity),
    })),
    diagnostic: result.diagnostic,
  };
}

export function toHistoricalEvidenceResponse(
  result: HistoricalEvidenceResult,
): HistoricalEvidenceResponseDto {
  return {
    status: result.status,
    calculationIdentity: result.calculationIdentity === null
      ? null
      : toEngineeringArtifactIdentityDto(result.calculationIdentity),
    snapshot: result.snapshot === null ? null : toDurableCalculationSnapshotDto(result.snapshot),
    reconstruction: result.reconstruction,
    fingerprintVerification: result.fingerprintVerification,
    ...(result.diagnostic === undefined ? {} : { diagnostic: result.diagnostic }),
  };
}

export function toDurableCalculationSnapshotSummary(
  snapshot: DurableCalculationSnapshot,
): DurableCalculationSnapshotSummaryDto {
  return {
    snapshotId: snapshot.snapshotId,
    calculationIdentity: toEngineeringArtifactIdentityDto(snapshot.calculationIdentity),
    ...(snapshot.originExecution === undefined ? {} : { originExecution: snapshot.originExecution }),
    executionReference: snapshot.executionReference,
    outcome: snapshot.outcome,
    algorithmVersion: snapshot.algorithmVersion,
    fingerprint: snapshot.fingerprint,
    fingerprintVerification: verifySnapshotFingerprint(snapshot),
    method: snapshot.method,
    formula: snapshot.formula,
    ...(snapshot.projectContext === undefined ? {} : { projectContext: snapshot.projectContext }),
    ...(snapshot.chronology === undefined ? {} : { chronology: snapshot.chronology }),
  };
}

function verifySnapshotFingerprint(snapshot: DurableCalculationSnapshot) {
  return verifyDurableCalculationSnapshotFingerprint(snapshot);
}

function toEngineeringArtifactIdentityDto(
  identity: EngineeringArtifactIdentity,
): EngineeringArtifactIdentityDto {
  return {
    id: identity.id,
    baseId: identity.baseId,
    type: identity.type,
    name: identity.name,
    version: identity.version,
    metadata: identity.metadata,
    ...(identity.identityAuthority === undefined ? {} : { identityAuthority: identity.identityAuthority }),
    ...('identityKind' in identity && typeof identity.identityKind === 'string'
      ? { identityKind: identity.identityKind }
      : {}),
    ...(identity.provenance === undefined ? {} : { provenance: identity.provenance }),
    ...(identity.temporalValidity === undefined ? {} : { temporalValidity: identity.temporalValidity }),
    ...(identity.revision === undefined ? {} : { revision: identity.revision }),
  };
}

function toDurableCalculationSnapshotDto(
  snapshot: DurableCalculationSnapshot,
): DurableCalculationSnapshotDto {
  return {
    formatVersion: snapshot.formatVersion,
    snapshotId: snapshot.snapshotId,
    calculationIdentity: toEngineeringArtifactIdentityDto(snapshot.calculationIdentity),
    ...(snapshot.originExecution === undefined ? {} : { originExecution: snapshot.originExecution }),
    executionReference: snapshot.executionReference,
    outcome: snapshot.outcome,
    algorithmVersion: snapshot.algorithmVersion,
    fingerprint: snapshot.fingerprint,
    method: snapshot.method,
    formula: snapshot.formula,
    inputs: snapshot.inputs,
    effectiveAssumptions: snapshot.effectiveAssumptions,
    knowledgeBindings: snapshot.knowledgeBindings,
    provenanceBindings: snapshot.provenanceBindings,
    provenanceGraph: snapshot.provenanceGraph,
    completedOutputs: snapshot.completedOutputs,
    failedDiagnostics: snapshot.failedDiagnostics,
    ...(snapshot.projectContext === undefined ? {} : { projectContext: snapshot.projectContext }),
    ...(snapshot.chronology === undefined ? {} : { chronology: snapshot.chronology }),
  };
}
