import {randomUUID} from 'node:crypto'
import {canonical,derive,digest,replay} from '../domain/index.mjs'
import {access,event,fail,fields,invalid,line,missing,stale,uuid} from './common.mjs'
import {consequences} from '../domain/impact.js'
import {pin} from '../domain/validation.mjs'

export async function save(repo,user,pid,input,rid=null,reviewing=false,weather=null) {
  await repo.lockProject(pid)
  const project=await access(repo,user,pid,reviewing?'admin':'engineer')
  fields(input,reviewing?['version','reason','status','impact']:rid?['version','reason','title','data','impact']:['title','data','kind','code','reason'])
  const records=await repo.heads(pid)
  const previous=rid?records.find(item=>item.id===uuid(rid)):null
  if (rid && !previous) missing()
  if (rid && previous.version!==input.version) stale()
  if (previous) {
    const affected=consequences(previous,records)
    const acknowledge=input.impact!==undefined || affected.some(item=>item.data.execution || item.kind==='report')
    if (acknowledge && canonical(input.impact??[])!==canonical(affected.map(pin))) {
      fail(409,'impact_changed','فهرست وابستگی‌ها تغییر کرده است. پروژه را تازه و اثر تغییر را بازبینی کنید.')
    }
  }
  const reason=typeof input.reason==='string'?input.reason.trim():''
  if (!reason || reason.length>1000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(reason)) invalid('دلیل معتبر تا هزار نویسه وارد کنید.')
  const identity={
    projectId:pid,id:rid??randomUUID(),ownerId:previous?.ownerId??user.id,
    kind:previous?.kind??input.kind,code:previous?.code??input.code,
    title:reviewing?previous.title:line(input.title,200),
    version:(previous?.version??0)+1,actorId:user.id,at:new Date().toISOString()
  }
  const review=reviewing?line(input.status,32):null
  const result=derive({...identity,projectName:project.name,data:input.data,records,previous,review})
  if (identity.kind==='weather' && !['demo','observation'].includes(result.data.series.type) &&
      !weather?.matches(pid,result.data.site,result.data.series)) {
    fail(409,'weather_expired','پاسخ ارائه‌دهنده معتبر نیست یا منقضی شده است. دوباره دریافت کنید.')
  }
  const record={...identity,...result,actor:user.name,reason,previousHash:previous?.hash??null}
  record.hash=digest(canonical(record))
  await repo.append(record)
  await event(repo,user,reviewing?'record.reviewed':rid?'record.revised':'record.created',record.id,project,{
    kind:record.kind,version:record.version,code:record.code,status:record.status,reason,hash:record.hash
  })
  return record
}

export async function history(repo,user,pid,rid) {
  await access(repo,user,pid)
  const history=await repo.history(pid,uuid(rid))
  if (!history.length) missing()
  return {history}
}

export async function inspect(repo,user,pid,rid,version,download) {
  await access(repo,user,pid)
  uuid(rid)
  if (!/^[1-9]\d{0,8}$/.test(version)) invalid('شماره بازنگری مورد نظر را مشخص کنید.')
  const heads=new Map()
  let valid=true
  for (const record of await repo.timeline(pid)) {
    const {hash,...body}=record
    const previous=heads.get(record.id)??null
    valid=valid && digest(canonical(body))===hash && record.previousHash===(previous?.hash??null)
      && replay(record,[...heads.values()],previous)
    if (record.id===rid && record.version===Number(version)) {
      if (download) {
        if (!['document','report'].includes(record.kind)) missing()
        if (!valid) fail(409,'integrity','بازسازی سند امکان‌پذیر نیست.')
        if (download==='pdf') {
          if (record.kind!=='report') missing()
          return record
        }
        return {filename:record.code+'-v'+version+'.txt',content:record.data.content}
      }
      const details=valid?'یکپارچگی زنجیره و بازسازی بازنگری تأیید شد.':'بازسازی تاریخچه یا بررسی هش ناموفق بود.'
      return {valid,hash,details}
    }
    heads.set(record.id,record)
  }
  missing()
}
