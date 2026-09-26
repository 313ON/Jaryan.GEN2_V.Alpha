import { useEffect, useState, type ReactNode } from 'react';
import {
  ApiContractError,
  configuredBackendProject,
  readProjectAccess,
  type ProjectAccessResponse,
} from '../lib/api-client';

export type EngineeringState =
  | 'UNKNOWN'
  | 'UNRESOLVED'
  | 'CONFLICTING'
  | 'VERIFIED'
  | 'UNVERIFIED'
  | 'REVIEW_REQUIRED'
  | 'INVALID'
  | 'NON_AUTHORITATIVE'
  | 'APPROVED'
  | 'REJECTED'
  | 'SUPERSEDED'
  | 'CURRENT'
  | 'HISTORICAL'
  | 'LOCAL_VERIFIED'
  | 'EXTERNAL_GATE';

const stateLabels: Record<EngineeringState, string> = {
  UNKNOWN: 'UNKNOWN',
  UNRESOLVED: 'UNRESOLVED',
  CONFLICTING: 'CONFLICTING',
  VERIFIED: 'VERIFIED',
  UNVERIFIED: 'UNVERIFIED',
  REVIEW_REQUIRED: 'REVIEW REQUIRED',
  INVALID: 'INVALID',
  NON_AUTHORITATIVE: 'NON-AUTHORITATIVE',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  SUPERSEDED: 'SUPERSEDED',
  CURRENT: 'CURRENT',
  HISTORICAL: 'HISTORICAL',
  LOCAL_VERIFIED: 'LOCAL VERIFIED',
  EXTERNAL_GATE: 'EXTERNAL GATE',
};

const stateSymbols: Record<EngineeringState, string> = {
  UNKNOWN: '?',
  UNRESOLVED: '…',
  CONFLICTING: '↔',
  VERIFIED: '✓',
  UNVERIFIED: '○',
  REVIEW_REQUIRED: '!',
  INVALID: '×',
  NON_AUTHORITATIVE: '≈',
  APPROVED: '✓',
  REJECTED: '×',
  SUPERSEDED: '↗',
  CURRENT: '●',
  HISTORICAL: '◌',
  LOCAL_VERIFIED: '✓',
  EXTERNAL_GATE: '◇',
};

export function StateBadge({
  state,
  detail,
}: {
  state: EngineeringState;
  detail?: string;
}) {
  return (
    <span
      className={`engineering-state engineering-state--${state.toLowerCase()}`}
      title={detail}
      aria-label={`${stateLabels[state]}${detail ? `: ${detail}` : ''}`}
    >
      <span aria-hidden="true">{stateSymbols[state]}</span>
      {stateLabels[state]}
    </span>
  );
}

export interface EvidenceChainNode {
  readonly label: string;
  readonly identity: string | null;
  readonly state: EngineeringState;
  readonly detail: string;
}

