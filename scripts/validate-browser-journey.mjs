import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const root = fileURLToPath(new URL('..', import.meta.url));
const apiDirectory = `${root}apps\\api`;
const webDirectory = `${root}apps\\web`;
const nextBinary = `${root}apps\\web\\node_modules\\next\\dist\\bin\\next`;
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const apiPort = 3027;
const webPort = 31313;
const cdpPort = 9227;
const fixture = { userId: randomUUID(), sessionId: randomUUID() };
const children = [];
const consoleErrors = [];
const exceptions = [];
const execFileAsync = promisify(execFile);

const env = parseEnv(await readFile(`${root}.env`, 'utf8'));
const databaseUrl = process.env.RELEASE_E2E_DATABASE_URL?.trim() || env.PRISMA_DIRECT_TCP_URL;
assert.ok(databaseUrl, 'PRISMA_DIRECT_TCP_URL or RELEASE_E2E_DATABASE_URL is required.');
if (process.env.RELEASE_E2E_DATABASE_URL) {
  assert.notEqual(
    normalizeDatabaseTarget(databaseUrl),
    normalizeDatabaseTarget(env.PRISMA_DIRECT_TCP_URL),
    'RELEASE_E2E_DATABASE_URL must differ from the developer database.',
  );
}
assert.ok(existsSync(chromePath), `Chrome was not found at ${chromePath}.`);

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

let page;
let projectId;
let snapshotId;
let calculationId;

