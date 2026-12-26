import { basename, join } from 'node:path'
import { realpath, readdir, readFile } from 'node:fs/promises'
import { assertVolume, backupDir, demoDir, localDir } from '../src/config.mjs'
import { checkpoint, lock, unpack, writeExclusive } from '../src/infra/checkpoint.mjs'

async function backup(args) {
  if (args.length > 1 || (args.length && args[0] !== '--demo')) throw new Error('Usage: node scripts/backup.mjs [--demo]')
  assertVolume()
  const dir = args.length ? demoDir : localDir
  const release = await lock(await realpath(dir))
  try {
    const files = await readdir(dir)
    if (files.includes(checkpoint + '.pending')) throw new Error('Interrupted write. Preserve both checkpoint files before recovery.')
    const bytes = await readFile(join(dir, checkpoint))
    const saved = unpack(bytes, args.length ? 'demo' : 'local')
    const filename = basename(dir) + '-' + new Date().toISOString().replaceAll(':', '-') + '.jaryan'
    const destination = join(backupDir, filename)
    await writeExclusive(destination, bytes)
    console.log('Backup:', destination, '\nGeneration:', saved.generation, '\nPayload SHA-256:', saved.hash)
  } finally {
    await release()
  }
}

backup(process.argv.slice(2)).catch(error => {
  console.error('Backup failed:', error.message)
  process.exitCode = 1
})