export function EvidenceChain({
  nodes,
  title = 'Evidence chain',
}: {
  nodes: readonly EvidenceChainNode[];
  title?: string;
}) {
  return (
    <section className="evidence-chain" aria-labelledby="evidence-chain-title">
      <div className="evidence-chain__heading">
        <div>
          <span className="eyebrow">Traceability</span>
          <h2 id="evidence-chain-title">{title}</h2>
        </div>
        <span className="evidence-chain__rule">identity → evidence → decision</span>
      </div>
      <ol className="evidence-chain__nodes">
        {nodes.map((node, index) => (
          <li className="evidence-chain__node" key={`${node.label}-${node.identity}`}>
            <div className="evidence-chain__node-top">
              <span className="evidence-chain__index">0{index + 1}</span>
              <StateBadge state={node.state} />
            </div>
            <strong>{node.label}</strong>
            <code>{node.identity ?? 'No canonical identity available'}</code>
            <span>{node.detail}</span>
            {index < nodes.length - 1 && (
              <span className="evidence-chain__connector" aria-hidden="true">
                ↓
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

interface NavigationSection {
  readonly title: string;
  readonly items: readonly string[];
}

export const navigation: readonly NavigationSection[] = [
  { title: 'Project', items: ['Overview'] },
  { title: 'Engineering', items: ['Basis'] },
];

export function WorkspaceNavigation({
  active = 'Overview',
  onNavigate,
}: {
  active?: string;
  onNavigate?: (item: string) => void;
}) {
  return (
    <nav className="workspace-navigation" aria-label="Engineering workspace navigation">
      <div className="workspace-navigation__intro">
        <span className="eyebrow">Workspace map</span>
        <strong>Engineering intelligence</strong>
        <span>Projection only · application contracts remain authoritative</span>
      </div>
      {navigation.map((section) => (
        <div className="workspace-navigation__section" key={section.title}>
          <span className="workspace-navigation__section-title">{section.title}</span>
          {section.items.map((item) => (
            <button
              type="button"
              className={item === active ? 'workspace-navigation__item workspace-navigation__item--active' : 'workspace-navigation__item'}
              aria-current={item === active ? 'page' : undefined}
              onClick={() => onNavigate?.(item)}
              key={item}
            >
              <span aria-hidden="true">{item === active ? '●' : '·'}</span>
              {item}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function IntegrityOverview() {
  const items: readonly [string, EngineeringState, string][] = [
    ['Identity', 'UNKNOWN', 'No persisted asset identity is connected to this local study.'],
    ['Provenance', 'LOCAL_VERIFIED', 'Inputs and model outputs are traceable within this session.'],
    ['Evidence', 'UNRESOLVED', 'Required field measurements are declared, but no evidence record is connected.'],
    ['Revision', 'UNKNOWN', 'No immutable snapshot or revision lineage is available for this local session.'],
    ['Validation', 'UNKNOWN', 'No backend validation result has been returned for this local screening session.'],
    ['Authority', 'NON_AUTHORITATIVE', 'Concept screening is not approved engineering design.'],
    ['Approval', 'UNKNOWN', 'No approval or authority decision has been returned. Validation does not imply approval.'],
  ];

  return (
    <section className="integrity-overview" aria-labelledby="integrity-overview-title">
      <div className="integrity-overview__heading">
        <span className="eyebrow">Command / Overview</span>
        <h2 id="integrity-overview-title">Engineering integrity</h2>
        <p>Every status below is a statement about available application evidence, not a fabricated KPI.</p>
      </div>
      <div className="integrity-overview__grid">
        {items.map(([label, state, detail]) => (
          <article className="integrity-card" key={label}>
            <div className="integrity-card__top">
              <span>{label}</span>
              <StateBadge state={state} />
            </div>
            <p>{detail}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

type BackendAccessState =
  | { readonly status: 'UNAVAILABLE'; readonly detail: string }
  | { readonly status: 'LOADING'; readonly detail: string }
  | { readonly status: 'CONNECTED'; readonly access: ProjectAccessResponse }
  | { readonly status: 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'VALIDATION_ERROR' | 'SERVER_ERROR' | 'NETWORK_ERROR'; readonly detail: string };

export function BackendAccessStatus() {
  const [state, setState] = useState<BackendAccessState>(() => {
    const configuration = configuredBackendProject();
    return configuration
      ? { status: 'LOADING', detail: 'Checking the authenticated project boundary…' }
      : { status: 'UNAVAILABLE', detail: 'No API base URL and project identity are configured for this browser session.' };
  });

  useEffect(() => {
    const configuration = configuredBackendProject();
    if (configuration === null) return;
    const controller = new AbortController();
    void readProjectAccess(configuration, controller.signal)
      .then((access) => setState({ status: 'CONNECTED', access }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        if (error instanceof ApiContractError) {
          setState({ status: error.kind, detail: error.message });
          return;
        }
        setState({ status: 'SERVER_ERROR', detail: 'The API returned an unexpected access failure.' });
      });
    return () => controller.abort();
  }, []);

  const title = state.status === 'CONNECTED' ? 'Backend project boundary' : 'Backend project boundary';
  return (
    <section className="backend-access" aria-labelledby="backend-access-title">
      <div className="backend-access__heading">
        <div>
          <span className="eyebrow">Application / authorization</span>
          <h2 id="backend-access-title">{title}</h2>
        </div>
        <StateBadge
          state={state.status === 'CONNECTED' ? 'VERIFIED' : state.status === 'LOADING' ? 'UNRESOLVED' : state.status === 'UNAVAILABLE' ? 'UNKNOWN' : state.status === 'FORBIDDEN' ? 'INVALID' : 'UNRESOLVED'}
          detail={state.status}
        />
      </div>
      {state.status === 'CONNECTED' ? (
        <dl className="backend-access__details">
          <div><dt>Project</dt><dd><code>{state.access.projectId}</code></dd></div>
          <div><dt>Principal</dt><dd><code>{state.access.userId}</code></dd></div>
          <div><dt>Membership</dt><dd>{state.access.membershipRole}</dd></div>
        </dl>
      ) : (
        <p>{state.detail}</p>
      )}
      <small>Access is checked by the backend. Browser visibility is not a security boundary.</small>
    </section>
  );
}

export function WorkspaceSection({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`workspace-foundation-section ${className}`}>{children}</section>;
}
