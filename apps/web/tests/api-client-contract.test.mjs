import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const clientPath = new URL('../src/lib/api-client.ts', import.meta.url);
const foundationPath = new URL('../src/components/EngineeringWorkspaceFoundation.tsx', import.meta.url);

test('web API client preserves backend access and failure semantics', async () => {
  const client = await readFile(clientPath, 'utf8');
  assert.match(client, /credentials: 'include'/);
  assert.match(client, /UNAUTHENTICATED/);
  assert.match(client, /FORBIDDEN/);
  assert.match(client, /NOT_FOUND/);
  assert.match(client, /NETWORK_ERROR/);
  assert.match(client, /membershipRole/);
  assert.match(client, /executeGovernedSuperAdobe/);
  assert.match(client, /readHistoricalEvidence/);
  assert.match(client, /listSnapshotSummaries/);
  assert.match(client, /SnapshotSummaryResponse/);
  assert.match(client, /snapshotBindings/);
  assert.match(client, /fingerprint/);
  assert.match(client, /VALIDATION_ERROR/);
  assert.match(client, /errors: readonly string\[\]/);
  assert.doesNotMatch(client, /Math\.random|crypto\.randomUUID|Date\.now\(\)/);
});

test('backend access presentation is explicit when configuration or authorization is absent', async () => {
  const foundation = await readFile(foundationPath, 'utf8');
  assert.match(foundation, /No API base URL and project identity are configured/);
  assert.match(foundation, /Browser visibility is not a security boundary/);
  assert.match(foundation, /UNAUTHENTICATED.*FORBIDDEN.*NOT_FOUND/s);
});
