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
let originalSiteLocation;

try {
  const historical = await prisma.durableCalculationSnapshot.findFirst({
    orderBy: { snapshotId: 'asc' },
    select: { projectId: true, snapshotId: true, payload: true },
  });
  assert.ok(historical, 'An existing durable historical snapshot is required.');
  projectId = historical.projectId;
  snapshotId = historical.snapshotId;
  calculationId = JSON.parse(String(historical.payload)).calculationIdentity.id;
  originalSiteLocation = await prisma.siteLocation.findUnique({ where: { projectId } });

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
  const { mkdir, writeFile } = await import('node:fs/promises');
  const networkResponses = [];
  const responseBodies = [];
  page.onEvent((method, params) => { if (method === 'Network.responseReceived' && params.response?.url?.includes('/site-location')) { const record={ url: params.response.url, status: params.response.status, requestId: params.requestId }; networkResponses.push(record); if (params.response.url.includes('/site-location/search')) void page.command('Network.getResponseBody',{requestId:params.requestId}).then((body)=>responseBodies.push(body.body)).catch(()=>{}); } });
  await page.command('Page.navigate', { url: 'http://127.0.0.1:' + webPort + '/' });
  await waitForText('Site coordinates');
  await waitForText('Real project');
  const authenticated = await page.evaluate("document.body.innerText.includes('Real project') && document.body.innerText.includes('Backend project boundary')");
  assert.equal(authenticated, true, 'Authenticated project did not mount.');
  await page.evaluate("[...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Load interactive map'))?.click()");
  await waitForMapReady();
  const mapEvidence = await readMapEvidence();
  assert.equal(mapEvidence.ready, 'true');
  assert.equal(mapEvidence.leafletClass, true);
  assert.ok(mapEvidence.width > 0 && mapEvidence.height > 0);
  const searchInputSelector = "document.querySelectorAll('.site-confirmation label input')[0]";
  await page.evaluate("document.querySelectorAll('.site-confirmation label input')[0]?.focus()");
  await page.command('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',modifiers:2});
  await page.command('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',modifiers:2});
  await page.command('Input.insertText',{text:'Tehran'});
  await waitForPredicate("document.querySelectorAll('.site-confirmation label input')[0]?.value === 'Tehran'");
  await page.evaluate("[...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Search geographic candidates'))?.click()");
  await waitForPredicate("document.querySelectorAll('.site-search-results li').length > 0");
  const searchEvidence = await page.evaluate("(() => { const item=document.querySelector('.site-search-results li'); return { text:item?.textContent ?? '', count:document.querySelectorAll('.site-search-results li').length }; })()");
  assert.match(searchEvidence.text, /35\.689|تهران|Tehran/i);
  await page.evaluate("document.querySelector('.site-search-results li button')?.click()");
  await waitForPredicate("document.querySelectorAll('.site-confirmation label input')[1]?.value && document.querySelectorAll('.site-confirmation label input')[1]?.value !== 'Unconfirmed site location'");
  await page.evaluate("document.querySelector('.site-map__canvas')?.scrollIntoView({block:'center'})");
  const rect = await page.evaluate("(() => { const r=document.querySelector('.site-map__canvas').getBoundingClientRect(); return {left:r.left,top:r.top,width:r.width,height:r.height}; })()");
  await page.evaluate("(() => { const button=[...document.querySelectorAll('button')].find((candidate)=>candidate.textContent?.includes('Clear boundary')); if(button && !button.disabled) button.click(); })()");
  await waitForPredicate("document.body.innerText.includes('UNKNOWN / not enough vertices')");
  await page.evaluate("[...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Draw boundary'))?.click()");
  const fixturePoints = [[140,80],[500,80],[500,230],[140,230]];
  for (const [x,y] of fixturePoints) { await page.command('Input.dispatchMouseEvent',{type:'mousePressed',x:rect.left+x,y:rect.top+y,button:'left',clickCount:1}); await page.command('Input.dispatchMouseEvent',{type:'mouseReleased',x:rect.left+x,y:rect.top+y,button:'left',clickCount:1}); }
  await waitForPredicate("document.body.innerText.includes('Boundary') && !document.body.innerText.includes('UNKNOWN / not enough vertices')");
  const beforeEdit = await readBoundaryEvidence();
  assert.ok(beforeEdit.pathCount >= 5, 'Drawn boundary did not produce polygon and vertex paths.');
  await page.command('Input.dispatchMouseEvent',{type:'mousePressed',x:rect.left+140,y:rect.top+80,button:'left',clickCount:1});
  await page.command('Input.dispatchMouseEvent',{type:'mouseMoved',x:rect.left+185,y:rect.top+105,button:'left'});
  await page.command('Input.dispatchMouseEvent',{type:'mouseMoved',x:rect.left+200,y:rect.top+115,button:'left'});
  await page.command('Input.dispatchMouseEvent',{type:'mouseReleased',x:rect.left+200,y:rect.top+115,button:'left',clickCount:1});
  await waitForPredicate("document.body.innerText.includes('Boundary') && !document.body.innerText.includes('UNKNOWN / not enough vertices')");
  const afterEdit = await readBoundaryEvidence();
  assert.notEqual(afterEdit.metricsText, beforeEdit.metricsText, 'Vertex edit did not change deterministic geometry metrics.');
  const pathBeforeToggle = afterEdit.pathCount;
  await page.evaluate("document.querySelector('.site-map__controls input[type=checkbox]')?.click()");
  await waitForPredicate("document.querySelector('.site-map__controls input[type=checkbox]')?.checked === false");
  const hiddenBoundary = await readBoundaryEvidence();
  assert.ok(hiddenBoundary.pathCount < pathBeforeToggle, 'Boundary visibility toggle did not remove boundary overlay paths.');
  await page.evaluate("document.querySelector('.site-map__controls input[type=checkbox]')?.click()");
  await waitForPredicate("document.querySelector('.site-map__controls input[type=checkbox]')?.checked === true");
  const shownBoundary = await readBoundaryEvidence();
  assert.ok(shownBoundary.pathCount >= pathBeforeToggle, 'Boundary visibility toggle did not restore boundary overlay paths.');
  await page.evaluate("[...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Finish boundary'))?.click()");
  await page.evaluate("[...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Confirm and persist site'))?.click()");
  await waitForText('persisted as the project site identity');
  await waitForPredicate("document.body.innerText.includes('Architectural site analysis') || document.body.innerText.includes('ARCHITECTURAL SITE ANALYSIS')");
  const saveResponses = networkResponses.filter((item) => item.url.includes('/site-location') && item.status >= 200 && item.status < 300);
  assert.ok(saveResponses.length > 0, 'No successful authenticated SiteLocation response was observed.');
  const saved = await prisma.siteLocation.findUnique({ where: { projectId }, select: { id:true, locationIdentity:true, latitudeDeg:true, longitudeDeg:true, state:true, source:true, provenance:true, boundary:true } });
  assert.ok(saved, 'SiteLocation was not persisted.');
  const savedBoundary = Array.isArray(saved.boundary) ? saved.boundary : [];
  assert.ok(savedBoundary.length >= 4, 'Persisted boundary is incomplete.');
  const savedIdentity = saved.id;
  const savedMetrics = await readBoundaryEvidence();
  await page.command('Page.reload', { ignoreCache: true });
  await waitForText('Site coordinates');
  await waitForPredicate("document.body.innerText.includes('Load interactive map')");
  await page.evaluate("[...document.querySelectorAll('button')].find((button) => button.textContent?.includes('Load interactive map'))?.click()");
  await waitForMapReady();
  await waitForPredicate("document.querySelectorAll('.site-map__canvas svg path').length >= 5");
  const reloaded = await readBoundaryEvidence();
  const reloadedIdentity = await page.evaluate("document.querySelectorAll('.site-confirmation label input')[1]?.value ?? ''");
  assert.equal(reloadedIdentity, saved.locationIdentity);
  assert.equal(reloaded.metricsText, savedMetrics.metricsText);
  const persistedAgain = await prisma.siteLocation.findUnique({ where: { projectId }, select: { id:true, boundary:true } });
  assert.equal(persistedAgain?.id, savedIdentity);
  assert.deepEqual(persistedAgain?.boundary, saved.boundary);
  await waitForPredicate("document.body.innerText.includes('Derived indicators')");
  const analysisText = await page.evaluate('document.body.innerText');
  assert.match(analysisText, /Solar & orientation/);
  assert.match(analysisText, /Hazards & unknowns/);
  assert.match(analysisText, /UNKNOWN/);
  await mkdir('.tmp/jaryan-map-acceptance', { recursive: true });
  for (const width of [1440, 1920, 820]) { await page.command('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false}); await page.evaluate("window.dispatchEvent(new Event('resize'))"); await page.evaluate("document.querySelector('.site-map__canvas')?.scrollIntoView({block:'center'})"); await new Promise((resolve)=>setTimeout(resolve,100)); const shot=await page.command('Page.captureScreenshot',{format:'png'}); await writeFile('.tmp/jaryan-map-acceptance/map-' + width + '.png', Buffer.from(shot.data,'base64')); }
  console.log(JSON.stringify({status:'PASS',authentication:'PASS',mapContainer:'PASS',leafletInitialization:'PASS',mapReadiness:'PASS',search:'PASS',boundaryDraw:'PASS',vertexEdit:'PASS',geometryUpdate:'PASS',derivation:'PASS',save:'PASS',persistence:'PASS',reload:'PASS',identityStability:'PASS',provenance:typeof saved.provenance==='object'?'PASS':'UNKNOWN',screenshots:'PASS',consoleErrors:consoleErrors.length,runtimeExceptions:exceptions.length,evidence:{mapEvidence,searchEvidence,beforeEdit,afterEdit,pathBeforeToggle,reloaded,savedBoundaryCount:savedBoundary.length,analysisSections:['Solar & orientation','Hazards & unknowns','Derived indicators']},screenshotDirectory:'.tmp/jaryan-map-acceptance'},null,2));

  async function waitForMapReady() { await waitForPredicate("document.querySelector('[data-jaryan-map-ready]')?.getAttribute('data-jaryan-map-ready') === 'true'"); }
  async function waitForPredicate(expression) { const started=Date.now(); while(Date.now()-started<30000){ if(await page.evaluate(expression)) return; await new Promise((resolve)=>setTimeout(resolve,100)); } throw new Error('Predicate timeout: '+expression+'; diagnostics='+await page.evaluate("JSON.stringify({url:location.href,title:document.title,body:document.body.innerText.slice(-4000),map:document.querySelector('.site-map__canvas')?.outerHTML?.slice(0,1200)??null,searchInputs:[...document.querySelectorAll('.site-confirmation input')].map((input)=>({value:input.value})),siteMessage:document.querySelector('.site-confirmation')?.innerText??null,pathCount:document.querySelectorAll('.site-map__canvas svg path').length,checked:document.querySelector('.site-map__controls input[type=checkbox]')?.checked})")+'; consoleErrors='+JSON.stringify(consoleErrors)+'; exceptions='+JSON.stringify(exceptions)+'; network='+JSON.stringify(networkResponses)+'; bodies='+JSON.stringify(responseBodies)); }
  async function readMapEvidence() { return page.evaluate("(()=>{const n=document.querySelector('.site-map__canvas');const r=n?.getBoundingClientRect();return {ready:n?.getAttribute('data-jaryan-map-ready')??null,status:n?.getAttribute('data-jaryan-map-status')??null,width:r?.width??0,height:r?.height??0,leafletClass:n?.classList.contains('leaflet-container')??false,tileLayers:n?.querySelectorAll('.leaflet-tile-pane img').length??0,overlayPaths:n?.querySelectorAll('svg path').length??0};})()"); }
  async function readBoundaryEvidence() { return page.evaluate("(()=>{const text=[...document.querySelectorAll('.coordinate-readout')].find((n)=>n.textContent?.includes('Boundary'))?.textContent??'';return {metricsText:text.replace(/\\s+/g,' ').trim(),pathCount:document.querySelectorAll('.site-map__canvas svg path').length};})()"); }
} finally {
  if (originalSiteLocation === null) { await prisma.siteLocation.deleteMany({ where: { projectId } }); }
  else if (originalSiteLocation !== undefined) { await prisma.siteLocation.upsert({ where: { projectId }, update: { locationIdentity: originalSiteLocation.locationIdentity, latitudeDeg: originalSiteLocation.latitudeDeg, longitudeDeg: originalSiteLocation.longitudeDeg, state: originalSiteLocation.state, source: originalSiteLocation.source, provenance: originalSiteLocation.provenance, boundary: originalSiteLocation.boundary }, create: { id: originalSiteLocation.id, projectId: originalSiteLocation.projectId, locationIdentity: originalSiteLocation.locationIdentity, latitudeDeg: originalSiteLocation.latitudeDeg, longitudeDeg: originalSiteLocation.longitudeDeg, state: originalSiteLocation.state, source: originalSiteLocation.source, provenance: originalSiteLocation.provenance, boundary: originalSiteLocation.boundary, createdAt: originalSiteLocation.createdAt, updatedAt: originalSiteLocation.updatedAt } }); }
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
