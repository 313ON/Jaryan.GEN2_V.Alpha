import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { migrations, tables, root } from '../src/config.mjs'
import { openStore, restoreStore } from '../src/infra/store.mjs'
import { createApp } from '../src/http/server.mjs'
import { unitOfWork } from '../src/infra/repository.mjs'
import { inspect } from '../src/application/engineering.mjs'
import { weatherAdapter } from '../src/infra/weather.mjs'

const pin = ({ id, version }) => ({ id, version })
const sha256 = text => createHash('sha256').update(text).digest('hex')
const reason = 'بازبینی دادهٔ آزمایشی\nبا ثبت مبنای تغییر'
const create = (kind, code, data) => ({ kind, code, title: 'نمونه ' + code, reason, data })
const revision = (record, data) => ({ version: record.version, title: record.title, reason, data })
const review = (record, status) => ({ version: record.version, reason, status })
const profile = name => ({
  name, email: name + '@unit.invalid', password: randomUUID(),
  organization: 'شرکت ' + name, project: 'کارگاه ' + name,
})

function client(endpoint, initialCookie = '') {
  let cookie = initialCookie
  async function request(path, data, headers = {}) {
    const origin = endpoint()
    const post = data !== undefined
    const response = await fetch(origin + path, {
      method: post ? 'POST' : 'GET', redirect: 'manual',
      headers: { cookie, origin, ...(post ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: post ? JSON.stringify(data) : undefined,
    })
    const issued = response.headers.get('set-cookie')
    if (issued) cookie = issued.split(';')[0]
    const json = response.headers.get('content-type')?.includes('application/json')
    const body = json ? await response.json() : await response.text()
    return { status: response.status, body, headers: response.headers }
  }
  async function expect(path, data, status = 200) {
    const result = await request(path, data)
    assert.equal(result.status, status, path + ': ' + result.status + ' ' + (result.body?.error ?? ''))
    if (status >= 400) assert.ok(result.body.code && result.body.error)
    return result.body
  }
  return { request, expect, clone: () => client(endpoint, cookie) }
}

test('Loopback API: authorization, engineering lineage, replay and recovery', async context => {
  const base = await mkdtemp(join(root, '04_TESTS', 'api-'))
  const options = name => ({ dir: join(base, name), migrations, tables })
  const demo = await openStore(options('demo'))
  let server, local
  async function start(name) {
    local = await openStore(options(name))
    server = await createApp({ local, demo, weather:weatherAdapter({enabled:false}) })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
  }
  async function stop() {
    if (server?.listening) await new Promise(resolve => server.close(resolve))
    await local?.close()
  }
  context.after(async () => {
    try { await stop() } finally { await demo.close() }
  })
  await start('local')
  const endpoint = () => 'http://127.0.0.1:' + server.address().port
  const admin = client(endpoint), member = client(endpoint), guest = client(endpoint)
  const owner = profile('owner'), peer = profile('peer')
  const session = await admin.expect('/api/register', owner)
  const other = await member.expect('/api/register', peer)
  const project = '/api/projects/' + session.projects[0].id
  const outside = '/api/projects/' + other.projects[0].id
  const collection = project + '/records'
  const path = record => collection + '/' + record.id
  const add = (kind, code, data) => admin.expect(collection, create(kind, code, data))
  const assetData = { lifecycle: 'planned', category: 'گنبد', location: 'سایت ۱', parent: null }
  const invitation = { email: peer.email, role: 'viewer', previous: null }

  await context.test('Authentication, password rotation, account scoping and origin checks', async () => {
    assert.equal((await guest.expect('/api/session')).user, null)
    await guest.expect(project, undefined, 401)
    assert.equal((await guest.request('/api/login', owner, { origin: 'https://unrelated.invalid' })).status, 403)
    const oldSession = admin.clone()
    const password = randomUUID()
    await admin.expect('/api/password', { currentPassword: owner.password, password })
    await oldSession.expect(project, undefined, 401)
    const login = { email: owner.email, password: owner.password }
    await guest.expect('/api/login', login, 401)
    owner.password = password
    const loggedIn = await guest.request('/api/login', { ...login, password })
    assert.equal(loggedIn.status, 200)
    assert.match(loggedIn.headers.get('set-cookie'), /HttpOnly/i)
    assert.match(loggedIn.headers.get('set-cookie'), /SameSite=Strict/i)
    const beforeLogout = guest.clone()
    await guest.expect('/api/logout', {})
    await beforeLogout.expect(project, undefined, 401)
    await admin.expect(outside, undefined, 404)
    await member.expect(project, undefined, 404)
    await admin.expect('/api/profile', { name: 'بهره‌بردار' })
    assert.equal((await admin.expect('/api/session')).user.name, 'بهره‌بردار')
  })

  await context.test('Organization owner scope, versioned management and last administrator', async () => {
    const orgId = session.organizations[0].id
    const rename = { version: 1, name: 'بازنگری نخست' }
    await admin.expect('/api/organizations/' + orgId + '/rename', rename)
    await admin.expect(project + '/rename', rename)
    await admin.expect(project + '/rename', rename, 409)
    const secondary = await admin.expect('/api/projects', { orgId, name: 'کارگاه دوم' })
    await admin.expect(project + '/members', { email: owner.email, previous: 'admin', role: 'remove' }, 409)
    await admin.expect(project + '/members', invitation)
    await admin.expect(project + '/members', invitation, 409)
    await member.expect('/api/projects/' + secondary.id, undefined, 404)
    await member.expect('/api/projects', { orgId, name: 'کارگاه سوم' }, 403)
    await member.expect(project + '/members', { ...invitation, previous: 'viewer', role: 'admin' }, 403)
    await member.expect(collection, create('asset', 'AST-01', assetData), 403)
    await admin.expect(project + '/members', { ...invitation, previous: 'viewer', role: 'engineer' })
  })

  const original = await member.expect(collection, create('asset', 'AST-01', assetData))
  const foreign = await member.expect(outside + '/records', create('asset', 'AST-01', assetData))
  await context.test('Project-scoped identity and competing writes against one revision', async () => {
    assert.notEqual(original.id, foreign.id)
    assert.equal(original.actorId, other.user.id)
    await admin.expect(collection, create('asset', original.code, assetData), 409)
    await admin.expect(collection, create('asset', 'AST-02', { ...assetData, parent: pin(foreign) }), 422)
    await admin.expect(path(foreign), undefined, 404)
    const proposals = ['شرق', 'غرب'].map(location => revision(original, { ...assetData, location, lifecycle: 'active' }))
    const changes = await Promise.all(proposals.map(body => admin.request(path(original), body)))
    assert.deepEqual(changes.map(item => item.status).sort(), [200, 409])
    const { history } = await admin.expect(path(original))
    assert.equal(history.length, 2)
    assert.deepEqual(history[1], original)
    assert.equal(history[0].previousHash, original.hash)
    assert.equal(history[0].ownerId, original.actorId)
    assert.equal(history[0].actorId, session.user.id)
    await admin.expect(path(original), revision(history[0], assetData), 422)
    await admin.expect(collection, create('asset', 'AST-03', { ...assetData, parent: pin(original) }), 409)
    await admin.expect(collection, create('asset', 'AST-REG1', { ...assetData, identityReference: 'REGISTRY/SITE-A/01' }))
    await admin.expect(collection, create('asset', 'AST-REG2', { ...assetData, identityReference: 'REGISTRY/SITE-A/01' }), 409)
  })

  const [asset] = (await admin.expect(path(original))).history
  const modelData = { asset: pin(asset), modelType: 'استوانه', properties: { density: null, height: 2.4 }, geometry: 'A/1' }
  const model = await add('model', 'MODEL-01', modelData)
  const inputs = { model: pin(model), definition: 'cylinder-volume@1', radius: 3.2, height: 2.4, uncertainty: null }
  const run = await add('calculation', 'RUN-01', inputs)
  await context.test('Independent run identity, reproducible results and failed calculations', async () => {
    assert.equal(run.status, 'uncertain')
    assert.equal(run.data.certified, false)
    assert.ok(Math.abs(run.data.value - Math.PI * 3.2 ** 2 * 2.4) < 1e-12)
    const repeat = await add('calculation', 'RUN-02', inputs)
    assert.equal(run.data.inputId, repeat.data.inputId)
    assert.equal(run.data.fingerprint, repeat.data.fingerprint)
    assert.notEqual(run.data.outputId, repeat.data.outputId)
    const failed = await add('calculation', 'RUN-03', { ...inputs, definition: 'annulus-volume@1', innerRadius: 5 })
    assert.equal(failed.status, 'failed')
    assert.equal(failed.data.value, null)
    const typedInputs = {
      model: pin(model), definition: 'annulus-volume@2', radius: { value: 3.2, unit: 'm' },
      innerRadius: { value: 2, unit: 'm' }, height: { value: 2.4, unit: 'm' }, uncertainty: { value: null, unit: '%' },
    }
    const typedRun = await add('calculation', 'RUN-06', typedInputs)
    assert.equal(typedRun.status, 'uncertain')
    assert.equal(typedRun.data.validationStatus, 'preliminary')
    assert.ok(Math.abs(typedRun.data.value - Math.PI * (3.2 ** 2 - 2 ** 2) * 2.4) < 1e-12)
    assert.equal((await admin.expect(path(typedRun) + '/verify?version=1')).valid, true)
    await admin.expect(collection, create('calculation', 'RUN-07', {
      ...typedInputs, radius: { value: 3.2, unit: 'cm' },
    }), 422)
    await admin.expect(collection, create('calculation', 'RUN-04', { ...inputs, value: 10 }), 422)
    await admin.expect(collection, create('calculation', 'RUN-05', { ...inputs, height: -1 }), 422)
    await admin.expect(path(run) + '/verify', undefined, 422)
    await admin.expect(path(run) + '/verify?version=9', undefined, 404)
    assert.equal((await admin.expect(path(run) + '/verify?version=1')).valid, true)
  })

  const source = await add('source', 'SRC-01', {
    origin: 'field', purpose: 'field-record', locator: 'دفتر میدانی · صفحهٔ ۲', content: 'برگهٔ اندازه‌گیری آزمایشی',
  })
  const packageRecord = await add('source', 'PKG-01', {
    origin: 'external', purpose: 'knowledge-package', locator: 'یادداشت پیمانکار · نسخه ۱',
    content: 'متن نمونهٔ بسته دانش؛ صرفاً دادهٔ آزمون.',
  })
  const proof = { target: pin(run), source: 'دفتر میدانی', sourceRef: pin(source), classification: 'field', confidence: 93, content: 'اندازه‌گیری\n۲٫۴ متر' }
  const evidence = await add('evidence', 'OBS-01', { ...proof, expectedHash: sha256(proof.content) })
  const decisionData = { target: pin(asset), evidence: pin(evidence), calculation: pin(run), rationale: 'تطبیق با اندازه‌گیری مستقل' }
  const proposal = await add('decision', 'DEC-01', decisionData)
  await context.test('Review authority, source integrity and rejection of incomplete provenance', async () => {
    assert.equal(evidence.status, 'unknown')
    assert.equal(evidence.data.contentHash, sha256(proof.content))
    await admin.expect(collection, create('evidence', 'OBS-02', { ...proof, expectedHash: sha256('altered') }), 422)
    await admin.expect(collection, { ...create('evidence', 'OBS-03', proof), status: 'validated' }, 422)
    const unlinked = await add('evidence', 'OBS-04', { ...proof, sourceRef: undefined })
    await admin.expect(path(unlinked) + '/review', review(unlinked, 'validated'), 422)
    await admin.expect(collection, create('decision', 'DEC-02', { ...decisionData, evidence: null }), 422)
    await member.expect(path(evidence) + '/review', review(evidence, 'validated'), 403)
    await admin.expect(path(proposal) + '/review', review(proposal, 'approved'), 422)
    const unresolved = await add('knowledge', 'KN-01', {
      origin: 'external', source: 'منبع آزمایشی', claim: 'درستی فرض اولیه نامشخص است.', evidence: null, conflict: null,
    })
    assert.equal(unresolved.status, 'unknown')
    await admin.expect(path(unresolved) + '/review', review(unresolved, 'trusted'), 422)
  })

  const checked = await admin.expect(path(evidence) + '/review', review(evidence, 'validated'))
  const revised = await admin.expect(path(proposal), revision(proposal, { ...decisionData, evidence: pin(checked) }))
  const approved = await admin.expect(path(revised) + '/review', review(revised, 'approved'))
  const document = await add('document', 'REPORT-01', { source: pin(approved) })
  const download = path(document) + '/export?version=1'
  const verification = path(document) + '/verify?version=1'
  await context.test('Pinned decisions, verified documents and historical replay after source changes', async () => {
    assert.equal(approved.actorId, session.user.id)
    assert.equal(approved.status, 'approved')
    assert.equal(approved.version, 3)
    assert.ok(approved.links.some(link => link.id === checked.id && link.version === checked.version))
    const article = await add('knowledge', 'KN-02', {
      origin: 'external', source: 'دفتر ثبت', packageRef: pin(packageRecord),
      claim: 'ابعاد با صورتجلسه همخوانی دارد.', evidence: pin(checked), conflict: null,
    })
    const trusted = await admin.expect(path(article) + '/review', review(article, 'trusted'))
    assert.equal(trusted.status, 'trusted')
    assert.equal(trusted.data.packageRef.id, packageRecord.id)
    assert.ok(trusted.links.some(link => link.id === packageRecord.id && link.version === packageRecord.version))
    const initial = await admin.request(download)
    assert.equal(initial.status, 200)
    assert.match(initial.headers.get('content-disposition'), /attachment/)
    assert.equal(sha256(initial.body), document.data.contentHash)
    assert.equal(document.data.generator,'jaryan-text@2')
    assert.ok(initial.body.includes(document.id) && initial.body.includes(document.projectId) && initial.body.includes(document.at))
    assert.ok(initial.body.includes(approved.hash))
    const update = await admin.expect(path(model), revision(model, { ...modelData, geometry: 'A/2' }))
    const newDoc = await admin.expect(path(document), revision(document, { source: pin(update) }))
    assert.notEqual(document.data.contentHash, newDoc.data.contentHash)
    assert.equal(await admin.expect(download), initial.body)
    assert.equal(await admin.expect(path(document) + '/export?version=2'), newDoc.data.content)
    assert.equal((await admin.expect(verification)).valid, true)
    assert.equal((await admin.expect(path(trusted) + '/verify?version=2')).valid, true)
    const view = await admin.expect(project)
    assert.ok(view.audit.some(entry => entry.target === approved.id && entry.detail.hash === approved.hash))
    assert.equal(view.records.find(record => record.id === model.id).version, 2)
    assert.equal(view.records.filter(record => record.id === model.id).length, 1)
  })

  await context.test('Member removal immediately denies access; sandbox data cannot cross into local projects', async () => {
    const expired = client(endpoint, 'jaryan=D' + '0'.repeat(64))
    const anonymous = await expired.request('/api/session')
    assert.equal(anonymous.body.demo, false)
    assert.match(anonymous.headers.get('set-cookie'), /Max-Age=0/)
    await admin.expect(project + '/members', { ...invitation, previous: 'engineer', role: 'remove' })
    await member.expect(download, undefined, 404)
    await member.expect(verification, undefined, 404)
    await member.expect(path(approved), undefined, 404)
    await member.expect(collection, create('asset', 'AST-04', assetData), 404)
    await admin.expect('/demo', undefined, 403)
    assert.ok(!(await member.expect('/api/session')).organizations.some(org => org.id === session.organizations[0].id))
    const sandbox = client(endpoint)
    assert.equal((await sandbox.request('/demo')).status, 303)
    const info = await sandbox.expect('/api/session')
    assert.equal(info.demo, true)
    const demoProject = '/api/projects/' + info.projects[0].id
    const seeded = await sandbox.expect(demoProject)
    assert.ok(seeded.records.some(record => record.kind === 'document'))
    const estimate = seeded.records.find(record => record.data.definition === 'dome-courses@1')
    assert.equal(estimate.data.courses.length, 21)
    assert.equal(estimate.data.courseCount, 21)
    assert.ok(estimate.data.bagLength > 0)
    assert.equal((await sandbox.expect(demoProject + '/records/' + estimate.id + '/verify?version=1')).valid, true)
    await admin.expect(project+'/scenario',{},403)
    const example=await sandbox.expect(demoProject+'/scenario',{})
    const combined=await sandbox.expect(demoProject)
    const report=combined.records.find(row=>row.code==='DEMO-REPORT')
    assert.equal(combined.records.find(row=>row.id===example.id).kind,'dome')
    assert.equal(report.data.sources.length,9)
    assert.equal((await sandbox.expect(demoProject+'/records/'+report.id+'/verify?version=1')).valid,true)
    assert.equal(await sandbox.expect(demoProject+'/records/'+report.id+'/export?version=1'),report.data.content)
    await sandbox.expect(demoProject+'/scenario',{},409)
    await admin.expect(demoProject+'/records/'+report.id+'/pdf?version=1',undefined,404)
    assert.equal((await sandbox.expect(demoProject)).records.length,seeded.records.length+10)
    const site=combined.records.find(row=>row.kind==='site')
    await sandbox.expect(demoProject+'/weather',{...pin(site),type:'forecast'},503)
    const snapshot=join(base,'engineering.jaryan')
    await demo.backup(snapshot)
    await mkdir(join(base,'recovery'))
    const recoveredOptions=options(join('recovery','demo'))
    await restoreStore({...recoveredOptions,source:snapshot})
    const recovered=await openStore(recoveredOptions)
    try {
      const replayed=await unitOfWork(recovered).read(repo=>inspect(repo,info.user,report.projectId,report.id,'1',true))
      assert.equal(replayed.content,report.data.content)
    } finally { await recovered.close() }
    await sandbox.expect(project, undefined, 404)
    await admin.expect(demoProject, undefined, 404)
    await sandbox.expect('/api/profile', { name: 'Sandbox' }, 403)
    await sandbox.expect('/api/logout', {})
    assert.equal((await sandbox.expect('/api/session')).user, null)
  })

  await context.test('Postgres restart and independent backup recovery preserve history and revoke restored sessions', async () => {
    const source = join(base, 'audit-snapshot.jaryan')
    await local.backup(source)
    await stop()
    await start('local')
    assert.equal((await admin.expect(verification)).valid, true)
    assert.equal(await admin.expect(download), document.data.content)
    await stop()
    await restoreStore({ ...options('recovered'), source })
    await start('recovered')
    await admin.expect(project, undefined, 401)
    await admin.expect('/api/login', { email: owner.email, password: owner.password })
    assert.equal((await admin.expect(verification)).hash, document.hash)
    assert.equal(await admin.expect(download), document.data.content)
    await local.close()
    const degraded = await admin.request('/health')
    assert.equal(degraded.status, 503)
    assert.equal(degraded.body.status, 'degraded')
    await admin.expect(project, undefined, 503)
  })
})
