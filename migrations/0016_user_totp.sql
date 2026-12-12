-- 0016: secondo codice (TOTP) per gli account che lo attivano.
-- totp_secret è la chiave condivisa con l'app di autenticazione.
-- totp_confirmed vale 1 solo dopo che l'utente ha inserito un codice valido.
ALTER TABLE users ADD COLUMN totp_secret TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN totp_confirmed INTEGER NOT NULL DEFAULT 0;
