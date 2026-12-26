import test from 'node:test'
import assert from 'node:assert/strict'
import { activityType } from '../src/domain/planning.mjs'
import { periods } from '../src/domain/schedule.js'
import { fields, pin, resolver } from '../src/domain/validation.mjs'
import { preview, render } from '../public/planning.js'
import { derive, replay, contextOf } from '../src/domain/index.mjs'

const asset = { id:'asset', version:1, kind:'asset', title:'ساختمان', code:'BLD', links:[] }
const work = {
  target:pin(asset), wbs:'1.2', start:'2026-05-29', finish:'2026-06-04',
  crew:3, hours:8, shift:'روز', trade:'بنّا', weekdays:[0,1,2,3,4,6], holidays:['2026-06-02'],
  quantity:100, unit:'m³', logs:[
    { id:'day-a', date:'2026-05-29', hours:[5,5], completed:25 },
    { id:'day-b', date:'2026-05-30', hours:[6,4], completed:15 },
  ],
}
function write(data, records = [asset], id = 'P1', previous = null) {
  const refs = resolver(records, id)
  fields(data, activityType.keys)
  const result = activityType.build({data, id, previous, ...refs})
  return {id, kind:'activity', version:(previous?.version ?? 0) + 1, code:id, title:'اجرای رج', links:refs.links, ...result}
}

test('crew calendar excludes Friday and holidays but actual work on them is retained', () => {
  const {data} = write(work)
  assert.equal(data.workingDays,5)
  assert.equal(data.plannedHours,40)
  assert.equal(data.plannedManHours,120)
  assert.equal(data.actualManHours,20)
  assert.equal(data.progress,40)
  assert.equal(data.productivity,2)
  assert.equal(data.rateBasis,'observed')
  assert.equal(data.remainingEffort,30)
  assert.equal(data.remainingDays,2)
  assert.deepEqual(periods([data],'week'),[
    {period:'2026-05-23',planned:0,actual:10,logCount:1,completed:25},
    {period:'2026-05-30',planned:120,actual:10,logCount:1,completed:15},
  ])
  assert.deepEqual(periods([data],'month'),[
    {period:'2026-05',planned:48,actual:20,logCount:2,completed:40},
    {period:'2026-06',planned:72,actual:null,logCount:0,completed:null},
  ])
})

test('only reported work and positive rates support preliminary forecasts', () => {
  const noLog = write({...work,logs:[],rate:4}).data
  for (const key of ['actualManHours','progress','productivity','remainingEffort']) assert.equal(noLog[key],null)
  const zero = {...work, logs:[{...work.logs[0],hours:[0],completed:0}]}
  const data = write(zero).data
  assert.equal(data.progress,0)
  assert.equal(data.actualManHours,0)
  assert.equal(data.productivity,null)
  assert.equal(data.remainingEffort,null)
  const project = write({...zero,rate:4}).data
  assert.equal(project.rateBasis,'project')
  assert.equal(project.remainingEffort,25)
  assert.equal(write({...work,actualFinish:'2026-05-31'}).data.remainingEffort,null)
})

test('quantities resolve only from pinned model values, never supplied overrides', () => {
  const dome = {id:'dome',kind:'dome',version:4,data:{volume:50}}
  const weather = {id:'weather',kind:'weather',version:3}
  const {quantity,unit,...inputs} = work
  const data = {...inputs,target:pin(dome),weather:pin(weather),metric:'volume'}
  const row = write(data,[dome,weather])
  assert.deepEqual(row.links,[{...pin(dome),type:'target'},{...pin(weather),type:'weather'}])
  assert.equal(row.data.quantity,50)
  assert.equal(row.data.progress,80)
  assert.equal(row.data.unit,unit)
  assert.throws(() => write({...data,quantity},[dome,weather]),{code:'QUANTITY_MISMATCH'})
  assert.throws(() => write(data,[{...dome,version:5},weather]),{code:'STALE_REF'})
  const editable = Object.fromEntries(activityType.keys.map(key => [key,row.data[key]]))
  assert.deepEqual(write(editable,[dome,weather]),row)
})

