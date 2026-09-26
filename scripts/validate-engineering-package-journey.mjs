import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const root = fileURLToPath(new URL('..', import.meta.url));
const apiDirectory = `${root}apps\\api`;
const webDirectory = `${root}apps\\web`;
const nextBinary = `${root}apps\\web\\node_modules\\next\\dist\\bin\\next`;
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const apiPort = 3027;
const webPort = 31314;
const cdpPort = 9228;
const fixture = { userId: randomUUID(), sessionId: randomUUID() };
const geographicCoordinates = { latitudeDeg: 35.6892, longitudeDeg: 51.3890 };
const children = [];
const consoleErrors = [];
const exceptions = [];
const env = parseEnv(await readFile(`${root}.env`, 'utf8'));
const databaseUrl = process.env.RELEASE_E2E_DATABASE_URL?.trim() || env.PRISMA_DIRECT_TCP_URL;
assert.ok(databaseUrl, 'PRISMA_DIRECT_TCP_URL or RELEASE_E2E_DATABASE_URL is required.');
assert.ok(existsSync(chromePath), `Chrome was not found at ${chromePath}.`);

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
let page;
let projectId;
let fixtureCreated = false;

try {
  projectId = randomUUID();
  await prisma.project.create({ data: { id: projectId, name: 'Engineering Package Developer Fixture' } });

  await prisma.user.create({
    data: {
      id: fixture.userId,
      email: `engineering-package-fixture-${fixture.userId}@example.invalid`,
      passwordHash: 'fixture-only',
      name: 'Engineering Package Developer Fixture',
    },
  });
  fixtureCreated = true;
  await prisma.session.create({
    data: { id: fixture.sessionId, userId: fixture.userId, expiresAt: new Date(Date.now() + 30 * 60 * 1000) },
  });
  await prisma.projectMember.create({ data: { projectId, userId: fixture.userId, role: 'OWNER' } });
  await prisma.siteLocation.create({ data: { projectId, locationIdentity: 'fixture-site-tehran-001', latitudeDeg: geographicCoordinates.latitudeDeg, longitudeDeg: geographicCoordinates.longitudeDeg, state: 'KNOWN', source: 'Developer fixture deterministic site identity', provenance: { source: 'Developer fixture', authorityStatus: 'NON_AUTHORITATIVE', retrievalContext: 'Temporary authenticated E2E fixture' } } });

  const api = spawn(process.execPath, ['dist/main.js'], {
    cwd: apiDirectory,
    env: { ...process.env, PRISMA_DIRECT_TCP_URL: databaseUrl, PORT: String(apiPort) },
    stdio: 'ignore',
    windowsHide: true,
  });
  children.push(api);
  const webEnvironment = {
    ...process.env,
    NEXT_PUBLIC_JARYAN_API_BASE_URL: `http://127.0.0.1:${apiPort}`,
    NEXT_PUBLIC_JARYAN_SESSION_ID: fixture.sessionId,
    NEXT_PUBLIC_JARYAN_PROJECT_ID: projectId,
  };
  await run(process.execPath, [nextBinary, 'build'], webDirectory, webEnvironment);
  const web = spawn(process.execPath, [nextBinary, 'start', '-p', String(webPort)], {
    cwd: webDirectory,
    env: webEnvironment,
    stdio: 'ignore',
    windowsHide: true,
  });
  children.push(web);
  await waitForHttp(`http://127.0.0.1:${apiPort}/health`);
  await waitForHttp(`http://127.0.0.1:${webPort}/`);

  const auth = await fetch(`http://127.0.0.1:${apiPort}/auth/developer-session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: fixture.sessionId }),
  });
  assert.equal(auth.status, 201, 'Developer session authentication must succeed.');
  const cookie = auth.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie, 'Authentication must return a session cookie.');

  const projects = await fetch(`http://127.0.0.1:${apiPort}/projects`, { headers: { cookie } });
  assert.equal(projects.status, 200, 'Authenticated project listing must succeed.');
  const projectList = await projects.json();
  assert.ok(projectList.some((project) => project.projectId === projectId), 'Fixture project must be visible to the authenticated user.');

  const packageResponse = await fetch(`http://127.0.0.1:${apiPort}/projects/${projectId}/engineering-package`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({
      engineeringObjectId: `engineering-object:${projectId}:superadobe`,
      innerDiameterM: 5.2,
      wallThicknessM: 0.4,
      bagWidthM: 0.4,
      rowHeightM: 0.2,
      domeHeightM: 3.6,
      geometryType: 'circular',
      compactedDensityKgM3: 1800,
    }),
  });
  assert.equal(packageResponse.status, 201, 'Authenticated engineering package request must succeed.');
  const engineeringPackage = await packageResponse.json();
  assert.equal(engineeringPackage.projectId, projectId);
  assert.equal(engineeringPackage.context.project.status, 'AVAILABLE');
  assert.equal(engineeringPackage.siteContext.location.latitudeDeg.value, geographicCoordinates.latitudeDeg);
  assert.equal(engineeringPackage.siteContext.location.latitudeDeg.status, 'UNVERIFIED');
  assert.equal(engineeringPackage.siteContext.terrain.elevationM.status, 'UNVERIFIED');
  assert.equal(engineeringPackage.siteContext.terrain.slopePercent.status, 'UNVERIFIED');
  assert.ok(engineeringPackage.siteContext.terrain.elevationM.provenance.source.includes('Open-Meteo'));
  assert.equal(engineeringPackage.siteContext.vegetation.presence.status, 'UNKNOWN');
  assert.equal(engineeringPackage.siteContext.access.transportConstraint.status, 'UNKNOWN');
  const soil = engineeringPackage.materials.find((item) => item.item === 'Soil / fill');
  assert.ok(soil && soil.quantity > 0 && soil.unit === 'm³');
  assert.equal(soil.basis.sourceCalculationId, 'SA-GEOM-001');
  assert.ok(engineeringPackage.materials.some((item) => item.item === 'Bags / gabions' && item.status === 'UNKNOWN'));
  assert.ok(engineeringPackage.labor.some((item) => item.estimatedManHours === null && item.status === 'UNKNOWN'));
  assert.ok(Number.isFinite(engineeringPackage.environment.temperature.value));
  assert.ok(Number.isFinite(engineeringPackage.environment.precipitation.value));
  assert.ok(Number.isFinite(engineeringPackage.environment.rainfall.value));
  assert.equal(engineeringPackage.environment.temperature.status, 'PRELIMINARY');
  assert.equal(engineeringPackage.siteContext.environment.temperature.status, 'UNVERIFIED');
  assert.equal(engineeringPackage.siteContext.environment.temperature.provenance.authorityStatus, 'NON_AUTHORITATIVE');
  assert.ok(engineeringPackage.prerequisites.some((item) => item.name === 'Survey' && item.state === 'REQUIRED'));
  assert.ok(engineeringPackage.unknownInformation.length > 0);

  const chrome = spawn(chromePath, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-allow-origins=*',
    `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${root}.tmp\\jaryan-engineering-package-${fixture.userId}`, 'about:blank',
  ], { stdio: 'ignore', windowsHide: true });
  children.push(chrome);
  await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`);
  const target = await fetch(`http://127.0.0.1:${cdpPort}/json/new?http://127.0.0.1:${webPort}/`, { method: 'PUT' }).then((response) => response.json());
  page = await connectCdp(target.webSocketDebuggerUrl);
  page.onEvent((method, params) => {
    if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(params.type)) consoleErrors.push(params.type);
    if (method === 'Runtime.exceptionThrown') exceptions.push(params.exceptionDetails?.text ?? 'runtime exception');
  });
  await page.command('Runtime.enable'); await page.command('Page.enable'); await page.command('Network.enable');
  await page.command('Network.setCookie', { name: 'jaryan_session', value: fixture.sessionId, domain: '127.0.0.1', path: '/', httpOnly: true, secure: false, sameSite: 'Lax' });
  await page.command('Page.navigate', { url: `http://127.0.0.1:${webPort}/` });
  await waitForText('Real project');
  await waitForText('Derive engineering package');
  await page.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Derive engineering package'))?.click()`);
  await waitForExpression("Boolean(document.querySelector('[data-testid=engineering-package-result]'))");
  await waitForText('Site context');
  await waitForText('Open-Meteo Elevation API');
  await waitForText('Temperature');
  await waitForText('PRELIMINARY');
  await waitForText('Soil / fill');
  await waitForText('UNKNOWN man-hours');
  await waitForText('UNKNOWN quantity');
  const body = await page.evaluate('document.body.innerText');
  assert.match(body, /SA-GEOM-001/);
  assert.match(body, /Survey/);
  assert.match(body, /REQUIRED/);

  console.log(JSON.stringify({
    status: 'PASS', developerFixture: 'CREATED_TEMPORARY', authentication: 'PASS', project: 'PASS', packageApi: 'PASS', liveUi: 'PASS',
    projectId, engineeringObjectId: engineeringPackage.engineeringObjectId, derivedMaterial: { item: soil.item, quantity: soil.quantity, unit: soil.unit, basis: soil.basis.sourceCalculationId },
    labor: 'UNKNOWN', environment: { weather: engineeringPackage.environment.weather.value, temperature: engineeringPackage.environment.temperature.value, precipitation: engineeringPackage.environment.precipitation.value, rainfall: engineeringPackage.environment.rainfall.value, status: engineeringPackage.environment.temperature.status }, prerequisites: 'PASS', provenance: 'PASS', unknown: 'PASS', consoleErrors: consoleErrors.length, runtimeExceptions: exceptions.length,
  }, null, 2));
} finally {
  for (const child of children.reverse()) child.kill();
  page?.close();
  if (fixtureCreated) {
    await prisma.projectMember.deleteMany({ where: { userId: fixture.userId } });
    // Durable snapshots are append-only by design. The temporary project is retained
    // when the journey creates snapshots so historical truth is not destroyed.
    await prisma.session.deleteMany({ where: { id: fixture.sessionId } });
    await prisma.user.deleteMany({ where: { id: fixture.userId } });
  }
  await prisma.$disconnect();
}

