import {accountAction,identify,summary} from './accounts.mjs'
import {manage,workspace} from './projects.mjs'
import {history,inspect,save} from './engineering.mjs'
import {demoSession} from './demo.mjs'
import {forbidden,missing} from './common.mjs'

export function api({local,demo}) {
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
    const resource=/^\/api\/projects\/([^/]+)(?:\/(records)(?:\/([^/]+)(?:\/(review|verify|export))?)?)?$/.exec(path)
    if (!resource) missing()
    const [,pid,collection,rid,action]=resource
    if (post && collection && (!action || action==='review')) {
      return db.write(async repo=>({result:await save(repo,await identify(repo,token),pid,body,rid,action==='review')}))
    }
    if (post || action==='review' || (collection && !rid)) missing()
    return db.read(async repo=>{
      const user=await identify(repo,token)
      if (!collection) return {result:await workspace(repo,user,pid)}
      if (!action) return {result:await history(repo,user,pid,rid)}
      const result=await inspect(repo,user,pid,rid,params.get('version'),action==='export')
      return action==='export'?{file:result}:{result}
    })
  }
}
