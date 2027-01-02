-- 0019: sessione di gioco con ID stabile.
-- La tabella `sessions` è già usata dagli accessi (token di login), quindi le
-- sessioni di gioco stanno in `game_sessions`. `session_uid` in xp_entries e
-- adventure_details contiene l'ID stabile di game_sessions.
CREATE TABLE IF NOT EXISTS game_sessions (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  UNIQUE(date,type,title)
);
CREATE INDEX IF NOT EXISTS game_sessions_date ON game_sessions(date DESC, title);

UPDATE xp_entries SET session_uid = date || '|' || type || '|' || title WHERE session_uid = '';
UPDATE adventure_details SET session_uid = date || '|' || type || '|' || title WHERE session_uid = '';

INSERT OR IGNORE INTO game_sessions(id,date,type,title,created_at,updated_at)
SELECT session_uid,date,type,title,'','' FROM xp_entries WHERE session_uid<>''
UNION
SELECT session_uid,date,type,title,'','' FROM adventure_details WHERE session_uid<>'';

-- Da ora l'ID della sessione non si ricalcola più dalla data, dal tipo e dal titolo.
DROP TRIGGER IF EXISTS xp_entries_uid_insert;
DROP TRIGGER IF EXISTS xp_entries_uid_update;
DROP TRIGGER IF EXISTS adventure_details_uid_insert;

ALTER TABLE xp_entry_trash ADD COLUMN session_uid TEXT NOT NULL DEFAULT '';
ALTER TABLE adventure_trash ADD COLUMN session_uid TEXT NOT NULL DEFAULT '';
UPDATE xp_entry_trash SET session_uid = date || '|' || type || '|' || title WHERE session_uid = '';
UPDATE adventure_trash SET session_uid = date || '|' || type || '|' || title WHERE session_uid = '';
