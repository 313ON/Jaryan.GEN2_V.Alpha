import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { scenario } from '../src/application/scenario.mjs'
import { save, inspect } from '../src/application/engineering.mjs'
import { editableData, contextOf, replay } from '../src/domain/index.mjs'
import { pin } from '../src/domain/validation.mjs'
import { consequences } from '../src/domain/impact.js'
import { impactPreview } from '../public/workspace.js'
import { evaluate } from '../src/domain/geometry.js'

const user = { id:randomUUID(), email:'demo@jaryan.invalid', name:'ثبت آزمایشی' }
const pid = randomUUID()
function fixture(role = 'admin') {
  const timeline = [], events = []
  return {
    async lockProject(id) { assert.equal(id,pid) },
    async project(uid,id) {
      assert.equal(id,pid)
      return { role, name:'سناریو', id:pid, orgId:'sample' }
    },
    async heads() { return [...new Map(timeline.map(row => [row.id,row])).values()] },
    async append(record) { timeline.push(structuredClone(record)) },
    async timeline() { return structuredClone(timeline) },
    async audit(event) { events.push(event) },
    events,
  }
}

test('scenario is restricted to the demo administrator and refuses to overwrite existing work', async () => {
  const repo = fixture()
  await assert.rejects(scenario(repo,{...user,email:'example@example.org'},pid),{code:'forbidden'})
  await assert.rejects(scenario(fixture('engineer'),user,pid),{code:'forbidden'})
  await repo.append({id:randomUUID(),code:'DEMO-WORK'})
  await assert.rejects(scenario(repo,user,pid),{code:'scenario_exists'})
  assert.equal(repo.events.length,0)
  assert.equal((await repo.heads()).length,1)
})

test('every demo revision replays and a dome edit stales the report and downstream estimates without rewriting them', async () => {
  const repo = fixture()
  const {id} = await scenario(repo,user,pid)
  const first = await repo.timeline()
  assert.equal(first.length,10)
  assert.equal(repo.events.length,first.length)
  const seen = []
  for (const row of first) {
    assert.equal(replay(row,seen),true,row.code)
    assert.equal(contextOf(row,first),'current')
    assert.match(row.reason,/ساختگی/)
    seen.push(row)
  }
  const dome = first.find(row => row.id === id)
  const report = first.find(row => row.kind === 'report')
  const activity = first.find(row => row.code === 'DEMO-WORK')
  assert.equal(activity.data.quantity,dome.data.bagLength)
  assert.equal(activity.data.actualManHours,60)
  assert.equal(first.find(row => row.kind === 'energy').data.area,dome.data.shellArea)
  assert.equal(report.data.sources.length,9)
  await assert.rejects(scenario(repo,user,pid),{code:'scenario_exists'})
  const data = structuredClone(editableData(dome))
  data.parameters.diameter += 1
  const preview=impactPreview(dome,first.map(item=>({...item,context:'current'})),
    {parameters:data.parameters,...evaluate(data.parameters).quantities})
  assert.match(preview,/DEMO-ENERGY/)
  assert.match(preview,/DEMO-WORK/)
  assert.match(preview,/DEMO-REPORT/)
  assert.match(preview,/455\.603/)
  assert.match(preview,/نفرساعت مانده/)
  const revision = { title:dome.title, version:1, reason:'تغییر قطر سناریو', data }
  await assert.rejects(save(repo,user,pid,revision,id),{code:'impact_changed'})
  const impact = consequences(dome,first)
  assert.deepEqual(impact.map(row=>row.code).sort(),['DEMO-ENERGY','DEMO-REPORT','DEMO-WORK'])
  const updated = await save(repo,user,pid,{...revision,impact:impact.map(pin)},id)
  assert.notEqual(updated.data.execution.id,dome.data.execution.id)
  assert.equal(updated.previousHash,dome.hash)
  const heads = await repo.heads()
  for (const dependent of impact) assert.equal(contextOf(dependent,heads),'stale')
  assert.deepEqual((await repo.timeline()).slice(0,first.length),first)
  assert.equal((await inspect(repo,user,pid,id,'2')).valid,true)
  assert.equal((await inspect(repo,user,pid,report.id,'1',true)).content,report.data.content)
})
