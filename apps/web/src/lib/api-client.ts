export type ProjectAccessRole = 'OWNER' | 'EDITOR' | 'VIEW_ONLY';

export interface ProjectAccessResponse {
  readonly projectId: string;
  readonly userId: string;
  readonly membershipRole: ProjectAccessRole;
}

export interface ProjectSummaryResponse {
  readonly projectId: string;
  readonly name: string;
  readonly description: string | null;
}

export type FingerprintVerificationStatus =
  | 'VERIFIED_HISTORICAL'
  | 'VERIFIED_CURRENT'
  | 'UNKNOWN'
  | 'UNVERIFIABLE'
  | 'INVALID';

export interface FingerprintVerificationResponse {
  readonly status: FingerprintVerificationStatus;
  readonly generation: 'H1' | 'H2' | null;
  readonly expectedFingerprint: string | null;
  readonly actualFingerprint: string;
  readonly diagnostic?: string;
}

export interface GovernedSuperAdobeRequest {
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

export interface EngineeringRequirementPackageResponse {
  readonly projectId: string;
  readonly engineeringObjectId: string;
  readonly objectType: string;
  readonly siteContext: EngineeringSiteContextResponse;
  readonly context: Readonly<Record<string, unknown>>;
  readonly materials: readonly { readonly item: string; readonly quantity: number | null; readonly unit: string | null; readonly status: string; readonly confidence: string; readonly basis: Readonly<Record<string, unknown>> }[];
  readonly labor: readonly { readonly activity: string; readonly estimatedManHours: number | null; readonly status: string }[];
  readonly environment: Readonly<Record<string, { readonly value: number | string | null; readonly unit: string | null; readonly status: string }>>;
  readonly prerequisites: readonly { readonly name: string; readonly state: string; readonly reason: string }[];
  readonly unknownInformation: readonly string[];
}

export interface EngineeringSiteContextFactResponse {
  readonly value: string | number | boolean | null;
  readonly unit: string | null;
  readonly status: 'KNOWN' | 'DERIVED' | 'ASSUMED' | 'UNKNOWN' | 'UNVERIFIED';
  readonly provenance: Readonly<{ readonly source: string | null; readonly evidenceReference: Readonly<Record<string, unknown>> | null; readonly retrievalContext: string | null; readonly retrievedAt: string | null; readonly authorityStatus: string }>;
}

export interface EngineeringSiteContextResponse {
  readonly location: Readonly<Record<string, EngineeringSiteContextFactResponse>>;
  readonly terrain: Readonly<Record<string, EngineeringSiteContextFactResponse>>;
  readonly vegetation: Readonly<Record<string, EngineeringSiteContextFactResponse>>;
  readonly access: Readonly<Record<string, EngineeringSiteContextFactResponse>>;
  readonly siteConditions: EngineeringSiteContextFactResponse;
}

export interface ArtifactIdentityResponse {
  readonly id: string;
  readonly baseId: string;
  readonly type: string;
  readonly name: string;
  readonly version: string;
  readonly metadata: Readonly<Record<string, string>>;
  readonly revision?: string;
  readonly identityAuthority?: string;
  readonly identityKind?: string;
  readonly provenance?: Readonly<Record<string, unknown>>;
  readonly temporalValidity?: Readonly<{ validFrom: string; validTo?: string | null }>;
}

export interface SnapshotBindingResponse {
  readonly calculationIdentity: ArtifactIdentityResponse;
  readonly snapshotId: string;
  readonly outcome: 'COMPLETED' | 'FAILED';
}

export type GovernedSuperAdobeResponse =
  | { readonly status: 'COMPLETED'; readonly execution: unknown; readonly snapshotBindings: readonly SnapshotBindingResponse[] }
  | { readonly status: 'INVALID_INPUT'; readonly errors: readonly string[] }
  | { readonly status: 'PARTIAL'; readonly executionId: string; readonly snapshotBindings: readonly SnapshotBindingResponse[]; readonly diagnostic: string };

export interface HistoricalEvidenceResponse {
  readonly status: 'RESOLVED' | 'NOT_FOUND' | 'AMBIGUOUS' | 'INVALID' | 'UNKNOWN' | 'UNVERIFIABLE';
  readonly calculationIdentity: ArtifactIdentityResponse | null;
  readonly snapshot: {
    readonly snapshotId: string;
    readonly calculationIdentity: ArtifactIdentityResponse;
    readonly outcome: 'COMPLETED' | 'FAILED';
    readonly fingerprint: string;
    readonly executionReference: string;
    readonly algorithmVersion: string;
    readonly method: string;
    readonly formula: string;
    readonly inputs: unknown;
    readonly effectiveAssumptions: readonly unknown[];
    readonly knowledgeBindings: readonly unknown[];
    readonly provenanceBindings: unknown;
    readonly completedOutputs: unknown;
    readonly failedDiagnostics: readonly unknown[];
  } | null;
  readonly reconstruction: unknown | null;
  readonly fingerprintVerification: FingerprintVerificationResponse | null;
  readonly diagnostic?: string;
}

export interface SnapshotSummaryResponse {
  readonly snapshotId: string;
  readonly calculationIdentity: ArtifactIdentityResponse;
  readonly executionReference: string;
  readonly outcome: 'COMPLETED' | 'FAILED';
  readonly algorithmVersion: string;
  readonly fingerprint: string;
  readonly fingerprintVerification: FingerprintVerificationResponse;
  readonly method: string;
  readonly formula: string;
  readonly projectContext?: Readonly<Record<string, unknown>>;
  readonly chronology?: Readonly<Record<string, unknown>>;
}

export type ApiFailureKind =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'SERVER_ERROR'
  | 'NETWORK_ERROR';

export class ApiContractError extends Error {
  readonly kind: ApiFailureKind;
  readonly code: string | null;
  readonly status: number | null;
  readonly errors: readonly string[];

