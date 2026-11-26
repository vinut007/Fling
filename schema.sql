-- FLING schema — run with:  npx wrangler d1 execute fling --file=./schema.sql --remote

CREATE TABLE IF NOT EXISTS transfers (
  id               TEXT PRIMARY KEY,          -- public short id
  user_id          TEXT,                      -- null = anonymous
  owner_token_hash TEXT NOT NULL,             -- sha256(owner token) proves uploader
  files            TEXT NOT NULL,            -- JSON [{key,name,size,type}]
  file_count       INTEGER NOT NULL,
  total_size       INTEGER NOT NULL,
  message          TEXT,
  password_hash    TEXT,                      -- sha256(client-derived key), null = no password
  downloads        INTEGER NOT NULL DEFAULT 0,
  active           INTEGER NOT NULL DEFAULT 0,-- 1 once all files verified in R2
  created_at       INTEGER NOT NULL,
  expires_at       INTEGER NOT NULL,
  last_download_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_transfers_expires ON transfers(expires_at);
CREATE INDEX IF NOT EXISTS idx_transfers_user ON transfers(user_id);

CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL UNIQUE,
  cred        TEXT NOT NULL,                  -- sha256(client-derived password key)
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,               -- sha256(session token)
  user_id     TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- rate limiting: one row per (key, window)
CREATE TABLE IF NOT EXISTS rate_limits (
  k            TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL
);

-- P2P room registry so two senders never grab the same 6-digit code
CREATE TABLE IF NOT EXISTS rooms (
  code       TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
