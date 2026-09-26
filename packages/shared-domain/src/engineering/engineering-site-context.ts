import type { EngineeringArtifactIdentity } from './artifact-identity.ts';

export type SiteFactStatus = 'KNOWN' | 'DERIVED' | 'ASSUMED' | 'UNKNOWN' | 'UNVERIFIED';
export type SiteAuthorityStatus = 'AUTHORITATIVE' | 'NON_AUTHORITATIVE' | 'UNKNOWN';

export interface SiteFactProvenance {
  readonly source: string | null;
  readonly evidenceReference: EngineeringArtifactIdentity | null;
  readonly retrievalContext: string | null;
  readonly retrievedAt: string | null;
  readonly authorityStatus: SiteAuthorityStatus;
}

export interface SiteContextFact<T = string> {
  readonly value: T | null;
  readonly unit: string | null;
  readonly status: SiteFactStatus;
  readonly provenance: SiteFactProvenance;
}

export interface EngineeringSiteContext {
  readonly location: {
    readonly latitudeDeg: SiteContextFact<number>;
    readonly longitudeDeg: SiteContextFact<number>;
    readonly locationIdentity: SiteContextFact<string>;
    readonly coordinateSource: SiteContextFact<string>;
  };
  readonly terrain: {
    readonly elevationM: SiteContextFact<number>;
    readonly slopePercent: SiteContextFact<number>;
    readonly terrainClassification: SiteContextFact<string>;
    readonly surfaceCondition: SiteContextFact<string>;
    readonly accessibility: SiteContextFact<string>;
  };
  readonly vegetation: {
    readonly presence: SiteContextFact<boolean>;
    readonly type: SiteContextFact<string>;
    readonly density: SiteContextFact<string>;
    readonly clearanceRequirement: SiteContextFact<string>;
  };
  readonly access: {
    readonly siteAccess: SiteContextFact<string>;
    readonly accessClassification: SiteContextFact<string>;
    readonly roadAccessDependency: SiteContextFact<string>;
    readonly transportConstraint: SiteContextFact<string>;
  };
  readonly siteConditions: SiteContextFact<string>;
  readonly environment: {
    readonly weather: SiteContextFact<string>;
    readonly temperature: SiteContextFact<number>;
    readonly precipitation: SiteContextFact<number>;
    readonly rainfall: SiteContextFact<number>;
    readonly wind: SiteContextFact<number>;
  };
}

export function unknownSiteFact<T>(unit: string | null = null): SiteContextFact<T> {
  return {
    value: null,
    unit,
    status: 'UNKNOWN',
    provenance: {
      source: null,
      evidenceReference: null,
      retrievalContext: null,
      retrievedAt: null,
      authorityStatus: 'UNKNOWN',
    },
  };
}

export function unknownEngineeringSiteContext(): EngineeringSiteContext {
  return {
    location: {
      latitudeDeg: unknownSiteFact<number>('deg'),
      longitudeDeg: unknownSiteFact<number>('deg'),
      locationIdentity: unknownSiteFact<string>(),
      coordinateSource: unknownSiteFact<string>(),
    },
    terrain: {
      elevationM: unknownSiteFact<number>('m'),
      slopePercent: unknownSiteFact<number>('%'),
      terrainClassification: unknownSiteFact<string>(),
      surfaceCondition: unknownSiteFact<string>(),
      accessibility: unknownSiteFact<string>(),
    },
    vegetation: {
      presence: unknownSiteFact<boolean>(),
      type: unknownSiteFact<string>(),
      density: unknownSiteFact<string>(),
      clearanceRequirement: unknownSiteFact<string>(),
    },
    access: {
      siteAccess: unknownSiteFact<string>(),
      accessClassification: unknownSiteFact<string>(),
      roadAccessDependency: unknownSiteFact<string>(),
      transportConstraint: unknownSiteFact<string>(),
    },
    siteConditions: unknownSiteFact<string>(),
    environment: {
      weather: unknownSiteFact<string>(),
      temperature: unknownSiteFact<number>('°C'),
      precipitation: unknownSiteFact<number>('mm'),
      rainfall: unknownSiteFact<number>('mm'),
      wind: unknownSiteFact<number>('m/s'),
    },
  };
}

export function validateSiteContextFact<T>(fact: SiteContextFact<T>): readonly string[] {
  const errors: string[] = [];
  if (!['KNOWN', 'DERIVED', 'ASSUMED', 'UNKNOWN', 'UNVERIFIED'].includes(fact.status)) {
    errors.push(`Unsupported site fact status: ${String(fact.status)}.`);
  }
  if (fact.status === 'UNKNOWN' && fact.value !== null) errors.push('UNKNOWN site facts must not carry a value.');
  if (fact.status !== 'UNKNOWN' && fact.value === null) errors.push('Non-UNKNOWN site facts require a value.');
  if (fact.provenance.evidenceReference === null && fact.status === 'KNOWN') {
    errors.push('KNOWN site facts require an evidence reference.');
  }
  if (fact.status === 'ASSUMED' && fact.provenance.authorityStatus === 'AUTHORITATIVE') {
    errors.push('ASSUMED site facts cannot be authoritative.');
  }
  return errors;
}
