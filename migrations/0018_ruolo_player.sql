-- 0018: nuovo ruolo account «player»: può usare solo Imprese & Licenze.
-- SQLite non permette di modificare un CHECK: si ricostruiscono users e le
-- tabelle che lo referenziano (sessions, impresa_giocatori) senza perdere dati.

CREATE TABLE users_new (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','editor','viewer','player')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login TEXT NOT NULL DEFAULT '',
  totp_secret TEXT NOT NULL DEFAULT '',
  totp_confirmed INTEGER NOT NULL DEFAULT 0
);
INSERT INTO users_new (id,username,password_hash,password_salt,role,active,created_at,last_login,totp_secret,totp_confirmed)
  SELECT id,username,password_hash,password_salt,role,active,created_at,last_login,totp_secret,totp_confirmed FROM users;

CREATE TABLE sessions_new (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users_new(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
INSERT INTO sessions_new (token_hash,user_id,expires_at) SELECT token_hash,user_id,expires_at FROM sessions;

CREATE TABLE impresa_giocatori_new (
  impresa_id TEXT NOT NULL REFERENCES imprese(id) ON DELETE CASCADE,
  utente_id TEXT NOT NULL REFERENCES users_new(id) ON DELETE CASCADE,
  socio_id TEXT NOT NULL,
  PRIMARY KEY (impresa_id, utente_id),
  UNIQUE (impresa_id, socio_id)
);
INSERT INTO impresa_giocatori_new (impresa_id,utente_id,socio_id) SELECT impresa_id,utente_id,socio_id FROM impresa_giocatori;

DROP TABLE sessions;
DROP TABLE impresa_giocatori;
DROP TABLE users;

ALTER TABLE users_new RENAME TO users;
ALTER TABLE sessions_new RENAME TO sessions;
ALTER TABLE impresa_giocatori_new RENAME TO impresa_giocatori;

CREATE INDEX IF NOT EXISTS idx_impresa_giocatori_utente ON impresa_giocatori(utente_id);
