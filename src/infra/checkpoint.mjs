import { createHash } from 'node:crypto'
import { open, readFile, rename } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'

export const checksum = value => createHash('sha256').update(value).digest('hex')
export const checkpoint = 'checkpoint.jaryan'
const format = 'jaryan-logical-v1'

export async function lock(dir) {
  const key = checksum(process.platform === 'win32' ? dir.toLowerCase() : dir)
  const address = process.platform === 'win32'
    ? '\\\\.\\pipe\\jaryan-' + key
    : process.platform === 'linux' ? '\0jaryan-' + key : join(dir, 'writer.sock')
  const server = createServer(socket => socket.destroy())
  await new Promise((resolve, reject) => {
    server.once('error', cause => reject(new Error('Cannot acquire exclusive database lock. Stop other Jaryan processes first.', { cause })))
    server.listen({ path: address, exclusive: true }, resolve)
  })
  server.unref()
  return () => new Promise(resolve => server.close(resolve))
}

export function unpack(bytes, scope) {
  const payload = bytes.subarray(65)
  const hash = checksum(payload)
  if (bytes[64] !== 10 || bytes.toString('utf8', 0, 64) !== hash) {
    throw new Error('Checkpoint checksum mismatch. Preserve the directory and restore a verified backup.')
  }
  const parsed = JSON.parse(payload.toString('utf8'))
  if (parsed.format !== format || parsed.scope !== scope ||
      !Number.isSafeInteger(parsed.generation) || parsed.generation < 1 ||
      !Array.isArray(parsed.migrations) || !parsed.migrations.length ||
      !Array.isArray(parsed.tables) || !parsed.tables.length) {
    throw new Error('Incompatible checkpoint format or data scope.')
  }
  return { ...parsed, hash }
}

export async function writeExclusive(path, bytes) {
  const file = await open(path, 'wx', 0o600)
  try {
    await file.writeFile(bytes)
    await file.sync()
  } finally {
    await file.close()
  }
  if (!(await readFile(path)).equals(bytes)) throw new Error('Checkpoint verification after write failed.')
}

export async function verifiedBytes(path, expected, scope) {
  const bytes = await readFile(path)
  const saved = unpack(bytes, scope)
  if (saved.hash !== expected) throw new Error('Store changed on disk. Recovery required.')
  return bytes
}

export async function persist(dir, data, expected) {
  const path = join(dir, checkpoint)
  const pending = path + '.pending'
  const payload = JSON.stringify({ format, ...data })
  const hash = checksum(payload)
  await writeExclusive(pending, Buffer.from(hash + '\n' + payload))
  if (expected) await verifiedBytes(path, expected, data.scope)
  await rename(pending, path)
  if (process.platform !== 'win32') {
    const handle = await open(dir, 'r')
    try { await handle.sync() } finally { await handle.close() }
  }
  await verifiedBytes(path, hash, data.scope)
  return hash
}
