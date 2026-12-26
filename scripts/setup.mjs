import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {localDir,demoDir,tables,migrations,assertVolume} from '../src/config.mjs'
import {openStore} from '../src/infra/store.mjs'
import {checkpoint} from '../src/infra/checkpoint.mjs'

assertVolume()
if (process.env.JARYAN_DATA_NAME) throw new Error('Setup provisions the default local and demo stores only. Unset JARYAN_DATA_NAME.')
for (const dir of [localDir,demoDir]) {
  if (existsSync(dir) && !existsSync(join(dir,checkpoint))) throw new Error('Existing incomplete store. Preserve and recover: '+dir)
  const db=await openStore({dir,tables,migrations})
  await db.close()
  console.log('Checked:',dir)
}
