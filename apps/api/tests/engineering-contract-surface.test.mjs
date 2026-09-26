import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const contractPath = new URL('../src/contracts/engineering.contracts.ts', import.meta.url);
const controllerPath = new URL('../src/calculation.controller.ts', import.meta.url);

test('API transport contracts map existing governed execution and snapshot semantics', async () => {
  const contract = await readFile(contractPath, 'utf8');
  assert.match(contract, /GovernedSuperAdobeRequestDto/);
  assert.match(contract, /GovernedSnapshotBindingDto/);
  assert.match(contract, /DurableCalculationSnapshotDto/);
  assert.match(contract, /toGovernedSuperAdobeInput/);
  assert.match(contract, /toGovernedSuperAdobeResponse/);
  assert.match(contract, /toHistoricalEvidenceResponse/);
  assert.match(contract, /DurableCalculationSnapshotSummaryDto/);
  assert.match(contract, /toDurableCalculationSnapshotSummary/);
  assert.match(contract, /snapshotId/);
  assert.match(contract, /fingerprint/);
  assert.match(contract, /calculationIdentity/);
  assert.doesNotMatch(contract, /Math\.random|randomUUID/);
});

test('calculation controller remains an adapter over application services', async () => {
  const controller = await readFile(controllerPath, 'utf8');
  assert.match(controller, /toGovernedSuperAdobeInput\(body\)/);
  assert.match(controller, /toGovernedSuperAdobeResponse\(result\)/);
  assert.match(controller, /toHistoricalEvidenceResponse\(result\)/);
  assert.match(controller, /listSnapshots/);
  assert.match(controller, /calculations\/snapshots/);
  assert.match(controller, /this\.security\.authorize/);
  assert.doesNotMatch(controller, /createEngineering|contentFingerprint|latest|Math\.random/);
});
