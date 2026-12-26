import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import { root } from '../src/config.mjs'
import { openStore, restoreStore } from '../src/infra/store.mjs'
import { checkpoint } from '../src/infra/checkpoint.mjs'

async function fixture() {
  const workspace = await mkdtemp(join(root, '04_TESTS', 'store-'))
  const dir = join(workspace, 'local')
  const migrations = join(workspace, 'migrations')
  await mkdir(migrations)
  await writeFile(join(migrations, '001_initial.sql'), [
    'CREATE TABLE items (id int primary key, title text, d jsonb, created_at timestamptz DEFAULT now());',
    'CREATE TABLE sessions (ref int REFERENCES items);',
  ].join('\n'))
  return { dir, migrations, tables: ['items', 'sessions'] }
}

const countItems = store => store.read(async tx => (await tx.query('SELECT count(*)::int AS n FROM items')).rows[0].n)

test('Exclusive writer, read-only queries, rollback, serialized writes and exact restart', async () => {
  const options = await fixture()
  const store = await openStore(options)
  const title = 'شناسه، "object"\\\ntext'
  const json = '{"value":12345678901234567890.1234,"s":"داده","items":[null,true]}'
  let saved
  try {
    await assert.rejects(openStore(options), /lock/)
    await assert.rejects(store.read(tx => tx.exec('INSERT INTO items(id) VALUES (42)')), /read-only/)
    await assert.rejects(store.write(async tx => {
      await tx.exec('INSERT INTO items(id) VALUES (1)')
      throw new Error('rollback')
    }), /rollback/)
    assert.equal(await countItems(store), 0)
    await Promise.all(Array.from({ length: 3 }, () => store.write(async tx => {
      const result = await tx.query('SELECT count(*)::int AS n FROM items')
      await tx.query('INSERT INTO items(id,title,d) VALUES ($1,$2,$3)', [result.rows[0].n, title, json])
    })))
    saved = await store.read(async tx => (await tx.query('SELECT item::text AS row FROM items item ORDER BY id')).rows)
    assert.equal(saved.length, 3)
    assert.ok(saved[0].row.includes('12345678901234567890.1234'))
  } finally {
    await store.close()
  }
  assert.equal(store.healthy(), false)
  const reopened = await openStore(options)
  try {
    const result = await reopened.read(tx => tx.query('SELECT item::text AS row FROM items item ORDER BY id'))
    assert.deepEqual(result.rows, saved)
  } finally {
    await reopened.close()
  }
})

test('Interrupted write fails closed, backup restores only to a fresh target and revokes sessions', async () => {
  const options = await fixture()
  const source = join(options.migrations, 'snapshot.jaryan')
  const store = await openStore(options)
  try {
    await store.write(tx => tx.exec('INSERT INTO items(id) VALUES (1); INSERT INTO sessions VALUES (1)'))
    await store.backup(source)
    await assert.rejects(store.backup(source), { code: 'EEXIST' })
    await writeFile(join(options.dir, checkpoint + '.pending'), 'partial write', { flag: 'wx' })
    await assert.rejects(store.write(tx => tx.exec('INSERT INTO items(id) VALUES (2)')), { status: 503 })
    assert.equal(store.healthy(), false)
    await assert.rejects(countItems(store), { status: 503 })
  } finally {
    await store.close()
  }
  await assert.rejects(openStore(options), /Incomplete/)
  await assert.rejects(restoreStore({ ...options, source }), { code: 'EEXIST' })
  await assert.rejects(restoreStore({ ...options, dir: join(options.migrations, 'demo'), source }), /scope/)
  const restored = { ...options, dir: join(options.migrations, 'restored') }
  await restoreStore({ ...restored, source })
  const recovered = await openStore(restored)
  try {
    assert.equal(await countItems(recovered), 1)
    assert.deepEqual((await recovered.read(tx => tx.query('SELECT * FROM sessions'))).rows, [])
  } finally {
    await recovered.close()
  }
  await appendFile(source, '!')
  await assert.rejects(restoreStore({ ...options, dir: join(options.migrations, 'corrupt'), source }), /checksum/)
})

test('Schema upgrades start from previous rows; changed migration and invalid checkpoint never overwrite state', async () => {
  const options = await fixture()
  const store = await openStore(options)
  try {
    await store.write(tx => tx.exec('INSERT INTO items(id) VALUES (45)'))
  } finally {
    await store.close()
  }
  const migration = join(options.migrations, '002_add_detail.sql')
  await writeFile(migration, 'ALTER TABLE items ADD COLUMN note text DEFAULT \'initial\';')
  const upgraded = await openStore(options)
  try {
    assert.deepEqual((await upgraded.read(tx => tx.query('SELECT id,note FROM items'))).rows, [{ id: 45, note: 'initial' }])
  } finally {
    await upgraded.close()
  }
  const path = join(options.dir, checkpoint)
  const prior = await readFile(path)
  await appendFile(migration, ' SELECT 1;')
  await assert.rejects(openStore(options), /migration/)
  assert.deepEqual(await readFile(path), prior)
  await appendFile(path, 'x')
  await assert.rejects(openStore(options), /checksum/)
})