test('baseline is retained; predecessor collisions are visible and cycles rejected', () => {
  const first = write(work)
  const second = write({...work,wbs:'1.3',predecessors:[pin(first)]},[asset,first],'P2')
  assert.deepEqual(second.data.conflicts,[pin(first)])
  const third = write({wbs:'1.4',milestone:true,start:'2026-06-08',finish:'2026-06-08',
    target:pin(asset),predecessors:[pin(second)]},[asset,first,second],'P3')
  assert.equal(third.data.plannedManHours,0)
  assert.equal(third.data.progress,null)
  assert.deepEqual(third.data.conflicts,[])
  assert.throws(() => write({...work,predecessors:[pin(third)]},[asset,first,second,third],'P1',first),
    {code:'SCHEDULE_CYCLE'})
  const next = write({...work,finish:'2026-06-09'},[asset,first],'P1',first)
  assert.equal(next.data.finishVarianceDays,5)
  const final = write({...work,finish:'2026-06-09',actualFinish:'2026-06-05'},[asset,next],'P1',next)
  assert.equal(final.data.baselineFinish,work.finish)
  assert.equal(final.data.finishVarianceDays,1)
  assert.equal(final.data.plannedVarianceDays,5)
  assert.throws(() => write({...work,wbs:'1.2'},[asset,first],'P2'),{code:'INVALID_WBS'})
})

test('reject invalid dates, duplicated daily records, invalid hours, and unsupported totals', () => {
  for (const patch of [
    {start:'2026-02-30'}, {finish:'2025-02-28'}, {weekdays:[]}, {holidays:['2026-11-31']},
    {crew:1.5}, {hours:25}, {actualStart:'2026-05-30'}, {rate:-1}, {unit:'m2'},
    {logs:[work.logs[0],{...work.logs[0],id:'other'}]}, {logs:[{...work.logs[0],hours:[6,25]}]},
    {logs:[{...work.logs[0],completed:-1}]}, {materialQuantity:3}, {plannedManHours:25},
  ]) assert.throws(() => write({...work,...patch}))
})

test('Persian planning UI keeps historical estimates out of the current project total and escapes site notes', () => {
  const row = write({...work,logs:[{...work.logs[0],note:'<script>unsafe</script>'}]})
  const html = render({records:[asset,{...row,context:'stale'}],record:row,canEdit:true})
  assert.match(html,/بازبینی در جمع پروژه/)
  assert.match(html,/data-log="day-a"/)
  assert.doesNotMatch(html,/<script>/)
  const printed = preview(row)
  assert.match(printed,/&lt;script&gt;/)
  assert.match(printed,/کارکرد هفتگی/)
  assert.match(printed,/کارکرد ماهانه/)
  assert.doesNotMatch(render({records:[asset,row],record:row,canEdit:false}),/<input/)
})

test('registry replays immutable activity baselines and detects changes in pinned targets', () => {
  const meta = {kind:'activity',id:'work',code:'WK-01',title:'برنامه',version:1,actorId:'operator'}
  const original = {...meta,...derive({...meta,records:[asset],data:work})}
  const next = {...meta,version:2}
  const heads = [asset,original]
  const updated = {...next,...derive({...next,records:heads,previous:original,data:{...work,finish:'2026-06-09'}})}
  assert.equal(replay(original,[asset]),true)
  assert.equal(replay(updated,heads,original),true)
  assert.notEqual(original.data.execution.id,updated.data.execution.id)
  assert.equal(contextOf(updated,[{...asset,version:2},updated]),'stale')
  const tampered = structuredClone(updated)
  tampered.data.plannedManHours++
  assert.equal(replay(tampered,heads,original),false)
})
