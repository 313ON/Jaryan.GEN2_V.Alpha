import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveReleaseE2eDatabaseUrl } from './release-e2e-target.mjs';

test('release E2E requires a distinct disposable database target', () => {
  assert.throws(
    () => resolveReleaseE2eDatabaseUrl({
      DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/jaryan_gen2',
      PRISMA_DIRECT_TCP_URL: 'postgresql://user:pass@127.0.0.1:5432/jaryan_gen2',
    }),
    /RELEASE_E2E_DATABASE_URL is required/,
  );

  assert.throws(
    () => resolveReleaseE2eDatabaseUrl({
      DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/jaryan_gen2',
      PRISMA_DIRECT_TCP_URL: 'postgresql://user:pass@127.0.0.1:5432/jaryan_gen2',
      RELEASE_E2E_DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/jaryan_gen2',
    }),
    /must differ/,
  );

  const target = resolveReleaseE2eDatabaseUrl({
    DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/jaryan_gen2',
    PRISMA_DIRECT_TCP_URL: 'postgresql://user:pass@127.0.0.1:5432/jaryan_gen2',
    RELEASE_E2E_DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/jaryan_gen2_release_e2e',
  });
  assert.equal(target.parsed.database, 'jaryan_gen2_release_e2e');
});
