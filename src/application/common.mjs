import {randomUUID} from 'node:crypto'

export function fail(status,code,message) {
  throw Object.assign(new Error(message), {status,code})
}
export function invalid(message='مقادیر وارد شده معتبر نیستند.') { fail(422,'invalid',message) }
export function forbidden() { fail(403,'forbidden','اجازهٔ انجام این عملیات را ندارید.') }
export function stale() { fail(409,'conflict','این نسخه تغییر کرده است. اطلاعات را تازه کنید.') }
export function missing() { fail(404,'not_found','موردی با این شناسه یافت نشد.') }
export function line(value,size=120) {
  if (typeof value!=='string' || !value.trim() || value.trim().length>size || /[\u0000-\u001F\u202A-\u202E\u2066-\u2069]/u.test(value)) invalid()
  return value.trim()
}
export function mail(value) {
  const email=line(value,254).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) invalid('ایمیل معتبر وارد کنید.')
  return email
}
export function uuid(value) {
  if (typeof value!=='string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value)) missing()
  return value
}
export function fields(input,allowed) {
  if (!input || Array.isArray(input) || typeof input!=='object' || Object.keys(input).some(key=>!allowed.includes(key))) invalid('فیلد ناشناخته یا نامعتبر است.')
}
export function event(repo,actor,action,target,scope={},detail={}) {
  return repo.audit({id:randomUUID(),at:new Date().toISOString(),projectId:scope.id??null,orgId:scope.orgId??null,actor,action,target,detail})
}
export async function access(repo,user,pid,minimum='viewer') {
  const project=await repo.project(user.id,uuid(pid))
  if (!project) missing()
  if (minimum==='admin' && project.role!=='admin' || minimum==='engineer' && project.role==='viewer') forbidden()
  return project
}