function parseEnv(text) {
  return Object.fromEntries(text.split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith('#') && line.includes('=')).map((line) => {
    const index = line.indexOf('=');
    return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^['\"]|['\"]$/g, '')];
  }));
}

function run(command, args, cwd, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: 'ignore', windowsHide: true });
    child.on('error', reject); child.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}`)));
  });
}

async function waitForHttp(url) {
  const started = Date.now();
  while (Date.now() - started < 60000) {
    try { if ((await fetch(url)).ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${url}.`);
}

async function waitForText(text) {
  const started = Date.now();
  while (Date.now() - started < 60000) {
    if ((await page.evaluate('document.body.innerText')).includes(text)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const body = await page.evaluate('document.body.innerText');
  throw new Error(`Timed out waiting for browser text: ${text}; body=${body.slice(0, 12000)}; console=${JSON.stringify(consoleErrors)}; exceptions=${JSON.stringify(exceptions)}`);
}

async function waitForExpression(expression) {
  const started = Date.now();
  while (Date.now() - started < 60000) {
    if (await page.evaluate(expression)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const body = await page.evaluate('document.body.innerText');
  throw new Error(`Timed out waiting for browser expression: ${expression}; body=${body.slice(0, 12000)}; console=${JSON.stringify(consoleErrors)}; exceptions=${JSON.stringify(exceptions)}`);
}

async function connectCdp(url) {
  const socket = new WebSocket(url); const events = new Map(); const listeners = new Set(); let sequence = 0;
  socket.addEventListener('message', (event) => { const message = JSON.parse(event.data); if (message.id && events.has(message.id)) { const request = events.get(message.id); events.delete(message.id); message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result); } else if (message.method) for (const listener of listeners) listener(message.method, message.params ?? {}); });
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  return { command(method, params = {}) { const id = ++sequence; return new Promise((resolve, reject) => { events.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); }); }, evaluate(expression) { return this.command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }).then((result) => result.result?.value); }, onEvent(listener) { listeners.add(listener); }, close() { socket.close(); } };
}
