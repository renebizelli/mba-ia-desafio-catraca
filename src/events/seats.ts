/**
 * Occupied seats of the event `e` (R05), as an SQL expression.
 * This is the only place that defines the count. There are no tickets before F03.
 */
export const OCCUPIED_SEATS_SQL = '0';

/** Available seats of the event `e` (R05), as an SQL expression. */
export const AVAILABLE_SEATS_SQL = `CASE WHEN e.status = 'cancelled' THEN 0 ELSE e.capacity - ${OCCUPIED_SEATS_SQL} END`;
