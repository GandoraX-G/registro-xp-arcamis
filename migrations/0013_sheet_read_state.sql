-- 0013: stato dell'ultima lettura della scheda Google per ogni PG.
-- sheet_read_at: quando la scheda è stata letta con successo l'ultima volta.
-- sheet_read_error: ultimo errore di lettura, vuoto se l'ultima lettura è riuscita.
ALTER TABLE players ADD COLUMN sheet_read_at TEXT NOT NULL DEFAULT '';
ALTER TABLE players ADD COLUMN sheet_read_error TEXT NOT NULL DEFAULT '';
