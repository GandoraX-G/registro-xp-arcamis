-- 0014: identificatore stabile delle sessioni.
-- Ogni voce XP e ogni diario ricevono session_uid, così una sessione resta
-- la stessa anche quando cambi data, tipo o titolo del diario.
ALTER TABLE xp_entries ADD COLUMN session_uid TEXT NOT NULL DEFAULT '';
ALTER TABLE adventure_details ADD COLUMN session_uid TEXT NOT NULL DEFAULT '';

UPDATE xp_entries SET session_uid = date || '|' || type || '|' || title WHERE session_uid = '';
UPDATE adventure_details SET session_uid = date || '|' || type || '|' || title WHERE session_uid = '';

CREATE INDEX IF NOT EXISTS xp_entries_uid ON xp_entries(session_uid);
CREATE INDEX IF NOT EXISTS adventure_details_uid ON adventure_details(session_uid);

CREATE TRIGGER IF NOT EXISTS xp_entries_uid_insert AFTER INSERT ON xp_entries
WHEN NEW.session_uid = ''
BEGIN
  UPDATE xp_entries SET session_uid = NEW.date || '|' || NEW.type || '|' || NEW.title WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS xp_entries_uid_update AFTER UPDATE OF date, type, title ON xp_entries
BEGIN
  UPDATE xp_entries SET session_uid = NEW.date || '|' || NEW.type || '|' || NEW.title WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS adventure_details_uid_insert AFTER INSERT ON adventure_details
WHEN NEW.session_uid = ''
BEGIN
  UPDATE adventure_details SET session_uid = NEW.date || '|' || NEW.type || '|' || NEW.title
  WHERE date = NEW.date AND type = NEW.type AND title = NEW.title;
END;
