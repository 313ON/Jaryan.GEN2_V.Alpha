'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ApiContractError,
  authenticateDeveloperSession,
  configuredBackendRuntime,
  executeGovernedSuperAdobe,
  listSnapshotSummaries,
  listProjects,
  readHistoricalEvidence,
  type GovernedSuperAdobeRequest,
  type GovernedSuperAdobeResponse,
  type HistoricalEvidenceResponse,
  type SnapshotSummaryResponse,
  type ProjectSummaryResponse,
} from '../lib/api-client';
import { StateBadge } from './EngineeringWorkspaceFoundation';

const initialInput: GovernedSuperAdobeRequest = {
  innerDiameterM: 5.2,
  wallThicknessM: 0.4,
  bagWidthM: 0.4,
  rowHeightM: 0.2,
  domeHeightM: 3.6,
  geometryType: 'circular',
  compactedDensityKgM3: 1800,
};

export function GovernedExecutionPanel() {
  const runtime = useMemo(() => configuredBackendRuntime(), []);
  const [projects, setProjects] = useState<readonly ProjectSummaryResponse[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState(() => process.env.NEXT_PUBLIC_JARYAN_PROJECT_ID?.trim() ?? '');
  const configuration = runtime && selectedProjectId
    ? { apiBaseUrl: runtime.apiBaseUrl, projectId: selectedProjectId }
    : null;
  const [input, setInput] = useState(initialInput);
  const [result, setResult] = useState<GovernedSuperAdobeResponse | null>(null);
  const [historical, setHistorical] = useState<HistoricalEvidenceResponse | null>(null);
  const [snapshots, setSnapshots] = useState<readonly SnapshotSummaryResponse[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (runtime === null) return;
    let cancelled = false;
    void (async () => {
      try {
        if (runtime.sessionId) await authenticateDeveloperSession(runtime.apiBaseUrl, runtime.sessionId);
        const available = await listProjects(runtime.apiBaseUrl);
        if (cancelled) return;
        setProjects(available);
        setSelectedProjectId((current) => available.some((project) => project.projectId === current)
          ? current
          : available[0]?.projectId ?? '');
      } catch (failure) {
        if (!cancelled) setError(failure instanceof ApiContractError ? failure.message : 'Developer authentication or project resolution failed.');
      }
    })();
    return () => { cancelled = true; };
  }, [runtime]);

  const updateNumber = (field: keyof GovernedSuperAdobeRequest, value: string) => {
    const numeric = Number(value);
    setInput((current) => ({ ...current, [field]: Number.isFinite(numeric) ? numeric : 0 }));
  };

  const execute = async () => {
    if (configuration === null) return;
    setBusy(true);
    setError(null);
    setHistorical(null);
    try {
      setResult(await executeGovernedSuperAdobe(configuration, input));
    } catch (failure) {
      setResult(null);
      setError(failure instanceof ApiContractError
        ? [failure.message, ...failure.errors].filter((value, index, values) => values.indexOf(value) === index).join(' ')
        : 'The governed execution could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const reconstruct = async (calculationId: string, snapshotId: string) => {
    if (configuration === null) return;
    setBusy(true);
    setError(null);
    try {
      setHistorical(await readHistoricalEvidence(configuration, calculationId, snapshotId));
    } catch (failure) {
      setHistorical(null);
      setError(failure instanceof ApiContractError ? failure.message : 'Historical reconstruction could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const loadSnapshots = async () => {
    if (configuration === null) return;
    setBusy(true);
    setError(null);
    try {
      setSnapshots(await listSnapshotSummaries(configuration));
    } catch (failure) {
      setError(failure instanceof ApiContractError ? failure.message : 'Snapshot history could not be loaded.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="governed-execution" aria-labelledby="governed-execution-title">
      <header className="governed-execution__heading">
        <div>
          <span className="eyebrow">Application / governed execution</span>
          <h2 id="governed-execution-title">Run and reconstruct a backend calculation</h2>
          <p>These fields match the existing GovernedSuperAdobeInput contract. No local calculation is substituted for the backend execution.</p>
        </div>
        <StateBadge state={configuration === null ? 'UNKNOWN' : 'CURRENT'} detail={configuration === null ? 'Backend configuration unavailable' : 'Backend execution available'} />
      </header>

      {configuration === null ? (
        <p className="governed-execution__notice">Configure the API base URL and an existing session fixture, or select a project after authentication.</p>
      ) : (
        <>
          <label className="project-selector">Real project<select value={selectedProjectId} onChange={(event) => setSelectedProjectId(event.currentTarget.value)}>{projects.map((project) => <option key={project.projectId} value={project.projectId}>{project.name} · {project.projectId}</option>)}</select></label>
          <div className="governed-execution__form">
            <label>Inner diameter (m)<input type="number" step="0.1" value={input.innerDiameterM} onChange={(event) => updateNumber('innerDiameterM', event.currentTarget.value)} /></label>
            <label>Wall thickness (m)<input type="number" step="0.01" value={input.wallThicknessM} onChange={(event) => updateNumber('wallThicknessM', event.currentTarget.value)} /></label>
            <label>Bag width (m)<input type="number" step="0.01" value={input.bagWidthM} onChange={(event) => updateNumber('bagWidthM', event.currentTarget.value)} /></label>
            <label>Row height (m)<input type="number" step="0.01" value={input.rowHeightM} onChange={(event) => updateNumber('rowHeightM', event.currentTarget.value)} /></label>
            <label>Dome height (m)<input type="number" step="0.1" value={input.domeHeightM} onChange={(event) => updateNumber('domeHeightM', event.currentTarget.value)} /></label>
            <label>Compacted density (kg/m³)<input type="number" step="10" value={input.compactedDensityKgM3} onChange={(event) => updateNumber('compactedDensityKgM3', event.currentTarget.value)} /></label>
            <label>Geometry profile<select value={input.geometryType} onChange={(event) => setInput((current) => ({ ...current, geometryType: event.currentTarget.value as GovernedSuperAdobeRequest['geometryType'] }))}><option value="circular">Circular</option><option value="pointed">Pointed</option><option value="parabolic">Parabolic</option></select></label>
          </div>
          <button className="primary-button" type="button" disabled={busy} onClick={() => void execute()}>{busy ? 'Working…' : 'Execute governed calculation'}</button>
          <button className="secondary-button" type="button" disabled={busy} onClick={() => void loadSnapshots()}>Load immutable snapshot history</button>
        </>
      )}

      {error && <p className="governed-execution__error" role="alert">{error}</p>}
      {result && <ExecutionResult result={result} busy={busy} onReconstruct={reconstruct} />}
      {historical && <HistoricalResult result={historical} />}
      {snapshots.length > 0 && <SnapshotHistory snapshots={snapshots} busy={busy} onReconstruct={reconstruct} />}
    </section>
  );
}

function SnapshotHistory({
  snapshots,
  busy,
  onReconstruct,
}: {
  readonly snapshots: readonly SnapshotSummaryResponse[];
  readonly busy: boolean;
  readonly onReconstruct: (calculationId: string, snapshotId: string) => Promise<void>;
}) {
  return (
    <div className="governed-execution__result governed-execution__result--historical">
      <div className="governed-execution__result-heading"><StateBadge state="HISTORICAL" detail="Immutable project snapshot history" /><span>Historical records are listed from the authorized project boundary.</span></div>
      <ul className="snapshot-bindings">
        {snapshots.map((snapshot) => (
          <li key={snapshot.snapshotId}>
            <div><strong>{snapshot.calculationIdentity.name}</strong><code>{snapshot.calculationIdentity.id}</code><span>{snapshot.snapshotId} · {snapshot.outcome} · {snapshot.fingerprint}</span><small>{snapshot.fingerprintVerification.status} · {snapshot.fingerprintVerification.generation ?? 'NO_GENERATION'}</small></div>
            <button className="secondary-button" type="button" disabled={busy} onClick={() => void onReconstruct(snapshot.calculationIdentity.id, snapshot.snapshotId)}>Reconstruct exact snapshot</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExecutionResult({
  result,
  busy,
  onReconstruct,
}: {
  readonly result: GovernedSuperAdobeResponse;
  readonly busy: boolean;
  readonly onReconstruct: (calculationId: string, snapshotId: string) => Promise<void>;
}) {
  if (result.status === 'INVALID_INPUT') {
    return <div className="governed-execution__result"><StateBadge state="INVALID" /><ul>{result.errors.map((message) => <li key={message}>{message}</li>)}</ul></div>;
  }
  if (result.status === 'PARTIAL') {
    return <div className="governed-execution__result"><StateBadge state="UNRESOLVED" detail="Partial execution" /><p>{result.diagnostic}</p><code>{result.executionId}</code></div>;
  }
  return (
    <div className="governed-execution__result">
      <div className="governed-execution__result-heading"><StateBadge state="CURRENT" detail="Backend execution completed" /><span>Validation and authority remain separate backend concerns.</span></div>
      <ul className="snapshot-bindings">
        {result.snapshotBindings.map((binding) => (
          <li key={binding.snapshotId}>
            <div><strong>{binding.calculationIdentity.name}</strong><code>{binding.calculationIdentity.id}</code><span>Snapshot {binding.snapshotId} · {binding.outcome}</span></div>
            <button className="secondary-button" type="button" disabled={busy} onClick={() => void onReconstruct(binding.calculationIdentity.id, binding.snapshotId)}>Reconstruct exact snapshot</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HistoricalResult({ result }: { readonly result: HistoricalEvidenceResponse }) {
  const state = result.status === 'RESOLVED' ? 'HISTORICAL' : result.status === 'AMBIGUOUS' ? 'CONFLICTING' : result.status === 'INVALID' ? 'INVALID' : result.status === 'UNKNOWN' ? 'UNRESOLVED' : 'UNKNOWN';
  return (
    <div className="governed-execution__result governed-execution__result--historical">
      <div className="governed-execution__result-heading"><StateBadge state={state} detail={result.status} /><span>Historical view uses the supplied snapshot selector.</span></div>
      {result.snapshot ? (
        <dl className="snapshot-details">
          <div><dt>Snapshot</dt><dd><code>{result.snapshot.snapshotId}</code></dd></div>
          <div><dt>Calculation</dt><dd><code>{result.snapshot.calculationIdentity.id}</code></dd></div>
          <div><dt>Fingerprint</dt><dd><code>{result.snapshot.fingerprint}</code></dd></div>
          <div><dt>Verification</dt><dd>{result.fingerprintVerification?.status ?? 'UNKNOWN'} · {result.fingerprintVerification?.generation ?? 'NO_GENERATION'}</dd></div>
          <div><dt>Recorded execution</dt><dd><code>{result.snapshot.executionReference}</code></dd></div>
          <div><dt>Provenance</dt><dd><code>{JSON.stringify(result.snapshot.provenanceBindings)}</code></dd></div>
          <div><dt>Evidence bindings</dt><dd><code>{JSON.stringify(result.snapshot.knowledgeBindings)}</code></dd></div>
        </dl>
      ) : <p>{result.diagnostic ?? `Historical reconstruction status: ${result.status}.`}</p>}
    </div>
  );
}
