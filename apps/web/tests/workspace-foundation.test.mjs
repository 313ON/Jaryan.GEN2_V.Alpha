import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const componentPath = new URL(
  '../src/components/EngineeringWorkspaceFoundation.tsx',
  import.meta.url,
);
const portalPath = new URL(
  '../src/components/EngineeringPortal.tsx',
  import.meta.url,
);
const layoutPath = new URL('../app/layout.tsx', import.meta.url);
const stylesheetPath = new URL('../app/globals.css', import.meta.url);

test('workspace foundation preserves explicit engineering state semantics', async () => {
  const component = await readFile(componentPath, 'utf8');

  for (const state of [
    'UNKNOWN',
    'UNRESOLVED',
    'CONFLICTING',
    'VERIFIED',
    'REVIEW_REQUIRED',
    'INVALID',
    'NON_AUTHORITATIVE',
    'HISTORICAL',
    'LOCAL_VERIFIED',
    'EXTERNAL_GATE',
  ]) {
    assert.match(component, new RegExp(`\\b${state}\\b`));
  }
  assert.match(component, /aria-label=\{`\$\{stateLabels\[state\]\}/);
  assert.match(component, /EvidenceChain/);
  assert.match(component, /WorkspaceNavigation/);
  assert.match(component, /BackendAccessStatus/);
  assert.match(component, /Validation/);
  assert.match(component, /Approval/);
});

test('workspace navigation exposes only implemented views', async () => {
  const component = await readFile(componentPath, 'utf8');
  const navigation = component.slice(
    component.indexOf('export const navigation'),
    component.indexOf('export function WorkspaceNavigation'),
  );

  assert.match(navigation, /items: \['Overview'\]/);
  assert.match(navigation, /items: \['Basis'\]/);
  assert.doesNotMatch(navigation, /Calculations|Evidence|Decisions|Revisions|Documents|Knowledge Graph|AI Analysis|Runtime|Audit|Releases|Users/);
});

test('portal projects existing application output without fabricating engineering records', async () => {
  const portal = await readFile(portalPath, 'utf8');

  assert.match(portal, /IntegrityOverview/);
  assert.match(portal, /EvidenceChain/);
  assert.match(portal, /identity: null/);
  assert.match(portal, /No canonical asset identity/);
  assert.match(portal, /No backend decision identity/);
  assert.match(portal, /NON_AUTHORITATIVE/);
  assert.doesNotMatch(portal, /ASSET-UNKNOWN|MODEL-LOCAL-SCREEN|CALC-LOCAL-SESSION|EVIDENCE-UNATTACHED|DECISION-UNKNOWN|DOC-PRINT-OPTIONAL|REVISION-UNKNOWN/);
});

test('document shell declares Persian RTL and technical isolation is styled', async () => {
  const [layout, stylesheet] = await Promise.all([
    readFile(layoutPath, 'utf8'),
    readFile(stylesheetPath, 'utf8'),
  ]);

  assert.match(layout, /lang="fa" dir="rtl"/);
  assert.match(stylesheet, /unicode-bidi: isolate/);
  assert.match(stylesheet, /--state-unknown/);
  assert.match(stylesheet, /@media \(max-width: 760px\)/);
});
