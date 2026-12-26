import {randomBytes,randomUUID,scrypt,timingSafeEqual,createHash} from 'node:crypto'
import {promisify} from 'node:util'
import {event,fail,invalid,line,mail,fields} from './common.mjs'
import {addOrganization,addProject} from './projects.mjs'

const deriveKey=promisify(scrypt)
const tokenHash=token=>createHash('sha256').update(token).digest('hex')
async function credential(password,salt=randomBytes(16).toString('hex')) {
  if (typeof password!=='string' || password.length<12 || password.length>256 || !password.trim()) invalid('طول رمز عبور باید بین ۱۲ تا ۲۵۶ نویسه باشد.')
  const key=await deriveKey(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})
  return salt+':'+key.toString('hex')
}
async function authenticate(repo,email,password) {
  const account=await repo.findUser(mail(email))
  const hash=await credential(password,account?.credential.split(':')[0])
  if (!account || !timingSafeEqual(Buffer.from(hash),Buffer.from(account.credential))) {
    fail(401,'credentials','ایمیل یا رمز عبور نادرست است.')
  }
  return {id:account.id,name:account.name,email:account.email}
}
export async function identify(repo,token,required=true) {
  const user=token?await repo.session(tokenHash(token)):null
  if (!user && required) fail(401,'session','برای ادامه وارد حساب خود شوید.')
  return user
}
export async function summary(repo,user,demo) {
  return {user,organizations:user?await repo.organizations(user.id):[],projects:user?await repo.projects(user.id):[],demo}
}
export async function register(repo,body) {
  fields(body,['email','name','password','organization','project'])
  const user={id:randomUUID(),name:line(body.name),email:mail(body.email)}
  const hash=await credential(body.password)
  if (await repo.findUser(user.email)) fail(409,'email_taken','این ایمیل قبلاً ثبت شده است.')
  await repo.addUser(user,hash)
  const orgId=await addOrganization(repo,user,body.organization)
  const pid=await addProject(repo,user,orgId,body.project)
  return {user,pid}
}
export async function issue(repo,user,oldToken,demo) {
  const token=(demo?'D':'L')+randomBytes(32).toString('hex')
  await repo.endSession(tokenHash(oldToken))
  await repo.beginSession(tokenHash(token),user.id)
  await event(repo,user,'login',user.id)
  return {token,result:await summary(repo,user,demo)}
}
export async function accountAction(repo,action,body,token,demo) {
  if (action==='logout') {
    const user=await identify(repo,token,false)
    await repo.endSession(tokenHash(token))
    if (user) await event(repo,user,'logout',user.id)
    return {token:'',result:await summary(repo,null,false)}
  }
  if (action==='login') {
    fields(body,['email','password'])
    return issue(repo,await authenticate(repo,body.email,body.password),token,false)
  }
  if (action==='register') return issue(repo,(await register(repo,body)).user,token,false)
  const user=await identify(repo,token)
  if (action==='password') {
    fields(body,['currentPassword','password'])
    await authenticate(repo,user.email,body.currentPassword)
    await repo.changePassword(user.id,await credential(body.password))
    await repo.endSessions(user.id)
    await event(repo,user,'password.changed',user.id)
    return issue(repo,user,token,false)
  }
  fields(body,['name'])
  const name=line(body.name)
  await repo.changeName(user.id,name)
  await event(repo,user,'profile.renamed',user.id,{}, {from:user.name,to:name})
  return {result:{ok:true,id:user.id}}
}
