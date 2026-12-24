import pg from 'pg';

export type Pool = pg.Pool;
export type Transaction = pg.PoolClient;
/** Anything that runs a query: the pool or an open transaction. */
export type Db = Pick<pg.Pool, 'query'> | Pick<pg.PoolClient, 'query'>;

export function createPool(databaseUrl: string, options: pg.PoolConfig = {}): Pool {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 20, ...options });
  // Without a listener, a lost idle connection would stop the process.
  pool.on('error', (error) => console.error('Idle database connection lost:', error.message));
  return pool;
}

export async function withTransaction<T>(pool: Pool, run: (tx: Transaction) => Promise<T>): Promise<T> {
  const tx = await pool.connect();
  let broken: Error | undefined;
  try {
    await tx.query('BEGIN');
    const result = await run(tx);
    await tx.query('COMMIT');
    return result;
  } catch (error) {
    await tx.query('ROLLBACK').catch((rollbackError: Error) => {
      broken = rollbackError;
    });
    throw error;
  } finally {
    tx.release(broken);
  }
}

export function isUniqueViolation(error: unknown, constraint: string): boolean {
  return error instanceof pg.DatabaseError && error.code === '23505' && error.constraint === constraint;
}
