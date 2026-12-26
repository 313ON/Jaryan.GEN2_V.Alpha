import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {unitOfWork} from '../infra/repository.mjs'
import {assertPersistencePort} from '../application/persistence.mjs'
import {api} from '../application/service.mjs'
import {fail,forbidden,missing} from '../application/common.mjs'
import {version} from '../config.mjs'
import {assets} from './assets.mjs'
import {weatherAdapter} from '../infra/weather.mjs'

function send(response,status,result) {
  response.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  response.end(JSON.stringify(result))
}

async function payload(request) {
  if (request.headers['content-type']?.split(';')[0]!=='application/json') fail(415,'type','تنها درخواست JSON پذیرفته می‌شود.')
  const buffers=[]
  let size=0
  for await (const chunk of request) {
    size+=chunk.length
    if (size>256*1024) fail(413,'size','اندازهٔ درخواست بیش از حد مجاز است.')
    buffers.push(chunk)
  }
  try {
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(buffers)),(key,value)=>{
      if ((typeof value==='number' && !Number.isFinite(value)) || (typeof value==='string' && (!value.isWellFormed() || value.includes('\0')))) throw Error()
      return value
    })
    if (!data || typeof data!=='object' || Array.isArray(data)) throw Error()
    return data
  } catch { fail(400,'json','بدنهٔ درخواست معتبر نیست.') }
}

export async function createApp({local,demo,log=()=>{},weather=weatherAdapter()}) {
  const files=await assets()
  const route=api({local:assertPersistencePort(unitOfWork(local)),demo:assertPersistencePort(unitOfWork(demo)),weather})
  let attempts=[]
  return createServer({requestTimeout:20000,headersTimeout:10000},async (request,response)=>{
    const requestId=randomUUID()
    const method=request.method
    const {host,origin,cookie}=request.headers
    const token=/(?:^|;\s*)jaryan=([LD][a-f0-9]{64})(?:;|$)/.exec(cookie??'')?.[1]??''
    const started=Date.now()
    let path=''
    response.setHeader('X-Request-ID',requestId)
    response.setHeader('X-Content-Type-Options','nosniff')
    response.setHeader('Referrer-Policy','no-referrer')
    response.setHeader('Cross-Origin-Resource-Policy','same-origin')
    response.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    response.setHeader('Cache-Control','no-store')
    try {
      const expected='127.0.0.1:'+request.socket.localPort
      if (host!==expected || (origin && origin!=='http://'+expected)) forbidden()
      if (method!=='GET' && method!=='POST') fail(405,'method','روش درخواست پشتیبانی نمی‌شود.')
      if (request.headers['sec-fetch-site']==='cross-site' || (method==='POST' && !origin)) forbidden()
      const url=new URL(request.url,'http://'+expected)
      path=url.pathname
      const file=files.get(path)
      if (method==='GET' && file) {
        response.writeHead(200,{'Content-Type':file.type,'Cache-Control':path.endsWith('.woff2')||path==='/icons.svg'?'private,max-age=86400':'no-cache'})
        return response.end(file.bytes)
      }
      if (path==='/health' && method==='GET') {
        const store=token.startsWith('D')?demo:local
        const ok=store.healthy() && await store.read(tx=>tx.query('SELECT 1').then(()=>true)).catch(()=>false)
        return send(response,ok?200:503,{status:ok?'ok':'degraded',database:'PostgreSQL · PGlite',version,mode:store===demo?'demo':'local'})
      }
      if (path!=='/demo' && !path.startsWith('/api/')) missing()
      if (['/api/register','/api/login','/api/password','/demo'].includes(path)) {
        attempts=attempts.filter(at=>Date.now()-at<60000)
        if (attempts.length>=30) fail(429,'rate_limit','تعداد تلاش‌ها زیاد است؛ یک دقیقه دیگر تلاش کنید.')
        attempts.push(Date.now())
      }
      const body=method==='POST'?await payload(request):{}
      const output=await route({path,method,params:url.searchParams,token,body})
      if (output.token!==undefined) response.setHeader('Set-Cookie','jaryan='+output.token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(output.token?28800:0))
      if (path==='/demo') {
        response.writeHead(303,{Location:'/'})
        return response.end()
      }
      if (output.file) {
        response.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="'+output.file.filename+'"'})
        return response.end(output.file.content)
      }
      if (output.pdf) {
        const {renderPdf}=await import('../infra/pdf.mjs')
        const pdf=await renderPdf(output.pdf)
        const name=output.pdf.code+'-v'+output.pdf.version+'.pdf'
        response.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="'+name+'"'})
        return response.end(pdf)
      }
      send(response,200,output.result)
    } catch (error) {
      if (error.code==='23505') return send(response,409,{code:'conflict',error:'این نام یا شناسه قبلاً ثبت شده است.'})
      if (Number.isInteger(error.status) && error.status>=400 && error.status<=599) return send(response,error.status,{code:error.code,error:error.message})
      log({requestId,error:error.name,code:error.code??'internal',location:error.stack?.split('\n').find(line=>line.includes('/src/'))})
      send(response,500,{code:'internal',error:'خطای داخلی سرویس؛ شناسه پیگیری: '+requestId})
    } finally {
      log({requestId,method,path:path.startsWith('/api/')?path.replace(/[a-f0-9-]{36}/g,':id').slice(0,96):'public',status:response.statusCode,ms:Date.now()-started})
    }
  })
}
