import crypto from 'node:crypto';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8799';
const SECRET = process.env.TEST_BOOTSTRAP_SECRET || 'test-bootstrap-secret';
let failures = 0;

function ok(name, condition, detail = '') {
  if (condition) console.log('ok   ' + name);
  else { failures++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

async function call(path, { method = 'GET', body, cookie } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (cookie) headers.cookie = cookie;
  const res = await fetch(BASE + '/api/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data = {};
  try { data = await res.json(); } catch {}
  return { status: res.status, data, cookie: res.headers.get('set-cookie') || '' };
}

// Codice TOTP di prova, calcolato come nel worker (HMAC-SHA1, 6 cifre, 30 secondi).
function base32Bytes(s) {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, val = 0;
  const out = [];
  for (const ch of String(s || '').toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    val = (val << 5) | alpha.indexOf(ch);
    bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
function totpCode(secret, offset = 0) {
  const step = Math.floor(Date.now() / 30000) + offset;
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(step, 4);
  const sig = crypto.createHmac('sha1', base32Bytes(secret)).update(buf).digest();
  const off = sig[sig.length - 1] & 15;
  const code = (((sig[off] & 127) << 24) | (sig[off + 1] << 16) | (sig[off + 2] << 8) | sig[off + 3]) % 1000000;
  return String(code).padStart(6, '0');
}

const setup = await call('setup-status');
ok('setup-status risponde', setup.status === 200, 'status ' + setup.status);
ok('archivio inizialmente non configurato', setup.data.configured === false, JSON.stringify(setup.data));

const created = await call('setup', { method: 'POST', body: { secret: SECRET, username: 'tester', password: 'test-password-123' } });
ok('setup crea admin', created.status === 201, JSON.stringify(created.data));

const wrong = await call('login', { method: 'POST', body: { username: 'tester', password: 'sbagliata-123' } });
ok('login errato respinto', wrong.status === 401, 'status ' + wrong.status);

const login = await call('login', { method: 'POST', body: { username: 'tester', password: 'test-password-123' } });
const cookie = (login.cookie.match(/__Host-arcamis_session=[^;]+/) || [])[0];
ok('login corretto', login.status === 200 && !!cookie, 'status ' + login.status + ' cookie ' + login.cookie);
ok('cookie con prefisso __Host-', !!cookie && cookie.startsWith('__Host-arcamis_session='));

const me = await call('me', { cookie });
ok('me restituisce il ruolo admin', me.status === 200 && me.data.role === 'admin', JSON.stringify(me.data));
const schema = await call('schema-status', { cookie });
ok('schema-status allineato dopo le migrazioni', schema.status === 200 && schema.data.ok === true, JSON.stringify(schema.data));

const anon = await call('players');
ok('lettura senza sessione respinta', anon.status === 401, 'status ' + anon.status);

const badSession = await call('players', { cookie: '__Host-arcamis_session=invalido' });
ok('sessione falsa respinta', badSession.status === 401, 'status ' + badSession.status);

const player = await call('players', { method: 'POST', cookie, body: { name: 'Aria Test', class: 'Ladra', race: 'Elfa', level: '3' } });
ok('creazione PG', player.status === 201 && !!player.data.id, JSON.stringify(player.data));
const playerList = await call('players', { cookie });
ok('elenco PG disponibile', playerList.status === 200 && Array.isArray(playerList.data) && playerList.data.some(p => p.id === player.data.id), JSON.stringify(playerList.data));

const today = new Date();
const date = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
const session = await call('sessions', { method: 'POST', cookie, body: { date, type: 'Principale', title: 'Sessione smoke', summary: 'Test automatico', participants: [{ player_id: player.data.id, xp: 120 }] } });
ok('registrazione sessione XP con ID stabile', session.status === 201 && session.data.participants === 1 && typeof session.data.uid === 'string' && session.data.uid.length > 0, JSON.stringify(session.data));
const sessionUid = session.data.uid;
const duplicata = await call('sessions', { method: 'POST', cookie, body: { date, type: 'Principale', title: 'Sessione smoke', participants: [{ player_id: player.data.id, xp: 10 }] } });
ok('sessione duplicata respinta', duplicata.status === 409, 'status ' + duplicata.status);

const entries = await call('entries', { cookie });
const entry = (Array.isArray(entries.data) ? entries.data : []).find(e => e.title === 'Sessione smoke');
ok('voce XP presente con valore corretto e legata alla sessione', entry && entry.xp === 120 && entry.session_uid === sessionUid, JSON.stringify(entry));

const plan = await call('session-plans', { method: 'POST', cookie, body: { title: 'Piano smoke', date, type: 'Principale', participants: [{ player_id: player.data.id, availability: 'available' }] } });
ok('programmazione sessione', plan.status === 201 && !!plan.data.id, JSON.stringify(plan.data));
const planId = plan.data?.id;
const completedPlan = await call('session-plans/' + planId, { method: 'PUT', cookie, body: { title: 'Piano smoke', date, status: 'completed', participants: [{ player_id: player.data.id, availability: 'available' }] } });
ok('piano completato con presenza', completedPlan.status === 200, JSON.stringify(completedPlan.data));

const item = await call('players/' + player.data.id + '/items', { method: 'POST', cookie, body: { name: 'Spada smoke', description: 'Oggetto di prova', quantity: 2, session_date: date, session_title: 'Sessione smoke' } });
ok('oggetto creato', item.status === 201 && !!item.data.id, JSON.stringify(item.data));
const itemId = item.data?.id;
const inspiration = await call('players/' + player.data.id + '/inspirations', { method: 'POST', cookie, body: { granted_on: date, notes: 'Ispirazione smoke' } });
ok('ispirazione creata', inspiration.status === 201 && !!inspiration.data.id, JSON.stringify(inspiration.data));
const inspirationId = inspiration.data?.id;

const backup = await call('backup', { cookie });
ok('backup completo disponibile', backup.status === 200 && backup.data.format === 'arcamis-backup-v3' && backup.data.players.length === 1, 'status ' + backup.status);
ok('backup include piani e partecipazioni', Array.isArray(backup.data.plans) && backup.data.plans.some(p => p.id === planId) && Array.isArray(backup.data.participation) && backup.data.participation.some(p => p.session_id === planId && p.player_id === player.data.id && p.availability === 'available'), JSON.stringify(backup.data.plans));
ok('backup include oggetti e ispirazioni', Array.isArray(backup.data.items) && backup.data.items.some(i => i.id === itemId) && Array.isArray(backup.data.inspirations) && backup.data.inspirations.some(i => i.id === inspirationId && i.used_on === ''), JSON.stringify(backup.data.items));
ok('backup include la sessione con ID stabile', Array.isArray(backup.data.sessions) && backup.data.sessions.some(s => s.id === sessionUid), JSON.stringify(backup.data.sessions));

const dropItem = await call('items/' + itemId, { method: 'DELETE', cookie });
ok('oggetto eliminato prima del ripristino', dropItem.status === 200, JSON.stringify(dropItem.data));
const dropEntry = await call('entries/' + entry?.id, { method: 'DELETE', cookie });
ok('voce XP spostata nel cestino', dropEntry.status === 200, JSON.stringify(dropEntry.data));
const dropPlan = await call('session-plans/' + planId, { method: 'DELETE', cookie });
ok('piano annullato prima del ripristino', dropPlan.status === 200, JSON.stringify(dropPlan.data));

const restored = await call('restore', { method: 'POST', cookie, body: backup.data });
ok('ripristino backup v3', restored.status === 200 && restored.data.plans === 1 && restored.data.participation === 1 && restored.data.items === 1 && restored.data.inspirations === 1, JSON.stringify(restored.data));

const rewards = await call('players/' + player.data.id + '/rewards', { cookie });
ok('ripristino oggetto e ispirazione', rewards.status === 200 && rewards.data.items.some(i => i.id === itemId) && rewards.data.inspirations.some(i => i.id === inspirationId && i.used_on === ''), JSON.stringify(rewards.data));
const entriesAfter = await call('entries', { cookie });
ok('ripristino voce XP', Array.isArray(entriesAfter.data) && entriesAfter.data.some(e => e.id === entry?.id), JSON.stringify(entriesAfter.data));
ok('il ripristino conserva l’ID sessione della voce XP', Array.isArray(entriesAfter.data) && entriesAfter.data.some(e => e.id === entry?.id && e.session_uid === sessionUid), JSON.stringify(entriesAfter.data));
const plansAfter = await call('session-plans', { cookie });
const restoredPlan = (Array.isArray(plansAfter.data) ? plansAfter.data : []).find(p => p.id === planId);
ok('ripristino piano e partecipazione', !!restoredPlan && restoredPlan.status === 'completed' && restoredPlan.participants.some(p => p.player_id === player.data.id && p.availability === 'available'), JSON.stringify(restoredPlan));

// Modifica di una sessione già registrata: cambio dati, nuovo PG e XP aggiornati.
const player2 = await call('players', { method: 'POST', cookie, body: { name: 'Bram Test', class: 'Fabbro', race: 'Nano', level: '2' } });
const editedTitle = 'Sessione smoke modificata';
const edited = await call('sessions', { method: 'PUT', cookie, body: { uid: sessionUid, date, type: 'Principale', title: editedTitle, summary: 'Diario aggiornato', location: 'Arcamis', gp_amount: 15, gp_per: 'testa', gp: '', items: '', participants: [{ id: entry?.id, player_id: player.data.id, xp: 150 }, { player_id: player2.data.id, xp: 80 }] } });
ok('modifica sessione con nuovo PG e XP mantenendo l’ID', edited.status === 200 && edited.data.uid === sessionUid, JSON.stringify(edited.data));
const entriesEdited = await call('entries', { cookie });
const ed = Array.isArray(entriesEdited.data) ? entriesEdited.data : [];
ok('sessione modificata: PG aggiunto e XP aggiornati', ed.some(e => e.player_id === player.data.id && e.title === editedTitle && e.xp === 150 && e.session_uid === sessionUid) && ed.some(e => e.player_id === player2.data.id && e.title === editedTitle && e.xp === 80 && e.session_uid === sessionUid), JSON.stringify(ed));
const advEdited = await call('adventures', { cookie });
const adv = (Array.isArray(advEdited.data) ? advEdited.data : []).find(a => a.title === editedTitle);
ok('diario aggiornato e senza fama', !!adv && adv.summary === 'Diario aggiornato' && !('fame' in adv), JSON.stringify(adv));
ok('voci XP e diario restano legati allo stesso ID sessione dopo la rinomina', !!adv && adv.session_uid === sessionUid, JSON.stringify(adv));
const movedDate = '2099-01-02', movedTitle = 'Sessione spostata';
const moved = await call('sessions', { method: 'PUT', cookie, body: { uid: sessionUid, date: movedDate, type: 'Principale', title: movedTitle, summary: 'Diario spostato', participants: [{ id: entry?.id, player_id: player.data.id, xp: 150 }] } });
ok('spostare e rinominare una sessione mantiene lo stesso ID', moved.status === 200 && moved.data.uid === sessionUid && moved.data.date === movedDate && moved.data.title === movedTitle, JSON.stringify(moved.data));
const entriesMoved = await call('entries', { cookie });
const advMoved = await call('adventures', { cookie });
ok('dopo lo spostamento voci XP e diario restano nella stessa sessione', Array.isArray(entriesMoved.data) && entriesMoved.data.some(e => e.player_id === player.data.id && e.title === movedTitle && e.date === movedDate && e.session_uid === sessionUid) && Array.isArray(advMoved.data) && advMoved.data.some(a => a.title === movedTitle && a.date === movedDate && a.session_uid === sessionUid), JSON.stringify(advMoved.data));
const editedAgain = await call('sessions', { method: 'PUT', cookie, body: { uid: sessionUid, date: movedDate, type: 'Principale', title: movedTitle, summary: 'Diario aggiornato', participants: [{ id: entry?.id, player_id: player.data.id, xp: 120 }] } });
ok('togliere un partecipante lo sposta nel cestino', editedAgain.status === 200, JSON.stringify(editedAgain.data));
const entriesAfterRemove = await call('entries', { cookie });
ok('voce XP del partecipante rimosso nel cestino', Array.isArray(entriesAfterRemove.data) && !entriesAfterRemove.data.some(e => e.player_id === player2.data.id), JSON.stringify(entriesAfterRemove.data));

const settings = await call('settings', { cookie });
ok('backup registra last_backup_at', settings.status === 200 && !!settings.data.last_backup_at, JSON.stringify(settings.data));

const change = await call('me', { method: 'PUT', cookie, body: { current_password: 'test-password-123', new_password: 'nuova-password-456' } });
ok('cambio password', change.status === 200, JSON.stringify(change.data));

const oldLogin = await call('login', { method: 'POST', body: { username: 'tester', password: 'test-password-123' } });
ok('vecchia password non più valida', oldLogin.status === 401, 'status ' + oldLogin.status);

const newLogin = await call('login', { method: 'POST', body: { username: 'tester', password: 'nuova-password-456' } });
ok('nuova password valida', newLogin.status === 200, 'status ' + newLogin.status);

// Gestione account: creazione, elenco, cambio ruolo, cambio nome utente, password e attivazione.
const accountEditor = await call('users', { method: 'POST', cookie, body: { username: 'editor-smoke', password: 'editor-password-123', role: 'editor' } });
ok('admin crea un account editor', accountEditor.status === 201, JSON.stringify(accountEditor.data));
const nomeDoppio = await call('users', { method: 'POST', cookie, body: { username: 'EDITOR-SMOKE', password: 'editor-password-123', role: 'viewer' } });
ok('nome utente duplicato (senza distinzione maiuscole) respinto', nomeDoppio.status === 409, 'status ' + nomeDoppio.status);
const ruoloFalso = await call('users', { method: 'POST', cookie, body: { username: 'ruolo-falso', password: 'editor-password-123', role: 'boss' } });
ok('ruolo non valido respinto', ruoloFalso.status === 400, 'status ' + ruoloFalso.status);
const passwordCorta = await call('users', { method: 'POST', cookie, body: { username: 'corta-smoke', password: 'corta', role: 'viewer' } });
ok('password corta respinta', passwordCorta.status === 400, 'status ' + passwordCorta.status);
const senzaPermesso = await call('users', { method: 'POST', body: { username: 'anonimo', password: 'anonimo-password-123', role: 'viewer' } });
ok('creazione account senza sessione respinta', senzaPermesso.status === 401, 'status ' + senzaPermesso.status);

const elencoUtenti = await call('users', { cookie });
ok('elenco account senza hash password', elencoUtenti.status === 200 && elencoUtenti.data.some(u => u.username === 'editor-smoke') && !elencoUtenti.data.some(u => 'password_hash' in u || 'password_salt' in u), JSON.stringify(elencoUtenti.data));
const accountEditorRiga = elencoUtenti.data.find(u => u.username === 'editor-smoke');
const editorId = accountEditorRiga?.id;
ok('account editor presente con ruolo editor', accountEditorRiga?.role === 'editor' && accountEditorRiga?.active === 1, JSON.stringify(accountEditorRiga));

const loginEditor = await call('login', { method: 'POST', body: { username: 'editor-smoke', password: 'editor-password-123' } });
const cookieEditorSmoke = (loginEditor.cookie.match(/__Host-arcamis_session=[^;]+/) || [])[0];
ok('accesso account editor', loginEditor.status === 200 && loginEditor.data.role === 'editor' && !!cookieEditorSmoke, JSON.stringify(loginEditor.data));
const listaDaEditor = await call('users', { cookie: cookieEditorSmoke });
ok('editor non vede gli account (accesso negato)', [403, 404].includes(listaDaEditor.status), 'status ' + listaDaEditor.status);
const modificaDaEditor = await call('users/' + editorId, { method: 'PUT', cookie: cookieEditorSmoke, body: { role: 'admin' } });
ok('editor non modifica gli account (accesso negato)', [403, 404].includes(modificaDaEditor.status), 'status ' + modificaDaEditor.status);
const eliminaDaEditor = await call('users/' + editorId, { method: 'DELETE', cookie: cookieEditorSmoke });
ok('editor non elimina gli account (accesso negato)', [403, 404].includes(eliminaDaEditor.status), 'status ' + eliminaDaEditor.status);

const rinomina = await call('users/' + editorId, { method: 'PUT', cookie, body: { username: 'Editor-Rinominato', role: 'viewer' } });
ok('admin rinomina (in minuscolo) e cambia ruolo', rinomina.status === 200 && rinomina.data.username === 'editor-rinominato', JSON.stringify(rinomina.data));
const daViewer = await call('players', { method: 'POST', cookie: cookieEditorSmoke, body: { name: 'Vietato', class: 'X', race: 'Y', level: '1' } });
ok('il ruolo viewer non può aggiungere PG dopo il cambio ruolo', daViewer.status === 403, 'status ' + daViewer.status);
const vecchioNome = await call('login', { method: 'POST', body: { username: 'editor-smoke', password: 'editor-password-123' } });
ok('il vecchio nome utente non vale più', vecchioNome.status === 401, 'status ' + vecchioNome.status);
const loginRinominato = await call('login', { method: 'POST', body: { username: 'editor-rinominato', password: 'editor-password-123' } });
ok('accesso con il nuovo nome e ruolo viewer', loginRinominato.status === 200 && loginRinominato.data.username === 'editor-rinominato' && loginRinominato.data.role === 'viewer', JSON.stringify(loginRinominato.data));

const secondoAccount = await call('users', { method: 'POST', cookie, body: { username: 'altro-smoke', password: 'altro-password-123', role: 'viewer' } });
ok('secondo account creato', secondoAccount.status === 201, JSON.stringify(secondoAccount.data));
const elencoDopo = await call('users', { cookie });
const idSecondo = elencoDopo.data.find(u => u.username === 'altro-smoke')?.id;
const rinominaDoppia = await call('users/' + idSecondo, { method: 'PUT', cookie, body: { username: 'EDITOR-RINOMINATO' } });
ok('rinomina verso un nome esistente respinta', rinominaDoppia.status === 409, 'status ' + rinominaDoppia.status);
const nomeCorto = await call('users/' + idSecondo, { method: 'PUT', cookie, body: { username: 'ab' } });
ok('rinomina con nome troppo corto respinta', nomeCorto.status === 400, 'status ' + nomeCorto.status);
const nomeConSpazi = await call('users/' + idSecondo, { method: 'PUT', cookie, body: { username: 'nome con spazi' } });
ok('rinomina con caratteri non ammessi respinta', nomeConSpazi.status === 400, 'status ' + nomeConSpazi.status);
const nomeLungo = await call('users/' + idSecondo, { method: 'PUT', cookie, body: { username: 'a'.repeat(31) } });
ok('rinomina con nome troppo lungo respinta', nomeLungo.status === 400, 'status ' + nomeLungo.status);
const ruoloNonValido = await call('users/' + idSecondo, { method: 'PUT', cookie, body: { role: 'capo' } });
ok('cambio verso un ruolo non valido respinto', ruoloNonValido.status === 400, 'status ' + ruoloNonValido.status);
const autoDeclassa = await call('users/' + me.data.id, { method: 'PUT', cookie, body: { role: 'editor' } });
ok('admin non può togliere i propri permessi', autoDeclassa.status === 400, 'status ' + autoDeclassa.status);
const autoElimina = await call('users/' + me.data.id, { method: 'DELETE', cookie });
ok('admin non può eliminare il proprio account', autoElimina.status === 400, 'status ' + autoElimina.status);
const protetto = await call('users', { method: 'POST', cookie, body: { username: 'arcamis-admin', password: 'protetto-password-123', role: 'admin' } });
ok('account protetto creato per la prova', protetto.status === 201, JSON.stringify(protetto.data));
const elencoConProtetto = await call('users', { cookie });
const idProtetto = elencoConProtetto.data.find(u => u.username === 'arcamis-admin')?.id;
const rinominaProtetto = await call('users/' + idProtetto, { method: 'PUT', cookie, body: { username: 'altro-admin' } });
ok('account protetto non rinominabile', rinominaProtetto.status === 403, 'status ' + rinominaProtetto.status);

const resetPassword = await call('users/' + editorId, { method: 'PUT', cookie, body: { password: 'reset-password-789' } });
ok('admin reimposta la password', resetPassword.status === 200, JSON.stringify(resetPassword.data));
const sessioneVecchia = await call('me', { cookie: cookieEditorSmoke });
ok('la vecchia sessione dell’account è chiusa dopo il reset', sessioneVecchia.status === 401, 'status ' + sessioneVecchia.status);
const loginVecchiaPassword = await call('login', { method: 'POST', body: { username: 'editor-rinominato', password: 'editor-password-123' } });
ok('la vecchia password non vale più dopo il reset', loginVecchiaPassword.status === 401, 'status ' + loginVecchiaPassword.status);
const loginReset = await call('login', { method: 'POST', body: { username: 'editor-rinominato', password: 'reset-password-789' } });
ok('accesso con la nuova password reimpostata', loginReset.status === 200, 'status ' + loginReset.status);

const spegni = await call('users/' + editorId, { method: 'PUT', cookie, body: { active: false } });
ok('admin disattiva l’account', spegni.status === 200, JSON.stringify(spegni.data));
const loginSpento = await call('login', { method: 'POST', body: { username: 'editor-rinominato', password: 'reset-password-789' } });
ok('account disattivato: accesso respinto', loginSpento.status === 401, 'status ' + loginSpento.status);
const riattiva = await call('users/' + editorId, { method: 'PUT', cookie, body: { active: true } });
ok('admin riattiva l’account', riattiva.status === 200, JSON.stringify(riattiva.data));
const loginRiattivato = await call('login', { method: 'POST', body: { username: 'editor-rinominato', password: 'reset-password-789' } });
const cookieTotp = (loginRiattivato.cookie.match(/__Host-arcamis_session=[^;]+/) || [])[0];
ok('accesso ripristinato dopo la riattivazione', loginRiattivato.status === 200 && !!cookieTotp, 'status ' + loginRiattivato.status);

// Verifica in due passaggi (TOTP).
const totpIniziale = await call('me/totp', { cookie: cookieTotp });
ok('TOTP inizialmente spento', totpIniziale.status === 200 && totpIniziale.data.active === false, JSON.stringify(totpIniziale.data));
const attivaSenzaSetup = await call('me/totp/enable', { method: 'POST', cookie: cookieTotp, body: { code: '123456' } });
ok('TOTP non si attiva senza configurazione', attivaSenzaSetup.status === 400, 'status ' + attivaSenzaSetup.status);
const setupTotp = await call('me/totp/setup', { method: 'POST', cookie: cookieTotp });
ok('setup TOTP restituisce segreto e collegamento', setupTotp.status === 200 && typeof setupTotp.data.secret === 'string' && setupTotp.data.secret.length > 0 && String(setupTotp.data.uri).startsWith('otpauth://totp/'), JSON.stringify(setupTotp.data));
const totpSecret = setupTotp.data.secret;
const attivaCodiceSbagliato = await call('me/totp/enable', { method: 'POST', cookie: cookieTotp, body: { code: '12' } });
ok('TOTP non si attiva con un codice non valido', attivaCodiceSbagliato.status === 400, 'status ' + attivaCodiceSbagliato.status);
const attivaTotp = await call('me/totp/enable', { method: 'POST', cookie: cookieTotp, body: { code: totpCode(totpSecret) } });
ok('TOTP attivato con il codice giusto', attivaTotp.status === 200, JSON.stringify(attivaTotp.data));
const totpDopo = await call('me/totp', { cookie: cookieTotp });
ok('TOTP risulta attivo', totpDopo.status === 200 && totpDopo.data.active === true, JSON.stringify(totpDopo.data));
const loginSenzaCodice = await call('login', { method: 'POST', body: { username: 'editor-rinominato', password: 'reset-password-789' } });
ok('login con TOTP attivo: manca il codice, respinto', loginSenzaCodice.status === 401, 'status ' + loginSenzaCodice.status);
const loginCodiceSbagliato = await call('login', { method: 'POST', body: { username: 'editor-rinominato', password: 'reset-password-789', code: totpCode(totpSecret, 10) } });
ok('login con TOTP attivo: codice sbagliato, respinto', loginCodiceSbagliato.status === 401, 'status ' + loginCodiceSbagliato.status);
const loginConCodice = await call('login', { method: 'POST', body: { username: 'editor-rinominato', password: 'reset-password-789', code: totpCode(totpSecret) } });
ok('login con TOTP attivo e codice giusto', loginConCodice.status === 200, JSON.stringify(loginConCodice.data));
const spegniSenzaCodice = await call('me/totp/disable', { method: 'POST', cookie: cookieTotp, body: { password: 'reset-password-789' } });
ok('TOTP non si spegne senza codice', spegniSenzaCodice.status === 403, 'status ' + spegniSenzaCodice.status);
const spegniPasswordErrata = await call('me/totp/disable', { method: 'POST', cookie: cookieTotp, body: { password: 'sbagliata-password-123', code: totpCode(totpSecret) } });
ok('TOTP non si spegne con la password sbagliata', spegniPasswordErrata.status === 403, 'status ' + spegniPasswordErrata.status);
const spegniTotp = await call('me/totp/disable', { method: 'POST', cookie: cookieTotp, body: { password: 'reset-password-789', code: totpCode(totpSecret) } });
ok('TOTP spento con password e codice giusti', spegniTotp.status === 200, JSON.stringify(spegniTotp.data));
const totpSpento = await call('me/totp', { cookie: cookieTotp });
ok('TOTP risulta spento', totpSpento.status === 200 && totpSpento.data.active === false, JSON.stringify(totpSpento.data));
const loginSenzaTotp = await call('login', { method: 'POST', body: { username: 'editor-rinominato', password: 'reset-password-789' } });
ok('login senza codice dopo aver spento il TOTP', loginSenzaTotp.status === 200, 'status ' + loginSenzaTotp.status);

const eliminato = await call('users/' + editorId, { method: 'DELETE', cookie });
ok('admin elimina l’account', eliminato.status === 200, JSON.stringify(eliminato.data));
const loginEliminato = await call('login', { method: 'POST', body: { username: 'editor-rinominato', password: 'reset-password-789' } });
ok('account eliminato: accesso respinto', loginEliminato.status === 401, 'status ' + loginEliminato.status);
const eliminaDiNuovo = await call('users/' + editorId, { method: 'DELETE', cookie });
ok('eliminare un account già assente dà 404', eliminaDiNuovo.status === 404, 'status ' + eliminaDiNuovo.status);

// Ruolo player: può usare solo Imprese & Licenze.
const creatoPlayer = await call('users', { method: 'POST', cookie, body: { username: 'player-smoke', password: 'player-password-123', role: 'player' } });
ok('creazione account player', creatoPlayer.status === 201, JSON.stringify(creatoPlayer.data));
const loginPlayer = await call('login', { method: 'POST', body: { username: 'player-smoke', password: 'player-password-123' } });
const cookiePlayer = (loginPlayer.cookie.match(/__Host-arcamis_session=[^;]+/) || [])[0];
ok('login player con ruolo player', loginPlayer.status === 200 && loginPlayer.data.role === 'player' && !!cookiePlayer, JSON.stringify(loginPlayer.data));
const playerMe = await call('me', { cookie: cookiePlayer });
ok('player legge il proprio profilo', playerMe.status === 200 && playerMe.data.role === 'player', JSON.stringify(playerMe.data));
const playerPlayers = await call('players', { cookie: cookiePlayer });
ok('player non accede ai dati del Registro (403)', playerPlayers.status === 403, 'status ' + playerPlayers.status);
const playerUsers = await call('users', { cookie: cookiePlayer });
ok('player non vede gli account del Registro (403)', playerUsers.status === 403, 'status ' + playerUsers.status);
const playerImpreseSess = await call('licenze/sessione', { cookie: cookiePlayer });
ok('player riconosciuto da Imprese come giocatore', playerImpreseSess.status === 200 && playerImpreseSess.data.utente && playerImpreseSess.data.utente.ruolo === 'giocatore' && playerImpreseSess.data.utente.soloImprese === true, JSON.stringify(playerImpreseSess.data));
const playerImprese = await call('licenze/imprese', { cookie: cookiePlayer });
ok('player accede alle Imprese', playerImprese.status === 200 && Array.isArray(playerImprese.data.imprese), JSON.stringify(playerImprese.data));

const root = await fetch(BASE + '/');
ok('pagina statica servita', root.status === 200 && (await root.text()).includes('Arcamis'));
const csp = root.headers.get('content-security-policy') || '';
ok('CSP locale consente immagini https', csp === '' || csp.includes('img-src') && csp.includes('https:'), csp);

console.log(failures ? failures + ' verifiche fallite' : 'tutte le verifiche superate');
process.exit(failures ? 1 : 0);
