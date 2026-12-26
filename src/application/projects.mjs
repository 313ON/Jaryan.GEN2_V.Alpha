import {randomUUID} from 'node:crypto'
import {contextOf} from '../domain/index.mjs'
import {access,event,fail,fields,forbidden,invalid,line,mail,missing,stale,uuid} from './common.mjs'

export async function addOrganization(repo,user,value) {
  const id=randomUUID(), name=line(value)
  await repo.addOrg(id,name)
  await repo.addOrgMember(id,user.id,'owner')
  await event(repo,user,'organization.created',id,{orgId:id},{name})
  return id
}
async function owned(repo,user,orgId) {
  uuid(orgId)
  const org=(await repo.organizations(user.id)).find(item=>item.id===orgId)
  if (!org) missing()
  if (org.role!=='owner') forbidden()
  return org
}
export async function addProject(repo,user,orgId,value) {
  await repo.lockOrganization(orgId)
  await owned(repo,user,orgId)
  const id=randomUUID(), name=line(value)
  await repo.addProject(orgId,id,name)
  await repo.setMember(orgId,id,user.id,'admin')
  await event(repo,user,'project.created',id,{orgId,id},{name})
  return id
}
export async function manage(repo,user,scope,id,action,body) {
  if (!id) {
    fields(body,scope==='organizations'?['name']:['name','orgId'])
    const newId=scope==='organizations'?await addOrganization(repo,user,body.name):await addProject(repo,user,body.orgId,body.name)
    return {ok:true,id:newId}
  }
  if (action==='rename') {
    fields(body,['name','version'])
    const name=line(body.name)
    const isOrg=scope==='organizations'
    await (isOrg?repo.lockOrganization(id):repo.lockProject(id))
    const source=isOrg?await owned(repo,user,id):await access(repo,user,id,'admin')
    if (source.version!==body.version) stale()
    const updated=isOrg?await repo.renameOrg(id,name,body.version):await repo.renameProject(id,name,body.version)
    if (!updated) stale()
    await event(repo,user,isOrg?'organization.renamed':'project.renamed',id,isOrg?{orgId:id}:source,{from:source.name,to:name,version:body.version+1})
    return {ok:true,id}
  }
  if (action!=='members' || scope!=='projects') missing()
  await repo.lockProject(id)
  const project=await access(repo,user,id,'admin')
  fields(body,['email','role','previous'])
  if (!['admin','engineer','viewer','remove'].includes(body.role)) invalid()
  const member=await repo.findUser(mail(body.email))
  if (!member) fail(404,'user_not_found','کاربری با این ایمیل ثبت نشده است.')
  const members=await repo.members(id)
  const current=members.find(item=>item.id===member.id)?.role??null
  if (current!==body.previous) stale()
  if (current===body.role || (!current && body.role==='remove')) invalid()
  if (current==='admin' && members.filter(item=>item.role==='admin').length===1) {
    fail(409,'last_admin','پروژه باید حداقل یک مدیر داشته باشد.')
  }
  if (body.role==='remove') {
    await repo.removeMember(id,member.id)
    await repo.releaseOrgMember(project.orgId,member.id)
  } else {
    await repo.addOrgMember(project.orgId,member.id,'member')
    await repo.setMember(project.orgId,id,member.id,body.role)
  }
  await event(repo,user,'membership.changed',member.id,project,{from:current,to:body.role,name:member.name})
  return {ok:true,id:member.id}
}
export async function workspace(repo,user,id) {
  const project=await access(repo,user,id)
  const heads=await repo.heads(id)
  const records=heads.map(record=>({...record,context:contextOf(record,heads)}))
  return {project,records,members:await repo.members(id),audit:await repo.events(id)}
}
