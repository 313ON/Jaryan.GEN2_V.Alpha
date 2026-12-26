import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFile, readdir, writeFile, mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {root,source,version,assertVolume} from '../src/config.mjs'
import {assets} from '../src/http/assets.mjs'

assertVolume()
const loaded=await assets()
for (const path of ['/','/style.css','/app.js','/icons.svg','/dome.svg','/brand.svg']) {
  if (!loaded.get(path)?.bytes.length) throw Error('Missing browser asset: '+path)
}

async function inventory(folder) {
  const paths=[]
  for (const item of await readdir(join(source,folder),{withFileTypes:true})) {
    const path=folder+'/'+item.name
    if (item.isDirectory()) paths.push(...await inventory(path))
    else if (item.isFile()) paths.push(path)
    else throw Error('Unexpected filesystem link '+path)
  }
  return paths
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const lock=JSON.parse(await readFile(join(source,'package-lock.json'),'utf8'))
if (version!==lock.version) throw Error('Package and runtime versions differ.')
const files=['README.md','.npmrc','package.json','package-lock.json']
for (const directory of ['src','scripts','public','test','docs']) files.push(...await inventory(directory))
for (const path of files.filter(item=>/\.(mjs|js)$/.test(item))) {
  execFileSync(process.execPath,['--check',join(source,path)],{windowsHide:true})
}

for (const [name,expected] of Object.entries(lock.packages[''].dependencies)) {
  const directory='node_modules/'+name
  const actual=JSON.parse(await readFile(join(source,directory,'package.json'),'utf8'))
  if (expected!==actual.version) throw Error('Dependency drift: '+name)
  files.push(directory+'/package.json',directory+'/LICENSE')
}
files.push(...await inventory('node_modules/@electric-sql/pglite/dist'))
files.push('node_modules/lucide-static/sprite.svg')
for (const language of ['latin','arabic']) files.push('node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-'+language+'-wght-normal.woff2')
files.sort()
const hashes={}
for (const path of files) hashes[path]=hash(await readFile(join(source,path)))
const fingerprint=hash(JSON.stringify(hashes))
const builtAt=new Date().toISOString()
const folder=join(root,'06_RELEASES',version+'-'+builtAt.replaceAll(':','-'))
await mkdir(folder)
const archive='Jaryan.Gen2-'+version+'.zip'
const archivePath=join(folder,archive)
const list=join(folder,'contents.txt')
await writeFile(list,files.join('\n')+'\n',{flag:'wx'})
const options={cwd:source,windowsHide:true,maxBuffer:16*1024*1024}
execFileSync('tar.exe',['-a','-cf',archivePath,'-T',list],options)
const entries=execFileSync('tar.exe',['-tf',archivePath],options).toString().trim().split(/\r?\n/).sort()
if (JSON.stringify(entries)!==JSON.stringify(files)) throw Error('Release archive manifest mismatch')
const manifest={version,builtAt,platform:'Windows x64',node:process.version,dependencies:lock.packages[''].dependencies,
  archive,archiveSha256:hash(await readFile(archivePath)),fingerprint,files:hashes}
await writeFile(join(folder,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'})
console.log(archivePath,'\nFiles:',entries.length,'\nSHA-256:',manifest.archiveSha256)