  constructor(
    kind: ApiFailureKind,
    message: string,
    options: { readonly code?: string | null; readonly status?: number | null; readonly errors?: readonly string[] } = {},
  ) {
    super(message);
    this.name = 'ApiContractError';
    this.kind = kind;
    this.code = options.code ?? null;
    this.status = options.status ?? null;
    this.errors = options.errors ?? [];
  }
}

export function configuredBackendProject(): { readonly apiBaseUrl: string; readonly projectId: string } | null {
  const apiBaseUrl = process.env.NEXT_PUBLIC_JARYAN_API_BASE_URL?.trim();
  const projectId = process.env.NEXT_PUBLIC_JARYAN_PROJECT_ID?.trim();
  return apiBaseUrl && projectId ? { apiBaseUrl: apiBaseUrl.replace(/\/$/, ''), projectId } : null;
}

export function configuredBackendRuntime(): { readonly apiBaseUrl: string; readonly sessionId?: string; readonly projectId?: string } | null {
  const apiBaseUrl = process.env.NEXT_PUBLIC_JARYAN_API_BASE_URL?.trim();
  if (!apiBaseUrl) return null;
  const sessionId = process.env.NEXT_PUBLIC_JARYAN_SESSION_ID?.trim();
  const projectId = process.env.NEXT_PUBLIC_JARYAN_PROJECT_ID?.trim();
  return {
    apiBaseUrl: apiBaseUrl.replace(/\/$/, ''),
    ...(sessionId ? { sessionId } : {}),
    ...(projectId ? { projectId } : {}),
  };
}

export async function authenticateDeveloperSession(
  apiBaseUrl: string,
  sessionId: string,
): Promise<void> {
  await requestJson<{ readonly authenticated: true }>(
    { apiBaseUrl, projectId: '' },
    '/auth/developer-session',
    { method: 'POST', body: JSON.stringify({ sessionId }), headers: { 'content-type': 'application/json' } },
  );
}

export async function listProjects(apiBaseUrl: string): Promise<readonly ProjectSummaryResponse[]> {
  return requestJson<readonly ProjectSummaryResponse[]>({ apiBaseUrl, projectId: '' }, '/projects', { method: 'GET' });
}

export async function readProjectAccess(
  configuration: { readonly apiBaseUrl: string; readonly projectId: string },
  signal?: AbortSignal,
): Promise<ProjectAccessResponse> {
  let response: Response;
  try {
    response = await fetch(
      `${configuration.apiBaseUrl}/projects/${encodeURIComponent(configuration.projectId)}/access`,
      { credentials: 'include', headers: { accept: 'application/json' }, signal },
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiContractError('NETWORK_ERROR', 'The engineering API could not be reached.');
  }

  if (response.ok) {
    const payload = (await response.json()) as Partial<ProjectAccessResponse>;
    if (
      typeof payload.projectId !== 'string' ||
      typeof payload.userId !== 'string' ||
      !isProjectAccessRole(payload.membershipRole)
    ) {
      throw new ApiContractError('SERVER_ERROR', 'The API returned an invalid project access contract.', { status: response.status });
    }
    return payload as ProjectAccessResponse;
  }

  let body: { readonly code?: unknown; readonly message?: unknown; readonly errors?: unknown } = {};
  try {
    body = (await response.json()) as typeof body;
  } catch {
    // Preserve the HTTP classification when the server did not return JSON.
  }
  const code = typeof body.code === 'string' ? body.code : null;
  const message = typeof body.message === 'string' ? body.message : 'The engineering API rejected the request.';
  const errors = Array.isArray(body.errors) && body.errors.every((value) => typeof value === 'string')
    ? body.errors
    : [];
  if (response.status === 401) throw new ApiContractError('UNAUTHENTICATED', message, { code, status: response.status });
  if (response.status === 403) throw new ApiContractError('FORBIDDEN', message, { code, status: response.status });
  if (response.status === 404) throw new ApiContractError('NOT_FOUND', message, { code, status: response.status });
  if (response.status === 400) throw new ApiContractError('VALIDATION_ERROR', message, { code, status: response.status, errors });
  throw new ApiContractError('SERVER_ERROR', message, { code, status: response.status, errors });
}

export async function executeGovernedSuperAdobe(
  configuration: { readonly apiBaseUrl: string; readonly projectId: string },
  input: GovernedSuperAdobeRequest,
): Promise<GovernedSuperAdobeResponse> {
  return requestJson<GovernedSuperAdobeResponse>(
    configuration,
    `/projects/${encodeURIComponent(configuration.projectId)}/calculations/superadobe`,
    { method: 'POST', body: JSON.stringify(input), headers: { 'content-type': 'application/json' } },
  );
}

export async function readEngineeringRequirementPackage(
  configuration: { readonly apiBaseUrl: string; readonly projectId: string },
  input: GovernedSuperAdobeRequest & { readonly engineeringObjectId?: string; readonly geographicCoordinates?: { readonly latitudeDeg: number; readonly longitudeDeg: number } },
): Promise<EngineeringRequirementPackageResponse> {
  return requestJson<EngineeringRequirementPackageResponse>(
    configuration,
    `/projects/${encodeURIComponent(configuration.projectId)}/engineering-package`,
    { method: 'POST', body: JSON.stringify(input), headers: { 'content-type': 'application/json' } },
  );
}

export async function readHistoricalEvidence(
  configuration: { readonly apiBaseUrl: string; readonly projectId: string },
  calculationId: string,
  snapshotId: string,
): Promise<HistoricalEvidenceResponse> {
  return requestJson<HistoricalEvidenceResponse>(
    configuration,
    `/projects/${encodeURIComponent(configuration.projectId)}/calculations/${encodeURIComponent(calculationId)}/evidence/${encodeURIComponent(snapshotId)}`,
    { method: 'GET' },
  );
}

export async function listSnapshotSummaries(
  configuration: { readonly apiBaseUrl: string; readonly projectId: string },
): Promise<readonly SnapshotSummaryResponse[]> {
  return requestJson<readonly SnapshotSummaryResponse[]>(
    configuration,
    `/projects/${encodeURIComponent(configuration.projectId)}/calculations/snapshots`,
    { method: 'GET' },
  );
}

async function requestJson<T>(
  configuration: { readonly apiBaseUrl: string; readonly projectId: string },
  path: string,
  init: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${configuration.apiBaseUrl}${path}`, {
      ...init,
      credentials: 'include',
      headers: { accept: 'application/json', ...(init.headers ?? {}) },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiContractError('NETWORK_ERROR', 'The engineering API could not be reached.');
  }
  if (response.ok) return (await response.json()) as T;
  let body: { readonly code?: unknown; readonly message?: unknown } = {};
  try { body = (await response.json()) as typeof body; } catch { /* preserve status classification */ }
  const code = typeof body.code === 'string' ? body.code : null;
  const message = typeof body.message === 'string' ? body.message : 'The engineering API rejected the request.';
  if (response.status === 401) throw new ApiContractError('UNAUTHENTICATED', message, { code, status: response.status });
  if (response.status === 403) throw new ApiContractError('FORBIDDEN', message, { code, status: response.status });
  if (response.status === 404) throw new ApiContractError('NOT_FOUND', message, { code, status: response.status });
  throw new ApiContractError('SERVER_ERROR', message, { code, status: response.status });
}

function isProjectAccessRole(value: unknown): value is ProjectAccessRole {
  return value === 'OWNER' || value === 'EDITOR' || value === 'VIEW_ONLY';
}

export interface SiteLocationResponse { readonly id: string; readonly projectId: string; readonly locationIdentity: string; readonly latitudeDeg: string | number; readonly longitudeDeg: string | number; readonly state: string; readonly source: string | null; readonly provenance: Readonly<Record<string, unknown>>; readonly boundary: readonly { readonly latitudeDeg: number; readonly longitudeDeg: number }[] | null; }

export async function readSiteLocation(configuration: { readonly apiBaseUrl: string; readonly projectId: string }, signal?: AbortSignal): Promise<SiteLocationResponse | null> {
  return requestJson<SiteLocationResponse | null>(configuration, '/projects/' + encodeURIComponent(configuration.projectId) + '/site-location', { method: 'GET', signal });
}

export async function saveSiteLocation(configuration: { readonly apiBaseUrl: string; readonly projectId: string }, input: { readonly latitudeDeg: number; readonly longitudeDeg: number; readonly locationIdentity: string; readonly state: string; readonly source: string; readonly provenance: Record<string, unknown>; readonly boundary: readonly { readonly latitudeDeg: number; readonly longitudeDeg: number }[] }): Promise<SiteLocationResponse> {
  return requestJson<SiteLocationResponse>(configuration, '/projects/' + encodeURIComponent(configuration.projectId) + '/site-location', { method: 'POST', body: JSON.stringify(input), headers: { 'content-type': 'application/json' } });
}

export interface SiteSearchCandidate { readonly displayName: string; readonly coordinates: { readonly latitudeDeg: number; readonly longitudeDeg: number }; readonly sourceIdentifier: string; readonly precision: string; }
export async function searchSiteLocations(configuration: { readonly apiBaseUrl: string; readonly projectId: string }, query: string, signal?: AbortSignal): Promise<readonly SiteSearchCandidate[]> { return requestJson<readonly SiteSearchCandidate[]>(configuration, '/projects/' + encodeURIComponent(configuration.projectId) + '/site-location/search?q=' + encodeURIComponent(query), { method: 'GET', signal }); }

export interface SiteIntelligenceResponse { readonly status: string; readonly siteLocationId: string | null; readonly coordinates: { readonly latitudeDeg: number; readonly longitudeDeg: number } | null; readonly boundaryVertexCount: number; readonly terrain: Record<string, IntelligenceFactResponse>; readonly climate: Record<string, IntelligenceFactResponse>; readonly solar: Record<string, IntelligenceFactResponse>; readonly soil: Record<string, IntelligenceFactResponse> & { readonly depth: string; readonly resolution: string }; readonly air: Record<string, IntelligenceFactResponse>; readonly hazards: Record<string, IntelligenceFactResponse>; readonly context: Record<string, IntelligenceFactResponse>; readonly limitations: readonly string[]; }
export interface IntelligenceFactResponse { readonly value: number | string | null; readonly unit: string | null; readonly status: string; readonly provenance: { readonly provider: string; readonly sourceIdentifier: string; readonly retrievedAt: string | null; readonly spatialResolution: string | null; readonly authorityStatus: string; readonly limitations: readonly string[] }; readonly diagnostic: string | null; }
export async function readSiteIntelligence(configuration: { readonly apiBaseUrl: string; readonly projectId: string }, signal?: AbortSignal): Promise<SiteIntelligenceResponse> { return requestJson<SiteIntelligenceResponse>(configuration, '/projects/' + encodeURIComponent(configuration.projectId) + '/site-intelligence', { method: 'GET', signal }); }

export interface ArchitecturalAnalysisFactResponse { readonly value: string | number | null; readonly unit: string | null; readonly state: string; readonly provenance: { readonly inputEvidenceIds: readonly string[]; readonly derivationId: string | null; readonly generatedAt: string; readonly authorityStatus: string; readonly limitations: readonly string[] }; }
export interface ArchitecturalSiteAnalysisResponse { readonly analysisId: string; readonly generatedAt: string; readonly siteLocationId: string; readonly site: Record<string, ArchitecturalAnalysisFactResponse>; readonly terrain: Record<string, ArchitecturalAnalysisFactResponse>; readonly solar: Record<string, ArchitecturalAnalysisFactResponse>; readonly climate: Record<string, ArchitecturalAnalysisFactResponse>; readonly soil: Record<string, ArchitecturalAnalysisFactResponse>; readonly environment: Record<string, ArchitecturalAnalysisFactResponse>; readonly context: Record<string, ArchitecturalAnalysisFactResponse>; readonly hazards: Record<string, ArchitecturalAnalysisFactResponse>; readonly derivedInsights: readonly ArchitecturalAnalysisFactResponse[]; readonly limitations: readonly string[]; }
export async function readArchitecturalSiteAnalysis(configuration: { readonly apiBaseUrl: string; readonly projectId: string }, signal?: AbortSignal): Promise<ArchitecturalSiteAnalysisResponse | null> { return requestJson<ArchitecturalSiteAnalysisResponse | null>(configuration, '/projects/' + encodeURIComponent(configuration.projectId) + '/architectural-site-analysis', { method: 'GET', signal }); }
