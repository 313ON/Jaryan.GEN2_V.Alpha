import {execFileSync} from 'node:child_process'
import {existsSync, statfsSync, realpathSync} from 'node:fs'
import {resolve, join, parse} from 'node:path'
import {fileURLToPath} from 'node:url'

export const source = fileURLToPath(new URL('../', import.meta.url))
export const root = resolve(source, '..')
export const migrations = join(source,'src','infra','migrations')
export const tables = ['users','sessions','organizations','org_members','projects','project_members','artifacts','revisions','edges','audit']
const selected = process.env.JARYAN_DATA_NAME ?? 'local'
if (!/^[a-z][a-z0-9_-]{0,48}$/.test(selected) || /^(demo|con|prn|aux|nul|com\d|lpt\d)$/.test(selected)) {
  throw new Error('Invalid JARYAN_DATA_NAME; choose a non-demo database directory.')
}
export const localDir = join(root,'03_DATABASES',selected)
export const demoDir = join(root,'03_DATABASES','demo')
export const backupDir = join(root,'07_BACKUPS')
export const runtime = join(root,'02_RUNTIME')
export const version = '0.1.0'
export const port = 4317
export const volumeId = 'c6709007-c26d-4eea-adff-ce4582dd8458'
export const controlPipe = '\\\\.\\pipe\\jaryan-control-'+volumeId

export function assertVolume() {
  if (process.platform !== 'win32' || !existsSync(root)) throw new Error('Reconnect the enrolled Windows workspace drive.')
  const volume = execFileSync('mountvol.exe',[parse(root).root,'/L'],{encoding:'utf8',windowsHide:true,timeout:10000})
  if (!volume.toLowerCase().includes('{'+volumeId+'}')) throw new Error('Wrong volume. Reconnect the enrolled SSD. Do not initialize a replacement database.')
  for (const path of [runtime,backupDir,join(root,'03_DATABASES'),localDir,demoDir]) {
    if (existsSync(path) && realpathSync.native(path).toLowerCase() !== path.toLowerCase()) throw new Error('Workspace directory redirected: '+path)
  }
  const info = statfsSync(root)
  if (info.bavail*info.bsize < 512*1024*1024) throw new Error('Free at least 512 MiB on the enrolled drive before starting.')
}
