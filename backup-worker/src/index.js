// Backup automatico del database D1 del Registro XP Arcamis.
// Ogni notte esporta un dump SQL completo con l'API D1, lo salva nel bucket R2
// e aggiorna settings.last_backup_at, così l'Admin può mostrare l'avviso.

const PREFISSO_R2 = 'd1/';
const MAX_TENTATIVI = 30;
const ATTESA_MS = 1000;

function attesa(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function chiamaExportD1(env, payload) {
  const url =
    'https://api.cloudflare.com/client/v4/accounts/' +
    encodeURIComponent(env.CLOUDFLARE_ACCOUNT_ID) +
    '/d1/database/' +
    encodeURIComponent(env.D1_DATABASE_ID) +
    '/export';
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.CLOUDFLARE_API_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  let dati = null;
  try {
    dati = await res.json();
  } catch {
    // Gestito sotto con il messaggio HTTP.
  }
  if (!res.ok || !dati || dati.success === false) {
    const dettaglio = dati && Array.isArray(dati.errors) && dati.errors[0] && dati.errors[0].message;
    throw new Error('Export D1 fallito: ' + (dettaglio || 'HTTP ' + res.status));
  }
  if (!dati.result) throw new Error('Export D1: risposta senza result.');
  return dati.result;
}

function filePronto(stato) {
  if (stato.signed_url) return { signed_url: stato.signed_url, filename: stato.filename || '' };
  if (stato.result && stato.result.signed_url) {
    return { signed_url: stato.result.signed_url, filename: stato.result.filename || stato.filename || '' };
  }
  return null;
}

async function eseguiBackup(env) {
  const mancanti = [];
  if (!String(env.CLOUDFLARE_ACCOUNT_ID || '').trim()) mancanti.push('CLOUDFLARE_ACCOUNT_ID');
  if (!String(env.CLOUDFLARE_API_TOKEN || '').trim()) mancanti.push('CLOUDFLARE_API_TOKEN');
  if (!String(env.D1_DATABASE_ID || '').trim()) mancanti.push('D1_DATABASE_ID');
  if (mancanti.length) throw new Error('Configurazione del backup mancante: ' + mancanti.join(', '));
  if (!env.BACKUP_BUCKET) throw new Error('Binding R2 BACKUP_BUCKET mancante.');
  if (!env.DB) throw new Error('Binding D1 DB mancante.');

  const primo = await chiamaExportD1(env, { output_format: 'polling' });
  const bookmark = String(primo.at_bookmark || '');
  if (!bookmark) throw new Error('Export D1: manca at_bookmark.');

  let file = null;
  for (let tentativo = 0; tentativo < MAX_TENTATIVI; tentativo++) {
    const stato = tentativo === 0 ? primo : await chiamaExportD1(env, { output_format: 'polling', current_bookmark: bookmark });
    if (stato.status === 'error') {
      throw new Error('Export D1 fallito: ' + (stato.error || 'errore sconosciuto'));
    }
    file = filePronto(stato);
    if (file) break;
    if (tentativo < MAX_TENTATIVI - 1) await attesa(ATTESA_MS);
  }
  if (!file) throw new Error('Export D1 non completato entro il tempo previsto.');

  const dump = await fetch(file.signed_url);
  if (!dump.ok) throw new Error('Download del dump D1 fallito: HTTP ' + dump.status);
  const contenuto = await dump.arrayBuffer();
  if (!contenuto || contenuto.byteLength === 0) throw new Error('Il dump D1 è vuoto.');

  const adesso = new Date();
  const giorno = adesso.toISOString().slice(0, 10);
  const chiave = PREFISSO_R2 + 'arcamis-register-' + giorno + '.sql';
  await env.BACKUP_BUCKET.put(chiave, contenuto, {
    httpMetadata: { contentType: 'application/sql; charset=utf-8' },
    customMetadata: {
      database: 'arcamis-register',
      exportedAt: adesso.toISOString(),
      filename: file.filename,
    },
  });
  await env.DB.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('last_backup_at',?)")
    .bind(adesso.toISOString())
    .run();

  const esito = { ok: true, file: chiave, bytes: contenuto.byteLength, at: adesso.toISOString() };
  console.log(JSON.stringify(esito));
  return esito;
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(eseguiBackup(env));
  },
  async fetch() {
    return new Response('Backup automatico del Registro XP Arcamis: parte dal cron notturno.', {
      status: 200,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  },
};
