import { PGlite } from '@electric-sql/pglite'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, realpath } from 'node:fs/promises'
import { basename, isAbsolute, join } from 'node:path'
import { checkpoint, checksum, lock, persist, unpack, verifiedBytes, writeExclusive } from './checkpoint.mjs'

async function loadMigrations(dir) {
  const files = (await readdir(dir)).filter(name => name.endsWith('.sql')).sort()
  if (!files.length) throw new Error('Missing SQL migrations.')
  return Promise.all(files.map(async (name, index) => {
    if (!/^\d{3}_[a-z0-9_]+\.sql$/.test(name) || Number(name.slice(0, 3)) !== index + 1) {
      throw new Error('Unexpected migration name or order: ' + name)
    }
    const sql = (await readFile(join(dir, name), 'utf8')).replaceAll('\r\n', '\n')
    return { id: name + ':' + checksum(sql), sql }
  }))
}

function tableName(name) {
  if (typeof name !== 'string' || !/^[a-z][a-z0-9_]*$/.test(name)) throw new Error('Invalid table name.')
  return 'public."' + name + '"'
}

async function checkSchema(tx, tables) {
  const { rows } = await tx.query("SELECT tablename FROM pg_tables WHERE schemaname='public'")
  const expected = new Set(tables)
  if (!tables.length || expected.size !== tables.length || rows.length !== tables.length ||
      !rows.every(row => expected.has(row.tablename))) {
    throw new Error('Checkpoint table manifest does not match the SQL schema.')
  }
  const sequences = await tx.query("SELECT sequencename FROM pg_sequences WHERE schemaname='public'")
  if (sequences.rows.length) throw new Error('Sequence-backed identifiers require a new checkpoint format.')
}

async function capture(tx, names) {
  const tables = []
  for (const name of names) {
    const sql = 'SELECT coalesce(json_agg(item::text),\'[]\'::json)::text AS items FROM ' + tableName(name) + ' AS item'
    const { rows } = await tx.query(sql)
    tables.push({ name, items: rows[0].items })
  }
  return tables
}

async function rebuild(tx, scripts, saved, tables, restoring) {
  const count = saved?.migrations.length ?? 0
  if (saved) {
    if (saved.migrations.some((id, index) => id !== scripts[index]?.id)) {
      throw new Error('Missing, reordered or modified historical migration. Restore the original migration files.')
    }
    for (const script of scripts.slice(0, count)) await tx.exec(script.sql)
    await checkSchema(tx, saved.tables.map(table => table.name))
    for (const { name, items } of saved.tables) {
      if (restoring && name === 'sessions') continue
      const target = tableName(name)
      const sql = 'INSERT INTO ' + target + ' SELECT (entry::' + target + ').* FROM json_array_elements_text($1::json) AS entries(entry)'
      await tx.query(sql, [items])
    }
  }
  for (const script of scripts.slice(count)) await tx.exec(script.sql)
  await checkSchema(tx, tables)
}

function unavailable(cause) {
  return Object.assign(new Error('ذخیره‌سازی در دسترس نیست؛ بازیابی پایگاه داده لازم است.', { cause }), {
    status: 503, code: 'STORAGE_UNAVAILABLE',
  })
}

function connect(db, release, dir, scope, tables, migrations, saved) {
  let head = saved.hash
  let generation = saved.generation
  let tail = Promise.resolve()
  let closing
  let failure
  const path = join(dir, checkpoint)

  function enqueue(operation) {
    if (closing) return Promise.reject(unavailable())
    const next = tail.then(async () => {
      if (failure) throw unavailable(failure)
      try {
        await verifiedBytes(path, head, scope)
      } catch (cause) {
        failure = cause
        throw unavailable(cause)
      }
      return operation()
    })
    tail = next.catch(() => {})
    return next
  }

  function read(fn) {
    return enqueue(() => db.transaction(async tx => {
      await tx.exec('SET TRANSACTION READ ONLY')
      return fn(tx)
    }))
  }

  function write(fn) {
    return enqueue(async () => {
      const result = await db.transaction(async tx => {
        const value = await fn(tx)
        return { value, snapshot: await capture(tx, tables) }
      })
      try {
        head = await persist(dir, { scope, generation: ++generation, migrations, tables: result.snapshot }, head)
      } catch (cause) {
        failure = cause
        throw unavailable(cause)
      }
      return result.value
    })
  }

  function close() {
    closing ??= tail.then(() => db.close()).finally(release)
    return closing
  }

  function backup(destination) {
    return enqueue(async () => {
      await writeExclusive(destination, await verifiedBytes(path, head, scope))
      return { path: destination, hash: head, generation }
    })
  }

  return { read, write, backup, close, healthy: () => !closing && !failure && !db.closed && existsSync(path) }
}

async function start({ dir, migrations, tables }, source) {
  if (!isAbsolute(dir) || !isAbsolute(migrations)) throw new Error('Store paths must be absolute.')
  const scope = basename(dir).toLowerCase() === 'demo' ? 'demo' : 'local'
  const scripts = await loadMigrations(migrations)
  const ids = scripts.map(script => script.id)
  const restoring = source !== undefined
  let saved = restoring ? unpack(await readFile(source), scope) : null
  await mkdir(dir, { recursive: !restoring })
  const release = await lock(await realpath(dir))
  let db
  try {
    const files = (await readdir(dir)).filter(file => file !== 'writer.sock')
    if (files.length && (restoring || files.length !== 1 || files[0] !== checkpoint)) {
      throw new Error('Incomplete or unexpected database files. Preserve the directory and restore into a fresh database.')
    }
    if (files.length) saved = unpack(await readFile(join(dir, checkpoint)), scope)
    db = await PGlite.create()
    await db.exec("SET TIME ZONE 'UTC'; SET DateStyle = 'ISO, YMD'")
    await db.transaction(tx => rebuild(tx, scripts, saved, tables, restoring))
    if (!saved || restoring || saved.migrations.length !== scripts.length) {
      const data = await capture(db, tables)
      const generation = (saved?.generation ?? 0) + 1
      const hash = await persist(dir, { scope, generation, migrations: ids, tables: data }, restoring ? null : saved?.hash)
      saved = { hash, generation }
    }
    return connect(db, release, dir, scope, tables, ids, saved)
  } catch (error) {
    try { await db?.close() } finally { await release() }
    throw error
  }
}

export const openStore = options => start(options)
export async function restoreStore(options) {
  if (!isAbsolute(options.source)) throw new Error('Restore requires an absolute backup path.')
  const store = await start(options, options.source)
  await store.close()
}
