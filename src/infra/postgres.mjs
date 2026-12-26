function transactionError(error, rollbackError) {
  if (rollbackError) Object.defineProperty(error, 'rollbackError', {value: rollbackError, enumerable: false})
  return error
}

export function createPostgresStore(pool) {
  if (typeof pool?.connect !== 'function' || typeof pool?.end !== 'function' || typeof pool?.query !== 'function') {
    throw new TypeError('A node-postgres compatible Pool is required.')
  }

  let closing
  async function transact(mode, work) {
    if (closing) throw new Error('PostgreSQL store is closing.')
    if (typeof work !== 'function') throw new TypeError('Transaction work must be a function.')
    const client = await pool.connect()
    let rollbackError
    try {
      if (mode === 'read') await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
      else {
        await client.query('BEGIN ISOLATION LEVEL READ COMMITTED')
        await client.query('SET LOCAL synchronous_commit = on')
      }
      const tx = Object.freeze({
        query: (sql, params = []) => client.query(sql, params),
        exec: sql => client.query(sql)
      })
      const value = await work(tx)
      await client.query('COMMIT')
      return value
    } catch (error) {
      try { await client.query('ROLLBACK') } catch (cause) { rollbackError = cause }
      throw transactionError(error, rollbackError)
    } finally {
      client.release(rollbackError)
    }
  }

  return Object.freeze({
    read: work => transact('read', work),
    write: work => transact('write', work),
    async healthy() {
      if (closing) return false
      try { await pool.query('SELECT 1'); return true } catch { return false }
    },
    close() { closing ??= Promise.resolve().then(() => pool.end()); return closing }
  })
}
