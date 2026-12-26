import {appendFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {assertVolume,localDir,demoDir,migrations,tables,runtime,port,controlPipe} from './config.mjs'
import {openStore} from './infra/store.mjs'
import {checkpoint} from './infra/checkpoint.mjs'
import {createApp} from './http/server.mjs'

function log(fields) {
  const now=new Date().toISOString()
  const file=join(runtime,'service-'+now.slice(0,10)+'.jsonl')
  try { appendFileSync(file,JSON.stringify({at:now,...fields})+'\n') }
  catch { console.error('Unable to write local diagnostics. Check the enrolled drive.') }
}
const databases=[]
let http,control,closing
async function stop() {
  if (closing) return closing
  closing=(async ()=>{
    control?.close()
    if (http?.listening) await new Promise(resolve=>http.close(resolve))
    const results=await Promise.allSettled(databases.map(db=>db.close()))
    if (results.some(item=>item.status==='rejected')) throw Error('Check database recovery before restarting.')
    log({event:'stopped'})
    console.log('Jaryan stopped.')
  })()
  return closing
}

try {
  assertVolume()
  for (const dir of [localDir,demoDir]) {
    if (!existsSync(join(dir,checkpoint))) throw new Error('Checkpoint missing at '+dir+'. For first use only run npm run setup. Otherwise restore a verified backup.')
    databases.push(await openStore({dir,migrations,tables}))
  }
  http=await createApp({local:databases[0],demo:databases[1],log})
  control=createServer(socket=>{
    socket.setTimeout(3000,()=>socket.destroy())
    socket.once('data',async data=>{
      if (data.toString()!=='shutdown') return socket.destroy()
      try { await stop(); socket.end('stopped') }
      catch { socket.end('error'); process.exitCode=1 }
    })
  })
  control.listen(controlPipe)
  await once(control,'listening')
  http.listen(port,'127.0.0.1')
  await once(http,'listening')
  for (const signal of ['SIGINT','SIGTERM','SIGBREAK']) process.once(signal,()=>void stop())
  log({event:'listening',port})
  console.log('Jaryan: http://127.0.0.1:'+port)
} catch (error) {
  console.error('Startup failed:',error.message)
  await stop()
  process.exitCode=1
}
