import test from 'node:test'
import assert from 'node:assert/strict'
import { answer, render, investigate } from '../public/assistant.js'

const project = {id:'p1',name:'پروژهٔ آموزشی'}
const model = {
  id:'model-id',kind:'model',version:3,title:'مدل گنبد',code:'MD-01',links:[],context:'current',
  status:'valid',data:{modelType:'پوسته',properties:{'قطر':8}},
}
const run = {
  id:'calc-id',kind:'calculation',version:2,title:'حجم',code:'CAL-12',hash:'abc',context:'stale',
  links:[{id:model.id,version:2,type:'model'}],status:'computed',
  data:{definition:'cylinder-volume@2',value:30,unit:'m³',formula:'π × R² × h',
    radius:{value:2,unit:'m'},uncertainty:{value:null,unit:'%'},certified:false},
}
const proof = {
  id:'evidence-id',kind:'evidence',version:1,title:'برداشت',code:'EV-01',links:[],context:'current',
  status:'disputed',data:{source:'دفتر میدانی',content:'<img src=x>خاک رس',confidence:null},
}
const ctx = {project,records:[model,run,proof]}

test('local assistant returns cited facts, separates chain context from validation and normalizes Persian digits', () => {
  const response = answer(ctx,{query:'CAL-۱۲',mode:'calculations'})
  assert.match(response,/calc-id/)
  assert.match(response,/CAL-12/)
  assert.match(response,/v2/)
  assert.match(response,/وابستگی قدیمی/)
  assert.match(response,/MD-01 \/ v2 → v3/)
  assert.match(response,/مقدماتی/)
  assert.match(response,/عدم قطعیت مشخص نشده است/)
  assert.match(response,/π × R² × h/)
  assert.doesNotMatch(response,/EV-01/)
  assert.match(answer(ctx,{query:'NO_MATCH'}),/نامشخص/)
})

test('evidence and meeting drafts remain proposals; text and IDs are escaped', () => {
  const response = answer(ctx,{query:'خاک',mode:'evidence'})
  assert.match(response,/مورد اختلاف/)
  assert.match(response,/&lt;img src=x&gt;/)
  assert.doesNotMatch(response,/<img/)
  assert.match(answer(ctx,{mode:'meeting'}),/data-page="report"/)
  assert.doesNotMatch(answer(ctx,{mode:'meeting'}),/data-assist-record="model-id"/)
  assert.match(answer(ctx,{mode:'report'}),/data-assist-record="model-id"/)
  assert.match(render(ctx),/مدل زبانی متصل نیست/)
  assert.doesNotMatch(render(ctx),/data-action="(?:review|create|revise)"/)
})

test('history uses exact predecessor even when a newer head exists; integrity requires matching hash', async () => {
  const calls = []
  const request = async (...args) => {
    calls.push(args)
    return args[0].includes('verify') ? {valid:true,hash:'different'} : {history:[
      {...run,version:3,title:'later'},run,{...run,version:1,title:'<old>'},
    ]}
  }
  const history = await investigate({...ctx,request},run,'compare')
  assert.match(history,/&lt;old&gt;/)
  assert.doesNotMatch(history,/later/)
  assert.match(await investigate({...ctx,request},run,'verify'),/تأیید نشد/)
  assert.deepEqual(calls,[['/api/projects/p1/records/calc-id'],['/api/projects/p1/records/calc-id/verify?version=2']])
})
