'use client';

import { useMemo, useState } from 'react';
import { ApiContractError, configuredBackendRuntime, readEngineeringRequirementPackage, type GovernedSuperAdobeRequest, type EngineeringRequirementPackageResponse } from '../lib/api-client';
import { StateBadge } from './EngineeringWorkspaceFoundation';

const input: GovernedSuperAdobeRequest = { innerDiameterM: 5.2, wallThicknessM: 0.4, bagWidthM: 0.4, rowHeightM: 0.2, domeHeightM: 3.6, geometryType: 'circular', compactedDensityKgM3: 1800 };

export function EngineeringRequirementPanel() {
  const runtime = useMemo(() => configuredBackendRuntime(), []);
  const projectId = runtime?.projectId ?? '';
  const [result, setResult] = useState<EngineeringRequirementPackageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const execute = async () => {
    if (!runtime || !projectId) return;
    setBusy(true); setError(null);
    try { setResult(await readEngineeringRequirementPackage({ apiBaseUrl: runtime.apiBaseUrl, projectId }, { ...input })); }
    catch (failure) { setResult(null); setError(failure instanceof ApiContractError ? failure.message : 'Engineering package is unavailable.'); }
    finally { setBusy(false); }
  };
  return <section className="governed-execution" aria-labelledby="engineering-package-title">
    <header className="governed-execution__heading"><div><span className="eyebrow">Output / engineering package</span><h2 id="engineering-package-title">Material and resource requirement</h2><p>Derived from the authorized engineering execution. Unsupported facts remain UNKNOWN.</p></div><StateBadge state={runtime && projectId ? 'CURRENT' : 'UNKNOWN'} detail={runtime && projectId ? 'Application route available' : 'Backend project not configured'} /></header>
    <button className="primary-button" type="button" disabled={busy || !runtime || !projectId} onClick={() => void execute()}>{busy ? 'Deriving package…' : 'Derive engineering package'}</button>
    {error && <p className="governed-execution__error" role="alert">{error}</p>}
    {result && <PackageResult result={result} />}
  </section>;
}

function PackageResult({ result }: { readonly result: EngineeringRequirementPackageResponse }) {
  return <div className="governed-execution__result" data-testid="engineering-package-result">
    <div className="governed-execution__result-heading"><StateBadge state="CURRENT" detail="Derived package" /><span>{result.objectType} · {result.engineeringObjectId}</span></div>
    <SiteContextResult context={result.siteContext} />
    <h3>Materials</h3><ul className="snapshot-bindings">{result.materials.map((item) => <li key={item.item}><div><strong>{item.item}</strong><span>{item.quantity === null ? 'UNKNOWN quantity' : `${item.quantity} ${item.unit}`}</span><small>{item.status} · {item.confidence}</small></div><code>{String(item.basis.sourceCalculationId ?? 'NO_CALCULATION_BASIS')}</code></li>)}</ul>
    <h3>Labor</h3><ul className="snapshot-bindings">{result.labor.map((item) => <li key={item.activity}><div><strong>{item.activity}</strong><span>{item.estimatedManHours === null ? 'UNKNOWN man-hours' : `${item.estimatedManHours} h`}</span></div><small>{item.status}</small></li>)}</ul>
    <h3>Environment / prerequisites</h3><dl>{Object.entries(result.environment).map(([key, value]) => <div key={key}><dt>{humanize(key)}</dt><dd><strong>{value.value === null ? 'UNKNOWN' : `${String(value.value)}${value.unit ? ` ${value.unit}` : ''}`}</strong><span>{value.status}</span></dd></div>)}</dl><ul>{result.prerequisites.map((item) => <li key={item.name}><strong>{item.name}</strong>: {item.state} — {item.reason}</li>)}</ul>
    <h3>Unknown information</h3><ul>{result.unknownInformation.map((item) => <li key={item}>{item}</li>)}</ul>
  </div>;
}

function SiteContextResult({ context }: { readonly context: EngineeringRequirementPackageResponse['siteContext'] }) {
  const groups = [
    ['LOCATION', context.location],
    ['TERRAIN', context.terrain],
    ['VEGETATION', context.vegetation],
    ['ACCESS', context.access],
    ['SITE CONDITIONS', { siteConditions: context.siteConditions }],
  ] as const;
  const hasExternalObservation = Object.values(context.terrain).some((fact) => fact.status === 'UNVERIFIED');
  return <section className="site-context-result" aria-labelledby="site-context-result-title" data-testid="site-context-result">
    <div className="site-context-result__heading"><div><span className="eyebrow">Context / evidence-backed facts</span><h3 id="site-context-result-title">Site context</h3></div><StateBadge state={hasExternalObservation ? 'UNVERIFIED' : 'UNKNOWN'} detail={hasExternalObservation ? 'External observation; not engineering-certified' : 'No site evidence bound'} /></div>
    <div className="site-context-result__groups">{groups.map(([title, facts]) => <section key={title}><h4>{title}</h4><dl>{Object.entries(facts).map(([key, fact]) => <div key={key}><dt>{humanize(key)}</dt><dd><strong>{fact.value === null ? 'UNKNOWN' : `${String(fact.value)}${fact.unit ? ` ${fact.unit}` : ''}`}</strong><span>{fact.status}</span><small>{fact.provenance.source ? `SOURCE: ${fact.provenance.source}` : 'No verified site evidence'}{fact.provenance.retrievalContext ? ` · ${fact.provenance.retrievalContext}` : ''}</small></dd></div>)}</dl></section>)}</div>
  </section>;
}

function humanize(value: string): string {
  return value.replace(/([A-Z])/g, ' $1').replace(/^./, (character) => character.toUpperCase());
}
