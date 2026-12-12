CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS curve_snapshots (
  id         TEXT PRIMARY KEY,
  as_of      TEXT NOT NULL,   -- market date the rates are for, 'YYYY-MM-DD'
  fetched_at TEXT NOT NULL,   -- when we captured it, ISO timestamp
  source     TEXT NOT NULL    -- 'treasury_par_daily'
);
CREATE INDEX IF NOT EXISTS idx_snapshots_latest ON curve_snapshots (as_of, fetched_at);

CREATE TABLE IF NOT EXISTS curve_points (
  snapshot_id TEXT NOT NULL REFERENCES curve_snapshots(id),
  term        TEXT NOT NULL,
  yield_bps   INTEGER NOT NULL,   -- 4.37% → 437
  PRIMARY KEY (snapshot_id, term)
);

CREATE TABLE IF NOT EXISTS orders (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id),
  snapshot_id     TEXT NOT NULL REFERENCES curve_snapshots(id),
  term            TEXT NOT NULL CHECK (term IN ('1M','1.5M','2M','3M','4M','6M','1Y','2Y','3Y','5Y','7Y','10Y','20Y','30Y')),
  amount_cents    INTEGER NOT NULL CHECK (amount_cents > 0),
  yield_bps       INTEGER NOT NULL,   -- copied from curve_points at submission
  status          TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','filled','cancelled')),
  idempotency_key TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders (user_id, created_at DESC);
