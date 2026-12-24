CREATE TABLE tickets (
  id            text PRIMARY KEY,
  event_id      text NOT NULL REFERENCES events (id),
  buyer_id      text REFERENCES users (id),
  buyer_email   text NOT NULL,
  code          text NOT NULL CONSTRAINT tickets_code_key UNIQUE,
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  price_cents   integer NOT NULL CHECK (price_cents > 0),
  checked_in_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tickets_event_idx ON tickets (event_id, status);
CREATE INDEX tickets_buyer_idx ON tickets (buyer_id);

-- Answers that the simulated gateway still has to deliver. The card number is never stored.
CREATE TABLE gateway_charges (
  ticket_id  text PRIMARY KEY REFERENCES tickets (id),
  approved   boolean NOT NULL,
  due_at     timestamptz NOT NULL,
  settled_at timestamptz
);

CREATE INDEX gateway_charges_due_idx ON gateway_charges (due_at) WHERE settled_at IS NULL;
