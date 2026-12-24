import { createPool, type Pool, type Transaction, withTransaction } from '../db.ts';

const INTERVAL_MS = 200;

/**
 * The deliveries have their own connection, so a burst of purchases never puts them at the end of the queue.
 * Their commits do not wait for the disk: if the database stops at that moment, the answer is still
 * due and is delivered again. The timeout turns a stuck delivery into a new attempt.
 */
const createWorkerPool = (databaseUrl: string): Pool =>
  createPool(databaseUrl, {
    max: 1,
    connectionTimeoutMillis: 2_000,
    options: '-c synchronous_commit=off -c statement_timeout=2000',
  });

/** Records the answer that the gateway will deliver, in the same transaction as the ticket. */
export async function scheduleAnswer(
  tx: Transaction,
  ticketId: string,
  answer: { approved: boolean; delayMs: number },
): Promise<void> {
  await tx.query(
    `INSERT INTO gateway_charges (ticket_id, approved, due_at)
     VALUES ($1, $2, clock_timestamp() + make_interval(secs => $3::double precision / 1000))`,
    [ticketId, answer.approved, answer.delayMs],
  );
}

/**
 * Delivers one due answer. Returns false when there is none.
 * One ticket per transaction: a batch could deadlock with the cancellation of the event.
 */
function settleNext(pool: Pool): Promise<boolean> {
  return withTransaction(pool, async (tx) => {
    const { rows } = await tx.query<{ ticketId: string; approved: boolean }>(
      `SELECT ticket_id AS "ticketId", approved FROM gateway_charges
        WHERE settled_at IS NULL AND due_at <= clock_timestamp()
        ORDER BY due_at LIMIT 1 FOR UPDATE SKIP LOCKED`,
    );
    const charge = rows[0];
    if (!charge) return false;
    // Only a pending ticket changes: a late answer cannot revive a cancelled one (R11).
    await tx.query(`UPDATE tickets SET status = $2 WHERE id = $1 AND status = 'pending'`, [
      charge.ticketId,
      charge.approved ? 'confirmed' : 'declined',
    ]);
    await tx.query('UPDATE gateway_charges SET settled_at = clock_timestamp() WHERE ticket_id = $1', [charge.ticketId]);
    return true;
  });
}

/** Starts the delivery of the answers. Returns the function that stops it. */
export function startGatewayWorker(databaseUrl: string, onError: (error: unknown) => void): () => Promise<void> {
  const pool = createWorkerPool(databaseUrl);
  let stopped = false;
  let timer: NodeJS.Timeout;
  let running: Promise<void> = Promise.resolve();

  const deliverDue = async (): Promise<void> => {
    try {
      while (!stopped && (await settleNext(pool)));
    } catch (error) {
      onError(error);
    }
    if (!stopped) schedule();
  };
  const schedule = (): void => {
    timer = setTimeout(() => {
      running = deliverDue();
    }, INTERVAL_MS);
  };

  schedule();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
    await pool.end();
  };
}
