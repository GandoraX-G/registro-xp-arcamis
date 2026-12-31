-- 0017: Imprese & Licenze di Arcamis (sezione /imprese/ dello stesso sito).
-- Usa gli account e le sessioni già presenti nelle tabelle users e sessions:
-- gli amministratori del Registro sono i master, gli altri account sono i giocatori.

CREATE TABLE IF NOT EXISTS imprese (
  id TEXT PRIMARY KEY,
  dati TEXT NOT NULL,
  note_master TEXT NOT NULL DEFAULT '',
  creato_da TEXT,
  aggiornata_il TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS impresa_giocatori (
  impresa_id TEXT NOT NULL REFERENCES imprese(id) ON DELETE CASCADE,
  utente_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  socio_id TEXT NOT NULL,
  PRIMARY KEY (impresa_id, utente_id),
  UNIQUE (impresa_id, socio_id)
);

-- Una riga per ogni chiusura mese. stato_prima serve per annullarla.
CREATE TABLE IF NOT EXISTS chiusure (
  impresa_id TEXT NOT NULL REFERENCES imprese(id) ON DELETE CASCADE,
  mese INTEGER NOT NULL,
  dati TEXT NOT NULL,
  stato_prima TEXT NOT NULL,
  eseguita_da TEXT,
  eseguita_il TEXT NOT NULL,
  PRIMARY KEY (impresa_id, mese)
);

CREATE TABLE IF NOT EXISTS storico_azioni (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  impresa_id TEXT,
  utente_id TEXT,
  username TEXT,
  mese INTEGER,
  azione TEXT NOT NULL,
  dettagli TEXT,
  creato_il TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alleanze (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('commerciale', 'joint-venture')),
  dati TEXT NOT NULL,
  creato_da TEXT,
  aggiornata_il TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_impresa_giocatori_utente ON impresa_giocatori(utente_id);
CREATE INDEX IF NOT EXISTS idx_storico_imprese ON storico_azioni(impresa_id);
