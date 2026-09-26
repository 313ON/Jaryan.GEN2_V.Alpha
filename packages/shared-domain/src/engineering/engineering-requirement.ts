import type { EngineeringArtifactIdentity } from './artifact-identity.ts';
import type { EngineeringSiteContext } from './engineering-site-context.ts';

export type EngineeringRequirementStatus = 'DERIVED' | 'UNKNOWN' | 'REVIEW_REQUIRED';
export type EngineeringRequirementConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
export type PrerequisiteState = 'REQUIRED' | 'AVAILABLE' | 'MISSING' | 'UNKNOWN' | 'VERIFIED';

export interface EngineeringRequirementBasis {
  readonly sourceObjectId: string;
  readonly sourceCalculationId: string | null;
  readonly evidenceReference: string | null;
  readonly calculationBasis: string;
}

export interface EngineeringMaterialRequirement {
  readonly item: string;
  readonly quantity: number | null;
  readonly unit: string | null;
  readonly requirementType: 'MATERIAL' | 'CONSUMABLE';
  readonly basis: EngineeringRequirementBasis;
  readonly confidence: EngineeringRequirementConfidence;
  readonly status: EngineeringRequirementStatus;
}

export interface EngineeringLaborRequirement {
  readonly activity: string;
  readonly estimatedManHours: number | null;
  readonly crewAssumption: string | null;
  readonly productivityBasis: string | null;
  readonly source: string | null;
  readonly confidence: EngineeringRequirementConfidence;
  readonly status: EngineeringRequirementStatus;
}

export interface EngineeringContextValue<T = string> {
  readonly value: T | null;
  readonly unit: string | null;
  readonly source: string | null;
  readonly status: 'AVAILABLE' | 'UNKNOWN' | 'PRELIMINARY';
}

export interface EngineeringPrerequisite {
  readonly name: string;
  readonly state: PrerequisiteState;
  readonly reason: string;
  readonly evidenceReference: string | null;
}

export interface EngineeringRequirementPackage {
  readonly projectId: string;
  readonly engineeringObjectId: string;
  readonly objectType: string;
  readonly siteContext: EngineeringSiteContext;
  readonly context: {
    readonly project: EngineeringContextValue;
    readonly location: EngineeringContextValue;
    readonly elevation: EngineeringContextValue<number>;
    readonly terrain: EngineeringContextValue;
    readonly slope: EngineeringContextValue<number>;
    readonly accessibility: EngineeringContextValue;
    readonly vegetation: EngineeringContextValue;
  };
  readonly materials: readonly EngineeringMaterialRequirement[];
  readonly labor: readonly EngineeringLaborRequirement[];
  readonly environment: Readonly<Record<string, EngineeringContextValue<number | string>>>;
  readonly prerequisites: readonly EngineeringPrerequisite[];
  readonly evidence: readonly EngineeringArtifactIdentity[];
  readonly unknownInformation: readonly string[];
}
