import {
  engineeringSourceIdentityFromSourceId,
} from '@jaryan/shared-domain';
import type {
  EngineeringArtifactIdentity,
  EngineeringContextValue,
  EngineeringLaborRequirement,
  EngineeringMaterialRequirement,
  EngineeringPrerequisite,
  EngineeringRequirementPackage,
  EngineeringSiteContext,
} from '@jaryan/shared-domain';
import { unknownEngineeringSiteContext } from '@jaryan/shared-domain';
import type { SuperAdobeSolverResult } from './superadobe-solver.ts';

export interface EngineeringRequirementPackageInput {
  readonly projectId: string;
  readonly objectId: string;
  readonly objectType: string;
  readonly execution: SuperAdobeSolverResult;
  readonly siteContext?: EngineeringSiteContext;
}

export function deriveEngineeringRequirementPackage(
  input: EngineeringRequirementPackageInput,
): EngineeringRequirementPackage {
  const geometry = input.execution.calculations.find((item) => item.calculationId === 'SA-GEOM-001');
  const soilVolume = geometry?.result.value ?? null;
  const soilBasis = geometry?.calculationId ?? null;
  const sourceObjectId = input.objectId;
  const siteContext = input.siteContext ?? unknownEngineeringSiteContext();
  const evidence = input.execution.calculations
    .flatMap((calculation) => calculation.sourceIds)
    .filter((id, index, ids) => ids.indexOf(id) === index)
    .map((id) => engineeringSourceIdentityFromSourceId(id, '1'))
    .filter((identity): identity is EngineeringArtifactIdentity => identity !== null);
  const siteEvidence = [
    ...Object.values(siteContext.location),
    ...Object.values(siteContext.terrain),
    ...Object.values(siteContext.vegetation),
    ...Object.values(siteContext.access),
    siteContext.siteConditions,
    ...Object.values(siteContext.environment),
  ]
    .map((fact) => fact.provenance.evidenceReference)
    .filter((identity): identity is EngineeringArtifactIdentity => identity !== null);

  const unknownContext = <T>(unit: string | null = null): EngineeringContextValue<T> => ({
    value: null,
    unit,
    source: null,
    status: 'UNKNOWN',
  });
  const unknownMaterial = (item: string): EngineeringMaterialRequirement => ({
    item,
    quantity: null,
    unit: null,
    requirementType: 'MATERIAL',
    basis: {
      sourceObjectId,
      sourceCalculationId: null,
      evidenceReference: null,
      calculationBasis: 'No governed geometry, specification, or calculation result is available for this item.',
    },
    confidence: 'UNKNOWN',
    status: 'UNKNOWN',
  });
  const unknownLabor = (activity: string): EngineeringLaborRequirement => ({
    activity,
    estimatedManHours: null,
    crewAssumption: null,
    productivityBasis: null,
    source: null,
    confidence: 'UNKNOWN',
    status: 'UNKNOWN',
  });
  const prerequisites: EngineeringPrerequisite[] = [
    { name: 'Geometry confirmation', state: geometry ? 'AVAILABLE' : 'REQUIRED', reason: geometry ? 'Geometry calculation is present in the execution.' : 'No geometry calculation is available.', evidenceReference: geometry?.calculationId ?? null },
    { name: 'Survey', state: 'REQUIRED', reason: 'No site survey evidence is bound to this execution.', evidenceReference: null },
    { name: 'Soil investigation', state: 'REQUIRED', reason: 'The soil quantity basis is geometric volume only; soil classification and suitability remain unknown.', evidenceReference: null },
    { name: 'Site access verification', state: 'UNKNOWN', reason: 'No access observation is available.', evidenceReference: null },
    { name: 'Material specification', state: 'REQUIRED', reason: 'No governed product or material specification is bound.', evidenceReference: null },
    { name: 'Environmental dataset', state: 'UNKNOWN', reason: 'No authoritative environmental dataset is bound.', evidenceReference: null },
  ];

  return {
    projectId: input.projectId,
    engineeringObjectId: sourceObjectId,
    objectType: input.objectType,
    siteContext,
    context: {
      project: { value: input.projectId, unit: null, source: 'Authorized project context', status: 'AVAILABLE' },
      location: unknownContext(),
      elevation: unknownContext<number>('m'),
      terrain: unknownContext(),
      slope: unknownContext<number>('%'),
      accessibility: unknownContext(),
      vegetation: unknownContext(),
    },
    materials: [
      ...(soilVolume === null ? [unknownMaterial('Soil / fill')] : [{
        item: 'Soil / fill', quantity: soilVolume, unit: 'm³', requirementType: 'MATERIAL' as const,
        basis: { sourceObjectId, sourceCalculationId: soilBasis, evidenceReference: null, calculationBasis: 'Volume from the governed SuperAdobe geometry calculation SA-GEOM-001.' },
        confidence: 'HIGH' as const, status: 'DERIVED' as const,
      }]),
      unknownMaterial('Bags / gabions'),
      unknownMaterial('Barbed wire'), unknownMaterial('Concrete'), unknownMaterial('Steel / rebar'),
      unknownMaterial('Aggregate'), unknownMaterial('Timber'), unknownMaterial('Engineering consumables'),
    ],
    labor: [unknownLabor('Construction / installation'), unknownLabor('Site preparation'), unknownLabor('Survey and setting out')],
    environment: {
      weather: toEnvironmentContext(siteContext.environment.weather),
      temperature: toEnvironmentContext(siteContext.environment.temperature),
      precipitation: toEnvironmentContext(siteContext.environment.precipitation),
      rainfall: toEnvironmentContext(siteContext.environment.rainfall),
      wind: toEnvironmentContext(siteContext.environment.wind),
      seasonalConditions: unknownContext<number | string>(),
    },
    prerequisites,
    evidence: [...evidence, ...siteEvidence].filter((identity, index, identities) => identities.findIndex((candidate) => candidate.id === identity.id) === index),
    unknownInformation: [
      ...(siteContext.location.latitudeDeg.value === null ? ['Durable site location is UNKNOWN.'] : []),
      ...(siteContext.environment.weather.value === null ? ['Weather and precipitation evidence are UNKNOWN.'] : []),
      'Elevation, slope, accessibility, and vegetation are UNKNOWN.',
      'Labor rates and crew assumptions have no valid productivity basis.', 'Environmental values have no authoritative provenance.',
      'Material quantities other than the geometry-derived soil/fill volume are UNKNOWN.',
    ],
  };
}

function toEnvironmentContext<T>(fact: { readonly value: T | null; readonly unit: string | null }): EngineeringContextValue<T> {
  return { value: fact.value, unit: fact.unit, source: null, status: fact.value === null ? 'UNKNOWN' : 'PRELIMINARY' };
}
