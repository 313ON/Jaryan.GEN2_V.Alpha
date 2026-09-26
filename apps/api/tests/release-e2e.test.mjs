import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { resolveReleaseE2eDatabaseUrl } from './release-e2e-target.mjs';

dotenv.config({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
});

const apiDirectory = fileURLToPath(new URL('../', import.meta.url));
const port = 3017;
const ids = {
  user: randomUUID(),
  session: randomUUID(),
  projectA: randomUUID(),
  projectB: randomUUID(),
};
const historicalIds = {
  user: randomUUID(),
  session: randomUUID(),
};

test('release path proves authenticated project isolation and exact evidence retrieval', async () => {
  const { value: connectionString } = resolveReleaseE2eDatabaseUrl();
  assert.match(
    connectionString ?? '',
    /^postgres(?:ql)?:\/\//,
    'PRISMA_DIRECT_TCP_URL must be an explicit PostgreSQL TCP URL',
  );

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  const api = spawn(
    process.execPath,
    ['dist/main.js'],
    {
      cwd: apiDirectory,
      env: {
        ...process.env,
        PRISMA_DIRECT_TCP_URL: connectionString,
        PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  try {
    await prisma.session.deleteMany({ where: { id: ids.session } });
    await prisma.projectMember.deleteMany({
      where: { projectId: { in: [ids.projectA, ids.projectB] } },
    });
    await prisma.user.deleteMany({ where: { id: ids.user } });

    await prisma.user.create({
      data: {
        id: ids.user,
        email: `release-e2e-${ids.user}@example.invalid`,
        passwordHash: 'release-e2e-fixture',
        name: 'Release E2E Fixture',
      },
    });
    await prisma.session.create({
      data: {
        id: ids.session,
        userId: ids.user,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    await prisma.project.createMany({
      data: [
        { id: ids.projectA, name: 'Release E2E Project A' },
        { id: ids.projectB, name: 'Release E2E Project B' },
      ],
    });
    await prisma.projectMember.create({
      data: { projectId: ids.projectA, userId: ids.user, role: 'OWNER' },
    });

    await waitForHealth(api);
    const cookie = `jaryan_session=${ids.session}`;

    const unauthenticated = await request(
      `/projects/${ids.projectA}/access`,
    );
    assert.equal(unauthenticated.status, 401);

    const authorized = await request(
      `/projects/${ids.projectA}/access`,
      { cookie },
    );
    assert.equal(authorized.status, 200);
    assert.deepEqual(authorized.body, {
      projectId: ids.projectA,
      userId: ids.user,
      membershipRole: 'OWNER',
    });

    const unauthorizedProject = await request(
      `/projects/${ids.projectB}/access`,
      { cookie },
    );
    assert.equal(unauthorizedProject.status, 403);

    const execution = await request(
      `/projects/${ids.projectA}/calculations/superadobe`,
      {
        method: 'POST',
        cookie,
        body: {
          innerDiameterM: 6,
          wallThicknessM: 0.4,
          bagWidthM: 0.4,
          rowHeightM: 0.2,
          domeHeightM: 3,
          geometryType: 'circular',
          compactedDensityKgM3: 1800,
        },
      },
    );
    assert.equal(execution.status, 201);
    assert.equal(execution.body.status, 'COMPLETED');
    assert.ok(execution.body.snapshotBindings.length > 0);

    const binding = execution.body.snapshotBindings[0];
    const persisted = await prisma.durableCalculationSnapshot.findUnique({
      where: { snapshotId: binding.snapshotId },
    });
    assert.equal(persisted?.projectId, ids.projectA);
    assert.equal(persisted?.snapshotId, binding.snapshotId);

    const historical = await request(
      `/projects/${ids.projectA}/calculations/${binding.calculationIdentity.id}/evidence/${binding.snapshotId}`,
      { cookie },
    );
    assert.equal(historical.status, 200);
    assert.equal(historical.body.status, 'RESOLVED');
    assert.equal(
      historical.body.snapshot.snapshotId,
      binding.snapshotId,
    );
    assert.ok(historical.body.reconstruction);

    const wrongProjectEvidence = await request(
      `/projects/${ids.projectB}/calculations/${binding.calculationIdentity.id}/evidence/${binding.snapshotId}`,
      { cookie },
    );
    assert.equal(wrongProjectEvidence.status, 403);

    const wrongCalculation = await request(
      `/projects/${ids.projectA}/calculations/not-the-bound-calculation/evidence/${binding.snapshotId}`,
      { cookie },
    );
    assert.equal(wrongCalculation.status, 404);

    const wrongSnapshot = await request(
      `/projects/${ids.projectA}/calculations/${binding.calculationIdentity.id}/evidence/00000000-0000-4000-8000-000000000099`,
      { cookie },
    );
    assert.equal(wrongSnapshot.status, 404);
  } finally {
    api.kill();
    await prisma.session.deleteMany({ where: { id: ids.session } });
    await prisma.projectMember.deleteMany({
      where: { projectId: { in: [ids.projectA, ids.projectB] } },
    });
    await prisma.user.deleteMany({ where: { id: ids.user } });
    await prisma.$disconnect();
  }
});

test('developer fixture resolves existing H1 history without changing historical rows', async () => {
  const { value: connectionString } = resolveReleaseE2eDatabaseUrl();
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  const port = 3018;
  const api = spawn(process.execPath, ['dist/main.js'], {
    cwd: apiDirectory,
    env: { ...process.env, PRISMA_DIRECT_TCP_URL: connectionString, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    const historicalRow = await prisma.durableCalculationSnapshot.findFirst({
      orderBy: { snapshotId: 'asc' },
      select: { projectId: true, snapshotId: true, payload: true },
    });
    assert.ok(historicalRow, 'The existing historical snapshot population is required.');
    const payload = JSON.parse(String(historicalRow.payload));
    await prisma.user.create({
      data: {
        id: historicalIds.user,
        email: `historical-fixture-${historicalIds.user}@example.invalid`,
        passwordHash: 'fixture-only',
        name: 'Historical Developer Fixture',
      },
    });
    await prisma.session.create({
      data: {
        id: historicalIds.session,
        userId: historicalIds.user,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    await prisma.projectMember.create({
      data: { projectId: historicalRow.projectId, userId: historicalIds.user, role: 'OWNER' },
    });

    await waitForHealthAt(api, port);
    const cookie = `jaryan_session=${historicalIds.session}`;
    const projects = await requestAt('/projects', port, { cookie });
    assert.equal(projects.status, 200);
    assert.ok(projects.body.some((project) => project.projectId === historicalRow.projectId));

    const snapshots = await requestAt(
      `/projects/${historicalRow.projectId}/calculations/snapshots`,
      port,
      { cookie },
    );
    assert.equal(snapshots.status, 200);
    const listed = snapshots.body.find((snapshot) => snapshot.snapshotId === historicalRow.snapshotId);
    assert.equal(listed.fingerprintVerification.status, 'VERIFIED_HISTORICAL');
    assert.equal(listed.fingerprintVerification.generation, 'H1');

    const evidence = await requestAt(
      `/projects/${historicalRow.projectId}/calculations/${payload.calculationIdentity.id}/evidence/${historicalRow.snapshotId}`,
      port,
      { cookie },
    );
    assert.equal(evidence.status, 200);
    assert.equal(evidence.body.status, 'RESOLVED');
    assert.equal(evidence.body.snapshot.snapshotId, historicalRow.snapshotId);
    assert.equal(evidence.body.fingerprintVerification.status, 'VERIFIED_HISTORICAL');
    assert.equal(evidence.body.fingerprintVerification.generation, 'H1');
    assert.equal(evidence.body.snapshot.calculationIdentity.id, payload.calculationIdentity.id);
  } finally {
    api.kill();
    await prisma.projectMember.deleteMany({ where: { userId: historicalIds.user } });
    await prisma.session.deleteMany({ where: { id: historicalIds.session } });
    await prisma.user.deleteMany({ where: { id: historicalIds.user } });
    await prisma.$disconnect();
  }
});

async function waitForHealth(api) {
  const started = Date.now();
  while (Date.now() - started < 15000) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      if (response.ok) return;
    } catch {
      // The API is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  api.kill();
  throw new Error('API did not become healthy within 15 seconds.');
}

async function waitForHealthAt(api, port) {
  const started = Date.now();
  while (Date.now() - started < 15000) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      if (response.ok) return;
    } catch {
      // The API is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  api.kill();
  throw new Error(`API did not become healthy on port ${port} within 15 seconds.`);
}

async function request(path, options = {}) {
  return requestAt(path, port, options);
}

async function requestAt(path, port, options = {}) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.cookie ? { cookie: options.cookie } : {}),
      ...(options.body ? { 'content-type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text.length === 0 ? null : JSON.parse(text),
  };
}
