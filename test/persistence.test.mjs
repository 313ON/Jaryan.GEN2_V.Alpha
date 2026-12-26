import test from 'node:test'
import assert from 'node:assert/strict'
import {assertPersistencePort} from '../src/application/persistence.mjs'
import {repository,unitOfWork} from '../src/infra/repository.mjs'
import {createPostgresStore} from '../src/infra/postgres.mjs'

function fakePool() {
  const queries=[]
  let ended=false
  const client={
    async query(sql,params=[]) { queries.push({sql,params}); return {rows:[]} },
    release(error) { queries.push({releaseError:Boolean(error)}) }
  }
  return {
    queries,
    get ended() { return ended },
    async connect() { return client },
    async query(sql) { queries.push({sql,pool:true}); return {rows:[{ok:1}]} },
    async end() { ended=true }
  }
}

test('application persistence port checks unit-of-work and repository contracts',async()=>{
  const store=fakePool()
  const port=assertPersistencePort(unitOfWork(createPostgresStore(store)))
  assert.equal(await port.read(repo=>typeof repo.timeline),'function')
  assert.equal(await port.write(repo=>typeof repo.lockProject),'function')
  assert.equal(await port.healthy(),true)
  assert.throws(()=>assertPersistencePort({read(){},write(){}}),/healthy/)
  assert.throws(()=>assertPersistencePort({read(work){return work({})},write(){},healthy(){}}).read(()=>{}),/findUser/)
})

test('PostgreSQL adapter uses repeatable read for readers and durable read-committed writes',async()=>{
  const pool=fakePool()
  const store=createPostgresStore(pool)
  await store.read(tx=>tx.query('SELECT 1'))
  await store.write(tx=>tx.exec('UPDATE example SET value=1'))
  assert.deepEqual(pool.queries.map(item=>item.sql).filter(Boolean),[
    'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY','SELECT 1','COMMIT',
    'BEGIN ISOLATION LEVEL READ COMMITTED','SET LOCAL synchronous_commit = on','UPDATE example SET value=1','COMMIT'
  ])
  assert.equal(pool.queries.filter(item=>'releaseError' in item).length,2)
})

test('PostgreSQL adapter rolls back failed work and releases a damaged connection',async()=>{
  const pool=fakePool()
  const original=pool.connect
  pool.connect=async()=>{
    const client=await original.call(pool)
    const query=client.query
    client.query=async(sql,...args)=>{
      if (sql==='ROLLBACK') throw new Error('connection lost')
      return query.call(client,sql,...args)
    }
    return client
  }
  const store=createPostgresStore(pool)
  await assert.rejects(store.write(()=>{throw new Error('write failed')}),error=>error.message==='write failed' && error.rollbackError?.message==='connection lost')
  assert.equal(pool.queries.at(-1).releaseError,true)
  await store.close()
  assert.equal(pool.ended,true)
  assert.equal(await store.healthy(),false)
})

test('repository project and organization locks target their stable identity rows',async()=>{
  const queries=[]
  const repo=repository({query:async(sql,params)=>{queries.push({sql,params});return {rows:[]}}})
  await repo.lockOrganization('org')
  await repo.lockProject('project')
  assert.deepEqual(queries,[
    {sql:'SELECT id FROM organizations WHERE id=$1 FOR UPDATE',params:['org']},
    {sql:'SELECT id FROM projects WHERE id=$1 FOR UPDATE',params:['project']}
  ])
})