try {
  const historical = await prisma.durableCalculationSnapshot.findFirst({
    orderBy: { snapshotId: 'asc' },
    select: { projectId: true, snapshotId: true, payload: true },
  });
  assert.ok(historical, 'An existing durable historical snapshot is required.');
  projectId = historical.projectId;
  snapshotId = historical.snapshotId;
  calculationId = JSON.parse(String(historical.payload)).calculationIdentity.id;

  await prisma.user.create({
    data: {
      id: fixture.userId,
      email: `browser-fixture-${fixture.userId}@example.invalid`,
      passwordHash: 'fixture-only',
      name: 'Browser Developer Fixture',
    },
  });
  await prisma.session.create({
    data: {
      id: fixture.sessionId,
      userId: fixture.userId,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    },
  });
  await prisma.projectMember.create({
    data: { projectId, userId: fixture.userId, role: 'OWNER' },
  });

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
  await execFileAsync(process.execPath, [nextBinary, 'build'], {
    cwd: webDirectory,
    env: webEnvironment,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  const web = spawn(process.execPath, [nextBinary, 'start', '-p', String(webPort)], {
    cwd: webDirectory,
    env: webEnvironment,
    stdio: 'ignore',
    windowsHide: true,
  });
  children.push(web);

  await waitForHttp(`http://127.0.0.1:${apiPort}/health`);
  await waitForHttp(`http://127.0.0.1:${webPort}/`);

  const chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-allow-origins=*',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${root}.tmp\\jaryan-browser-${fixture.userId}`,
    'about:blank',
  ], { stdio: 'ignore', windowsHide: true });
  children.push(chrome);
  await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`);

  const target = await fetch(`http://127.0.0.1:${cdpPort}/json/new?http://127.0.0.1:${webPort}/`, { method: 'PUT' }).then((response) => response.json());
  page = await connectCdp(target.webSocketDebuggerUrl);
  page.onEvent((method, params) => {
    if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(params.type)) {
      consoleErrors.push({ type: params.type, args: params.args?.map((arg) => arg.value ?? arg.description ?? arg.type) });
    }
    if (method === 'Runtime.exceptionThrown') {
      exceptions.push({
        text: params.exceptionDetails?.text,
        description: params.exceptionDetails?.exception?.description,
        stack: params.exceptionDetails?.stackTrace?.callFrames?.slice(0, 3),
      });
    }
  });
  await page.command('Runtime.enable');
  await page.command('Page.enable');
  await page.command('Network.enable');
  await page.command('Network.setCookie', {
    name: 'jaryan_session',
    value: fixture.sessionId,
    domain: '127.0.0.1',
    path: '/',
    httpOnly: true,
    secure: false,
    sameSite: 'Lax',
  });
  await page.command('Page.navigate', { url: `http://127.0.0.1:${webPort}/` });
  await waitForText('Real project');
  await waitForText('Load immutable snapshot history');

  const initial = await page.evaluate('document.body.innerText');
  assert.match(initial, /Real project/);
  assert.match(initial, /Load immutable snapshot history/);

  await page.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Load immutable snapshot history'))?.click()`);
  await waitForText('VERIFIED_HISTORICAL');
  await waitForText('H1');
  const list = await page.evaluate('document.body.innerText');
  assert.match(list, new RegExp(snapshotId.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')));

  await waitForEnabledButton('Reconstruct exact snapshot');
  await page.evaluate(`[...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Reconstruct exact snapshot'))?.click()`);
  await waitForText('RECORDED EXECUTION');
  const details = await page.evaluate('document.body.innerText');
  assert.match(details, /Historical/);
  assert.match(details, /FINGERPRINT/);
  assert.match(details, /VERIFIED_HISTORICAL/);
  assert.match(details, /H1/);
  assert.match(details, /PROVENANCE/);
  assert.match(details, /RECORDED EXECUTION/);
  assert.match(details, /CURRENT/);
  assert.match(details, new RegExp(calculationId.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')));

  console.log(JSON.stringify({
    status: 'PASS',
    projectScope: 'PASS',
    authentication: 'PASS',
    historicalList: 'PASS',
    exactSnapshot: 'PASS',
    h1Verification: 'PASS',
    provenance: 'PASS',
    currentVsHistorical: 'PASS',
    realData: 'PASS',
    consoleErrors: consoleErrors.length,
    runtimeExceptions: exceptions.length,
  }, null, 2));
} finally {
  for (const child of children.reverse()) child.kill();
  if (page) page.close();
  await prisma.projectMember.deleteMany({ where: { userId: fixture.userId } });
  await prisma.session.deleteMany({ where: { id: fixture.sessionId } });
  await prisma.user.deleteMany({ where: { id: fixture.userId } });
  await prisma.$disconnect();
}

function parseEnv(text) {
  return Object.fromEntries(text.split(/\r?\n/)
    .filter((line) => line.trim() && !line.trim().startsWith('#') && line.includes('='))
    .map((line) => {
      const index = line.indexOf('=');
      return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^['\"]|['\"]$/g, '')];
    }));
}

async function waitForHttp(url) {
  const started = Date.now();
  while (Date.now() - started < 30000) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Process is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${url}.`);
}

async function waitForText(text) {
  const started = Date.now();
  while (Date.now() - started < 30000) {
    const body = await page.evaluate('document.body.innerText');
    if (body.includes(text)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const body = await page.evaluate('document.body?.innerText ?? document.documentElement?.outerHTML?.slice(0, 1000) ?? "<empty>"');
  const diagnostics = await page.evaluate('JSON.stringify({readyState:document.readyState,selector:document.querySelector(".project-selector")?.outerHTML ?? null,alerts:[...document.querySelectorAll("[role=alert]")].map((node)=>node.textContent),buttons:[...document.querySelectorAll("button")].filter((button)=>button.textContent?.includes("Reconstruct exact snapshot")).map((button)=>({disabled:button.disabled,text:button.textContent})),scripts:[...document.scripts].map((script)=>script.src).filter(Boolean).slice(-5),resources:performance.getEntriesByType("resource").map((entry)=>entry.name).filter((name)=>name.includes("_next")).slice(-5)})');
  throw new Error(`Timed out waiting for browser text: ${text}; body=${body.slice(0, 10000)}; diagnostics=${diagnostics}; console=${JSON.stringify(consoleErrors)}; exceptions=${JSON.stringify(exceptions)}`);
}

async function waitForEnabledButton(text) {
  const started = Date.now();
  while (Date.now() - started < 30000) {
    const state = await page.evaluate(`(() => {
      const button = [...document.querySelectorAll('button')]
        .find((candidate) => candidate.textContent?.includes(${JSON.stringify(text)}));
      return button ? { found: true, disabled: button.disabled } : { found: false, disabled: null };
    })()`);
    if (state?.found && state.disabled === false) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const diagnostics = await page.evaluate(`JSON.stringify({
    buttons: [...document.querySelectorAll('button')]
      .filter((button) => button.textContent?.includes(${JSON.stringify(text)}))
      .map((button) => ({ text: button.textContent, disabled: button.disabled, outerHTML: button.outerHTML }))
  })`);
  throw new Error(`Timed out waiting for enabled browser button: ${text}; diagnostics=${diagnostics}`);
}

function normalizeDatabaseTarget(value) {
  const url = new URL(value);
  url.password = '';
  url.search = '';
  url.hash = '';
  return url.toString();
}

async function connectCdp(url) {
  const socket = new WebSocket(url);
  const events = new Map();
  const listeners = new Set();
  let sequence = 0;
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && events.has(message.id)) {
      const { resolve, reject } = events.get(message.id);
      events.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else if (message.method) {
      for (const listener of listeners) listener(message.method, message.params ?? {});
    }
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  return {
    command(method, params = {}) {
      const id = ++sequence;
      return new Promise((resolve, reject) => {
        events.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    evaluate(expression) {
      return this.command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
        .then((result) => result.result?.value);
    },
    onEvent(listener) { listeners.add(listener); },
    close() { socket.close(); },
  };
}
