import { dirname, join } from 'node:path'
import { lstat } from 'node:fs/promises'
import { assertVolume, backupDir, localDir, migrations, tables } from '../src/config.mjs'
import { restoreStore } from '../src/infra/store.mjs'

async function restore(args) {
  const [file, name] = args
  if (args.length !== 2 || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*\.jaryan$/.test(file) ||
      !/^[a-z][a-z0-9_-]{0,48}$/.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)$/.test(name)) {
    throw new Error('Usage: node scripts/restore.mjs <backup-filename> <fresh-directory-name>')
  }
  assertVolume()
  const source = join(backupDir, file)
  if (!(await lstat(source)).isFile()) throw new Error('The backup must be a regular file.')
  const dir = join(dirname(localDir), name)
  await restoreStore({ dir, migrations, tables, source })
  console.log('Restored and validated:', dir, '\nSessions were excluded. Sign in again.')
  if (name !== 'demo') console.log('Select the recovered database before startup: $env:JARYAN_DATA_NAME = \'' + name + '\'')
}

restore(process.argv.slice(2)).catch(error => {
  console.error('Restore failed:', error.message)
  process.exitCode = 1
})
