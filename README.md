# Registro XP Arcamis

Registro web privato della campagna, pubblicato su Cloudflare Pages e salvato in Cloudflare D1.

**Sito:** https://arcamis-register.pages.dev  
**Progetto Pages:** `arcamis-register`  
**Repository:** `GandoraX-G/registro-xp-arcamis`

## Ruoli

- **Amministratore:** accesso completo; crea account, modifica i ruoli, cambia il nome utente (3–30 caratteri: lettere minuscole, numeri, punto, trattino o trattino basso), elimina le credenziali di editor e visualizzatori, importa/esporta dati, gestisce collegamenti Google Fogli, backup e ripristino, ripristina i PG archiviati. L’account `gandora` è protetto: per eliminarlo, declassarlo o disattivarlo serve il secret `ADMIN_DELETE_SECRET`.
- **Editor:** consulta tutto e può aggiungere o modificare PG, registrare/correggere/togliere XP (anche con voci negative), eliminare sessioni, scrivere il diario, gestire calendario, ispirazioni e oggetti, archiviare personaggi.
- **Visualizzatore:** consulta tutti i PG, il registro, le schede, i diari, il calendario e le presenze senza poter cambiare dati.
- **Player:** può usare solo Imprese & Licenze. Al login viene portato direttamente su `/imprese/`; le API del Registro rispondono 403. Gli account Player si creano e si gestiscono come gli altri dalla sezione Admin.

La registrazione è disattivata. Solo un amministratore può creare credenziali, disattivarle, riattivarle, reimpostare password o cambiare ruolo. Tutti gli account attivi vedono lo stesso archivio completo.

## Strumenti disponibili

- Panoramica con statistiche, classifica XP, andamento mensile, prossimi appuntamenti, compleanni vicini e promemoria per il livello successivo.
- Schede PG con classe, stirpe, livello calcolato dagli XP sulla scala D&D 5e, XP mancanti al livello successivo, origine, allineamento, stato (Attivo/Inattivo), compleanno, ritratto, note e dettagli.
- Collegamento Google Fogli modificabile solo da un amministratore. Il pulsante «Aggiorna tutte le schede», nella sezione Avventurieri, legge in una volta i fogli di tutti i PG collegati. Il pulsante «Aggiorna dalla scheda» legge dalla scheda del PG nome, classe e sottoclasse, stirpe, livello, allineamento, origine, giocatore, caratteristiche, PF, CA, velocità, iniziativa, abilità, tratti, oggetti equipaggiati, lingue e competenze. Gli XP del foglio non vengono mai letti: restano quelli del registro. Il livello del foglio si vede nel blocco «Scheda Google» come «Livello della scheda», separato dal livello grande, che viene dagli XP del registro. Prima di salvare il registro controlla le celle delle etichette («CLASS(ES) & LEVEL(S)», «RACE», «LEVEL», «ALIGNMENT:», «BACKGROUND:» e simili): se la scheda usa un modello diverso l'aggiornamento si ferma e non scrive niente; i singoli campi con l'etichetta fuori posto restano fuori e vengono segnalati.
- Ricerca, filtri e ordinamento di PG e sessioni, con filtri salvabili nel browser.
- Calendario delle sessioni programmate con disponibilità dei partecipanti.
- Ispirazione eroica e oggetti ottenuti per ogni PG.
- Livelli automatici: 20 soglie D&D 5e (0 → 355.000 XP), con XP mancanti al livello successivo nella scheda e nel promemoria.
- Pagina di dettaglio per ogni sessione, partecipanti, XP e diario con luogo e riassunto.
- Modifica, rimozione e storno delle singole voci XP, con il vincolo che il totale di un PG non scenda mai sotto 0 XP; eliminazione di un’intera sessione con recupero di voci XP e diario dal cestino; tutto attribuito nell’audit log.
- Importazione iniziale JSON, aggiunta sessioni da CSV, backup completo JSON ed esportazione CSV.
- Archivio dei PG ritirati con ripristino riservato all’amministratore.
- Cestino di voci XP e diari di sessione con recupero per editor e amministratore.
- Ripristino guidato del backup JSON in modalità unione.
- Cambio password personale, verifica in due passaggi (codice TOTP di un’app di autenticazione) e promemoria configurabili.
- Ogni pulsante di aggiornamento delle schede scrive nel riquadro dell’esito quali schede non sono state lette, con il motivo, e permette di riprovare solo quelle. Su ogni PG si vede quando la scheda è stata letta l’ultima volta o perché la lettura è fallita.
- Il ritratto di un PG viene salvato anche come copia ridotta (96 px), così la lista non scarica ogni volta l’immagine originale.
- Interfaccia adattabile a telefono e computer, installabile come PWA.

