/**
 * Occupied seats of the event `e` (R05), as an SQL expression: pending plus confirmed tickets.
 * This is the only place that defines the count.
 */
export const OCCUPIED_SEATS_SQL =
  `(SELECT count(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('pending', 'confirmed'))`;

/** Available seats of the event `e` (R05), as an SQL expression. */
export const AVAILABLE_SEATS_SQL = `CASE WHEN e.status = 'cancelled' THEN 0 ELSE e.capacity - ${OCCUPIED_SEATS_SQL} END`;
