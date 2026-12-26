import {accountAction,identify,summary} from './accounts.mjs'
import {manage,workspace} from './projects.mjs'
import {history,inspect,save} from './engineering.mjs'
import {demoSession} from './demo.mjs'
import {scenario} from './scenario.mjs'
import {access,fields,forbidden,missing} from './common.mjs'

export function api({local,demo,weather}) {
  return async function route({method,path,params,token,body}) {
    const post=method==='POST'
    const isDemo=token.startsWith('D')
    const db=isDemo?demo:local
    if (!post && path==='/demo') {
      if (token && !isDemo && await local.read(repo=>identify(repo,token,false))) forbidden()
      return demo.write(repo=>demoSession(repo,token))
    }
    if (!post && path==='/api/session') {
      return db.read(async repo=>{
        const user=await identify(repo,token,false)
        const result=await summary(repo,user,Boolean(user && isDemo))
        return user || !token ? {result} : {result,token:''}
      })
    }
    const account=/^\/api\/(login|register|password|profile|logout)$/.exec(path)
    if (post && account) {
      if (isDemo && account[1]!=='logout') forbidden()
      return db.write(repo=>accountAction(repo,account[1],body,token,isDemo))
    }
    const management=/^\/api\/(projects|organizations)(?:\/([^/]+)\/(rename|members))?$/.exec(path)
    if (post && management) {
      if (isDemo) forbidden()
      return db.write(async repo=>({result:await manage(repo,await identify(repo,token),...management.slice(1),body)}))
    }
    const sample=/^\/api\/projects\/([^/]+)\/scenario$/.exec(path)
    if (post && sample) {
      if (!isDemo) forbidden()
      fields(body,[])
      return db.write(async repo=>({result:await scenario(repo,await identify(repo,token),sample[1])}))
    }
    const climate=/^\/api\/projects\/([^/]+)\/weather$/.exec(path)
    if (post && climate && weather) {
      fields(body,['id','version','type'])
      const site=await db.read(async repo=>{
        await access(repo,await identify(repo,token),climate[1],'engineer')
        return (await repo.heads(climate[1])).find(row=>row.kind==='site' && row.id===body.id && row.version===body.version)
      })
      if (!site) missing()
      return {result:await weather.retrieve(site,body.type)}
    }
    const resource=/^\/api\/projects\/([^/]+)(?:\/(records)(?:\/([^/]+)(?:\/(review|verify|export|pdf))?)?)?$/.exec(path)
    if (!resource) missing()
    const [,pid,collection,rid,action]=resource
    if (post && collection && (!action || action==='review')) {
      return db.write(async repo=>({result:await save(repo,await identify(repo,token),pid,body,rid,action==='review',weather)}))
    }
    if (post || action==='review' || (collection && !rid)) missing()
    return db.read(async repo=>{
      const user=await identify(repo,token)
      if (!collection) return {result:{...await workspace(repo,user,pid),weatherConnected:weather?.enabled??false}}
      if (!action) return {result:await history(repo,user,pid,rid)}
      const result=await inspect(repo,user,pid,rid,params.get('version'),action==='pdf'?'pdf':action==='export')
      if (action==='pdf') return {pdf:result}
      return action==='export'?{file:result}:{result}
    })
  }
}