## Imprese & Licenze (/imprese/)

La sezione **Imprese & Licenze di Arcamis** (gestione delle Imprese dei giocatori, chiusura mese, sanzioni, alleanze e Joint Venture) vive nello stesso sito, alla pagina https://arcamis-register.pages.dev/imprese/ , ed è raggiungibile dal collegamento «Imprese» nella navigazione del Registro.

- **Un solo accesso:** si entra dal Registro. Imprese & Licenze legge la sessione già aperta (stesso cookie `__Host-arcamis_session`, stesse tabelle `users` e `sessions`); dalla sua schermata «Accesso richiesto» si torna alla pagina principale per fare login.
- **Ruoli:** gli account con ruolo `admin` del Registro sono i **master** delle Imprese (vedono tutte le Imprese, usano la Vista Master); gli account `editor`, `viewer` e `player` sono **giocatori** (vedono solo le Imprese a cui sono collegati come soci). Anche un account `admin` può essere collegato a un socio; come master vede comunque tutte le Imprese. Il ruolo `player` accede solo a questa sezione: dal login del Registro viene rimandato a `/imprese/` e non può usare le altre API del Registro. Account disattivati nel Registro non possono usare la sezione.
- **Aspetto e guida:** l'interfaccia usa lo stesso tema del Registro (blu notte, oro, barra laterale su desktop e barra in basso su telefono). Al primo accesso parte un tour guidato, diverso per master e giocatore; si riapre con «✦ Guida».
- **Account:** non si gestiscono da Imprese & Licenze ma dalla sezione Admin del Registro (utenti, ruoli, password, TOTP, attivazione). Nella Vista Master si collegano gli account ai soci delle Imprese, compresi i master.
- **Dati:** tabelle D1 `imprese`, `impresa_giocatori`, `chiusure`, `storico_azioni`, `alleanze` (migrazione `0017_imprese_licenze.sql`); le Imprese e le alleanze sono separate dagli altri dati del Registro (PG, XP, diari).
- **API:** Pages Function dedicata `functions/api/licenze/[[percorso]].js`, che risponde sotto `/api/licenze/...` e ha la precedenza sulla Function generica `/api/...` del Registro; gli altri indirizzi `/api/...` restano al Registro.
- **Sorgente:** cartella `imprese/` (Vue 3 + Vite + TypeScript per l'interfaccia, TypeScript per il server in `imprese/src/server`). La cartella `public/imprese/` e il file `functions/api/licenze/[[percorso]].js` sono il risultato della compilazione e vanno aggiornati con:

```bash
npm run build:imprese   # installa imprese/, controlla i tipi, compila in public/imprese e impacchetta la Function
```

Per modificare l'interfaccia si modifica `imprese/src/...` e poi si ricompila con `npm run build:imprese`, committendo anche `public/imprese/` e la Function aggiornata.

## Database e distribuzione

Il branch `main` è collegato a Cloudflare Pages e pubblica automaticamente le modifiche. I dati di campagna e i segreti restano fuori da GitHub.

Il progetto usa il binding D1 `DB`. Segreti previsti:

| Nome | Uso |
| --- | --- |
| `BOOTSTRAP_SECRET` | Codice di configurazione iniziale; resta come pepper di riserva per gli hash già esistenti. |
| `PASSWORD_PEPPER` | Pepper dedicato per gli hash delle password. Consigliato: separa il pepper dal codice di setup. Se impostato, gli hash esistenti vengono riscritti automaticamente al primo login riuscito. |
| `ADMIN_DELETE_SECRET` | Password di servizio richiesta per eliminare, declassare o disattivare l’account protetto `gandora`. Senza questo secret quelle operazioni vengono rifiutate. |

Il Worker di backup in `backup-worker/` usa secret propri (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`), descritti sotto.

Non ruotare `PASSWORD_PEPPER` senza reimpostare le password: gli hash precedenti non sarebbero più verificabili.

### Migrazioni

`.github/workflows/d1-migrate.yml` applica le migrazioni da solo a ogni push su `main` e controlla alla fine che non ne restino in attesa. Si può anche avviare a mano da Actions.

Applicare i file in ordine su un database nuovo:

```bash
npx wrangler d1 migrations apply arcamis-register --local   # ambiente locale
npx wrangler d1 migrations apply arcamis-register --remote  # database online
```

- `0001_initial.sql`: schema iniziale.
- `0002_roles_rich_records.sql`: ruoli admin/editor/viewer, campi PG, diario, audit.
- `0003_polish_and_recovery.sql`: ultimo accesso e cestino XP.
- `0004_calendar_attendance_rewards.sql`: sessioni programmate, presenze, ispirazioni, oggetti.
- `0005_performance_indexes.sql`: indici per pulizia sessioni, rate limit e audit.
- `0006_diary_trash_and_drop_attendance.sql`: cestino dei diari di sessione e rimozione della marcatura presenze (le disponibilità del calendario restano).
- `0007_session_signature.sql`: firma delle sessioni, con l’account che ha inserito ogni voce XP.
- `0013_sheet_read_state.sql`: data ed esito dell’ultima lettura della scheda Google di ogni PG.
- `0014_session_uid.sql`: identificatore stabile delle sessioni, così rinominare un diario non stacca più le voci XP.
- `0015_portrait_thumb.sql`: copia ridotta del ritratto del PG.
- `0016_user_totp.sql`: secondo codice (TOTP) per gli account che lo attivano.
- `0017_imprese_licenze.sql`: tabelle della sezione Imprese & Licenze (usa `users` per gli account).
- `0018_ruolo_player.sql`: nuovo ruolo account `player` (solo Imprese & Licenze), ricostruendo `users`, `sessions` e `impresa_giocatori` senza perdere dati.
- `0019_sessioni_stabili.sql`: tabella `game_sessions` con ID stabile delle sessioni di gioco (la tabella `sessions` resta per gli accessi). Rinominare o spostare una sessione non stacca più voci XP e diario.

Se `migrations apply` risponde `duplicate column name: level`, il database è stato creato senza la tabella di bookkeeping `d1_migrations` (per esempio con SQL eseguito a mano). In quel caso applica solo la migrazione mancante dal file, che è idempotente:

```bash
npx wrangler d1 execute arcamis-register --remote --file migrations/0006_diary_trash_and_drop_attendance.sql
```

L'API risponde `Database non allineato: manca una tabella prevista dal codice` (HTTP 503) quando una migrazione non è applicata, e l'interfaccia continua a funzionare mostrando l'avviso nel cestino.

### Hash delle password

Formato versionato `pbkdf2_sha512$100000$<hash>` con salt casuale per utente e HMAC con pepper. Cloudflare Workers rifiuta PBKDF2 oltre 100.000 iterazioni (`NotSupportedError`), quindi 100.000 con SHA-512 è il massimo utilizzabile sulla piattaforma. Gli hash del vecchio formato (10.000 iterazioni SHA-256, senza prefisso) restano validi e vengono aggiornati al primo login.

## Sicurezza

- Cookie di sessione `__Host-arcamis_session`: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`.
- Sessioni salvate come hash del token, con scadenza a 7 giorni e pulizia delle sessioni scadute al login.
- Rate limit per IP e per nome utente, con registrazione dei tentativi falliti nell’audit log.
- Header `Strict-Transport-Security`, `X-Robots-Tag: noindex` e CSP con `img-src 'self' data: https:` per i ritratti esterni.
- Il cambio password invalida le altre sessioni dell’account.

Il passaggio al cookie `__Host-` invalida le sessioni esistenti: al primo deploy dopo questo aggiornamento tutti gli utenti devono accedere di nuovo.

## Sviluppo locale

```bash
npm install
npx wrangler d1 migrations apply arcamis-register --local
npm run dev
```

Per il setup locale servono i segreti in `.dev.vars` (già escluso da Git):

```
BOOTSTRAP_SECRET=valore-di-test
PASSWORD_PEPPER=valore-di-test-separato
```

## Verifiche

```bash
npm run check   # controllo sintattico di JS, functions e script
npm --prefix imprese test   # regole di gioco (vitest) e API Imprese (Miniflare D1 con le migrazioni del Registro)
```

Test API end-to-end: avvia `npm run dev` con i segreti di test su una porta nota e lancia `npm test` con `BASE_URL`. Il test copre setup, login, cookie, ruoli, creazione PG, registrazione XP, backup e cambio password. `scripts/legacy-check.mjs` verifica la migrazione di un hash nel vecchio formato. La pipeline in `.github/workflows/verify.yml` esegue tutto su push e pull request.

## Rilascio

A ogni modifica di CSS o JS:

1. Aggiorna `VERSION` in `public/sw.js`.
2. Aggiorna i parametri `?v=` in `public/index.html` con lo stesso valore.
3. Le cache precedenti vengono eliminate all’attivazione del nuovo service worker; agli utenti viene mostrato un avviso “Nuova versione disponibile” invece di un aggiornamento silenzioso.

## Backup

Il backup completo JSON è disponibile dall’area amministrazione e registra `last_backup_at`. La pipeline `.github/workflows/backup-d1.yml` esporta il database ogni notte e tiene l’archivio un anno su GitHub. Se imposti i secret `R2_BUCKET`, `R2_ACCESS_KEY_ID` e `R2_SECRET_ACCESS_KEY` ne tiene anche una copia nel bucket R2, fuori da GitHub.

### Backup automatico con Worker e R2

Cloudflare Pages non supporta Cron Trigger: il backup automatico usa il Worker separato in `backup-worker/`. Ogni notte alle 03:00 UTC (ora italiana: 04:00 o 05:00) esporta il database D1 in SQL con l’API Cloudflare, salva il file nel bucket R2 `arcamis-register-backups` con chiave `d1/arcamis-register-AAAA-MM-GG.sql` e aggiorna `settings.last_backup_at`. Se `last_backup_at` manca o è più vecchio di 48 ore, la sezione Admin del Registro mostra un avviso.

Il Worker richiede due secret:

- `CLOUDFLARE_API_TOKEN`: token API Cloudflare con il permesso **D1 Write** (serve per esportare il database).
- `CLOUDFLARE_ACCOUNT_ID`: identificativo dell’account Cloudflare.

Configurazione una volta sola:

```bash
npx wrangler r2 bucket create arcamis-register-backups
npx wrangler secret put CLOUDFLARE_API_TOKEN -c backup-worker/wrangler.jsonc
npx wrangler secret put CLOUDFLARE_ACCOUNT_ID -c backup-worker/wrangler.jsonc
npx wrangler deploy -c backup-worker/wrangler.jsonc
```

Per provare subito il cron in locale: `npx wrangler dev -c backup-worker/wrangler.jsonc --test-scheduled`, poi apri `/__scheduled?cron=0+3+*+*+*`.

I backup in R2 restano finché non li elimini dal bucket. Il dump SQL contiene anche gli hash delle password: tratta il bucket come dati riservati.

## Lavoro residuo noto

- Restano due file grandi: `app.js` (pagine e maschere) ed `enhanced.js` (viste avanzate). La lettura delle schede e l’esito dell’aggiornamento sono già in `sheets.js`; il passo successivo è dividere il resto in moduli.
- Paginazione e aggregati SQL per archivi molto grandi.
- Passkey/MFA per gli account amministratore.
