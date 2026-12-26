import {readFile,readdir} from 'node:fs/promises'
import {join,extname} from 'node:path'
import {source} from '../config.mjs'

const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2'}
export async function assets() {
  const files=new Map()
  const add=async (url,path)=>files.set(url,{type:types[extname(path)],bytes:await readFile(path)})
  const directory=join(source,'public')
  for (const name of await readdir(directory)) {
    if (Object.hasOwn(types,extname(name))) await add('/'+name,join(directory,name))
  }
  files.set('/',files.get('/index.html'))
  for (const name of ['geometry','spatial','schedule','thermal','briefing','impact']) {
    await add('/src/domain/'+name+'.js',join(source,'src/domain',name+'.js'))
  }
  for (const alphabet of ['arabic','latin']) {
    await add('/fonts/'+alphabet+'.woff2',join(source,'node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-'+alphabet+'-wght-normal.woff2'))
  }
  await add('/icons.svg',join(source,'node_modules/lucide-static/sprite.svg'))
  return files
}
