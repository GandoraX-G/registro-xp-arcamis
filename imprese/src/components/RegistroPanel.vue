<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ChiusuraMese, Impresa } from '../lib/tipi'
import { formattaMo, formattaNumero } from '../lib/util'
import { scaricaTesto } from '../store/stato'

const props = defineProps<{ impresa: Impresa }>()

const chiusure = computed(() => [...props.impresa.chiusure].sort((a, b) => b.mese - a.mese))
const meseScelto = ref<number | null>(chiusure.value[0]?.mese ?? null)

watch(
  () => props.impresa.id,
  () => {
    meseScelto.value = chiusure.value[0]?.mese ?? null
  },
)

watch(chiusure, (lista) => {
  if (!lista.some((c) => c.mese === meseScelto.value)) meseScelto.value = lista[0]?.mese ?? null
})

const chiusura = computed<ChiusuraMese | null>(
  () => chiusure.value.find((c) => c.mese === meseScelto.value) ?? chiusure.value[0] ?? null,
)

interface RigaRegistro {
  etichetta: string
  importo: number
  totale?: boolean
}

function vociUscite(c: ChiusuraMese) {
  return [
    ...c.spese.map((v) => ({ voce: v.voce, importo: v.importo })),
    { voce: `Tassa Camera${c.esenteTassa ? ' (esente)' : ''}`, importo: c.tassaCamera },
  ]
}

function totaleSpeseDi(c: ChiusuraMese): number {
  return c.spese.reduce((s, v) => s + (Number(v.importo) || 0), 0)
}

function totaleUsciteDi(c: ChiusuraMese): number {
  return vociUscite(c).reduce((s, v) => s + (Number(v.importo) || 0), 0)
}

function riepilogoDi(c: ChiusuraMese): RigaRegistro[] {
  const righe: RigaRegistro[] = [
    { etichetta: 'Fatturato', importo: c.fatturato },
    { etichetta: 'Spese', importo: totaleSpeseDi(c) },
    { etichetta: `Tassa Camera${c.esenteTassa ? ' (esente)' : ''}`, importo: c.tassaCamera },
    { etichetta: 'Base', importo: c.base, totale: true },
  ]
  if (c.base >= 0) {
    righe.push(
      { etichetta: 'Fondo di Riserva', importo: c.quotaRiserva },
      { etichetta: 'Utile netto', importo: c.utileNetto },
      { etichetta: 'Quota per socio', importo: c.quotaSocio },
    )
  } else {
    righe.push({ etichetta: 'Perdita (nessuna percentuale)', importo: c.perdita })
    if (c.coperturaPerdita) {
      righe.push(
        { etichetta: 'Coperta dalla cassa', importo: c.coperturaPerdita.cassa },
        { etichetta: 'Coperta dal Fondo di Riserva', importo: c.coperturaPerdita.riserva },
        { etichetta: `Coperta dai soci (${formattaMo(c.coperturaPerdita.quotaSocio)} a testa)`, importo: c.coperturaPerdita.soci },
      )
    }
  }
  if (c.tassaVersata > 0) {
    righe.push({ etichetta: 'Versamento trimestrale Tassa Camera', importo: c.tassaVersata })
  }
  righe.push(
    { etichetta: 'Cassa dopo la chiusura', importo: c.cassaDopo, totale: true },
    { etichetta: 'Fondo di Riserva dopo la chiusura', importo: c.riservaDopo },
  )
  return righe
}

const uscite = computed(() => (chiusura.value ? vociUscite(chiusura.value) : []))
const totaleUscite = computed(() => (chiusura.value ? totaleUsciteDi(chiusura.value) : 0))
const riepilogo = computed<RigaRegistro[]>(() => (chiusura.value ? riepilogoDi(chiusura.value) : []))

function slug(valore: string): string {
  return (
    valore
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'impresa'
  )
}

function csvCella(valore: string): string {
  return /[;"\r\n]/.test(valore) ? `"${valore.replace(/"/g, '""')}"` : valore
}

function esportaCsv() {
  const c = chiusura.value
  if (!c) return
  const righe: string[][] = [
    ['Registro Entrate/Uscite', props.impresa.nome, `Mese ${c.mese}`],
    [],
    ['Mese', 'Tipo', 'Voce', 'Importo (Mo)'],
    ...c.entrate.map((v) => [String(c.mese), 'Entrata', v.voce, formattaNumero(v.importo)]),
    ...vociUscite(c).map((v) => [String(c.mese), 'Uscita', v.voce, formattaNumero(v.importo)]),
    [],
    ...riepilogo.value.map((r) => ['Riepilogo', '', r.etichetta, formattaNumero(r.importo)]),
  ]
  if (c.note) righe.push(['Note', '', c.note, ''])
  if (c.avvisi.length) {
    for (const a of c.avvisi) righe.push(['Avvisi', '', a, ''])
  }
  const contenuto = '\uFEFF' + righe.map((r) => r.map(csvCella).join(';')).join('\r\n')
  scaricaTesto(
    `registro-entrate-uscite-${slug(props.impresa.nome)}-mese-${c.mese}.csv`,
    contenuto,
    'text/csv;charset=utf-8',
  )
}

function esc(valore: unknown): string {
  return String(valore ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function righeTabella(voci: { voce: string; importo: number }[]): string {
  if (!voci.length) return '<tr><td colspan="2">Nessuna voce registrata.</td></tr>'
  return voci
    .map((v) => `<tr><td>${esc(v.voce)}</td><td class="num">${formattaMo(Number(v.importo) || 0)}</td></tr>`)
    .join('')
}

function htmlStampa(c: ChiusuraMese): string {
  const entrateHtml = righeTabella(c.entrate)
  const usciteHtml = righeTabella(vociUscite(c))
  const nome = esc(props.impresa.nome)
  const riepilogoHtml = riepilogoDi(c)
    .map((r) => `<tr${r.totale ? ' class="tot"' : ''}><td>${esc(r.etichetta)}</td><td class="num">${formattaMo(r.importo)}</td></tr>`)
    .join('\n')
  const note = c.note ? `<h2>Note del mese</h2><p class="note">${esc(c.note)}</p>` : ''
  const avvisi = c.avvisi.length
    ? `<h2>Avvisi</h2><ul class="note">${c.avvisi.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>`
    : ''
  const data = esc(new Date().toLocaleString('it-IT'))
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8" />
<title>Registro Entrate/Uscite — ${nome} — Mese ${c.mese}</title>
<style>
@page { size: A4; margin: 14mm; }
* { box-sizing: border-box; }
body { font-family: Georgia, 'Times New Roman', serif; color: #111; font-size: 12px; line-height: 1.45; margin: 0; }
.eyebrow { font: 600 9px Arial, sans-serif; letter-spacing: .14em; text-transform: uppercase; color: #7a5a17; margin: 0; }
h1 { font-size: 24px; font-weight: 500; margin: 4px 0 2px; }
.sub { color: #444; margin: 0 0 12px; }
.info { border-top: 1px solid #333; border-bottom: 1px solid #333; padding: 7px 0; margin-bottom: 14px; display: flex; flex-wrap: wrap; gap: 4px 18px; font-family: Arial, sans-serif; font-size: 11px; }
h2 { font-size: 14px; font-weight: 600; margin: 14px 0 5px; border-bottom: 1px solid #888; padding-bottom: 3px; }
table { width: 100%; border-collapse: collapse; font-family: Arial, sans-serif; font-size: 11px; margin-bottom: 8px; }
th, td { padding: 4px 5px; border-bottom: 1px solid #ccc; text-align: left; vertical-align: top; }
th { font-size: 9px; text-transform: uppercase; letter-spacing: .06em; color: #333; border-bottom: 1px solid #333; }
td.num, th.num { text-align: right; white-space: nowrap; }
tr.tot td { font-weight: bold; border-top: 1px solid #333; }
.note { font: 11px Arial, sans-serif; color: #333; margin: 4px 0 10px; white-space: pre-wrap; }
.footer { margin-top: 22px; border-top: 1px solid #333; padding-top: 6px; font-family: Arial, sans-serif; font-size: 9px; color: #555; display: flex; justify-content: space-between; gap: 12px; }
.firma { margin-top: 34px; display: flex; justify-content: space-between; gap: 40px; font-family: Arial, sans-serif; font-size: 10px; color: #333; }
.firma div { flex: 1; border-top: 1px solid #333; padding-top: 4px; }
</style>
</head>
<body>
<p class="eyebrow">Camera del Commercio · U.R.V.</p>
<h1>Registro Entrate/Uscite</h1>
<p class="sub">${nome} · Mese ${c.mese}</p>
<div class="info">
<span>Settore: ${esc(props.impresa.settore || '—')}</span>
<span>Livello: ${esc(props.impresa.livello)}</span>
<span>Mese di fondazione: ${esc(props.impresa.meseFondazione)}</span>
<span>Stato: ${props.impresa.stato === 'sciolta' ? 'Sciolta' : 'Attiva'}</span>
</div>
<h2>Entrate</h2>
<table>
<thead><tr><th>Voce</th><th class="num">Importo</th></tr></thead>
<tbody>
${entrateHtml}
<tr class="tot"><td>Totale entrate (fatturato)</td><td class="num">${formattaMo(c.fatturato)}</td></tr>
</tbody>
</table>
<h2>Uscite</h2>
<table>
<thead><tr><th>Voce</th><th class="num">Importo</th></tr></thead>
<tbody>
${usciteHtml}
<tr class="tot"><td>Totale uscite (spese + Tassa Camera)</td><td class="num">${formattaMo(totaleUsciteDi(c))}</td></tr>
</tbody>
</table>
<h2>Riepilogo della chiusura</h2>
<table>
<tbody>
${riepilogoHtml}
</tbody>
</table>
${note}
${avvisi}
<div class="firma">
<div>Il Responsabile dell'Impresa</div>
<div>Ufficio del Registro e della Vigilanza (U.R.V.)</div>
</div>
<div class="footer">
<span>Documento generato dal gestionale Imprese &amp; Licenze</span>
<span>${data}</span>
</div>
</body>
</html>`
}

function stampa() {
  const c = chiusura.value
  if (!c) return
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(iframe)
  const win = iframe.contentWindow
  if (!win) {
    iframe.remove()
    window.print()
    return
  }
  win.document.open()
  win.document.write(htmlStampa(c))
  win.document.close()
  win.focus()
  setTimeout(() => {
    win.print()
    setTimeout(() => iframe.remove(), 1000)
  }, 150)
}
</script>

<template>
  <template v-if="!impresa.chiusure.length">
    <section class="card">
      <h3>Registro Entrate/Uscite</h3>
      <p class="muto">
        Nessun mese chiuso. Le entrate e le uscite del mese compaiono qui dopo la conferma della chiusura mese.
      </p>
    </section>
  </template>

  <template v-else>
    <section class="card">
      <h3>Registro Entrate/Uscite</h3>
      <p class="piccolo muto">
        Scegli un mese chiuso per vedere il registro, stamparlo in formato pulito per l'U.R.V. o esportarlo in CSV.
      </p>
      <div class="campo-riga">
        <div class="campo">
          <label for="reg-mese">Mese</label>
          <select id="reg-mese" v-model.number="meseScelto">
            <option v-for="c in chiusure" :key="c.mese" :value="c.mese">
              Mese {{ c.mese }} · Fatturato {{ formattaMo(c.fatturato) }}
            </option>
          </select>
        </div>
      </div>
      <div class="riga">
        <button class="btn primario" @click="stampa">Stampa / Salva PDF</button>
        <button class="btn" @click="esportaCsv">Esporta CSV</button>
      </div>
    </section>

    <section v-if="chiusura" class="card registro-foglio">
      <div class="riga spuntata">
        <div>
          <div class="piccolo muto">CAMERA DEL COMMERCIO · U.R.V.</div>
          <h3>Registro Entrate/Uscite</h3>
          <div class="piccolo muto">{{ impresa.nome }} · Mese {{ chiusura.mese }}</div>
        </div>
        <span class="badge oro">{{ impresa.nome }}</span>
      </div>

      <div class="griglia due spazio-sopra">
        <div>
          <h4>Entrate</h4>
          <table class="tabella">
            <thead>
              <tr>
                <th>Voce</th>
                <th class="num">Importo</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(v, i) in chiusura.entrate" :key="`re-${i}`">
                <td>{{ v.voce }}</td>
                <td class="num">{{ formattaMo(v.importo) }}</td>
              </tr>
              <tr v-if="chiusura.entrate.length === 0">
                <td colspan="2" class="muto">Nessuna entrata registrata.</td>
              </tr>
              <tr class="totale">
                <td><strong>Totale entrate (fatturato)</strong></td>
                <td class="num"><strong>{{ formattaMo(chiusura.fatturato) }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div>
          <h4>Uscite</h4>
          <table class="tabella">
            <thead>
              <tr>
                <th>Voce</th>
                <th class="num">Importo</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(v, i) in uscite" :key="`ru-${i}`">
                <td>{{ v.voce }}</td>
                <td class="num">{{ formattaMo(v.importo) }}</td>
              </tr>
              <tr class="totale">
                <td><strong>Totale uscite (spese + Tassa Camera)</strong></td>
                <td class="num"><strong>{{ formattaMo(totaleUscite) }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <h4 class="spazio-sopra">Riepilogo della chiusura</h4>
      <table class="voci-calcolo">
        <tbody>
          <tr v-for="(r, i) in riepilogo" :key="i" :class="{ totale: r.totale }">
            <td>{{ r.etichetta }}</td>
            <td>{{ formattaMo(r.importo) }}</td>
          </tr>
        </tbody>
      </table>

      <p v-if="chiusura.note" class="piccolo spazio-sopra"><strong>Note del mese:</strong> {{ chiusura.note }}</p>
      <ul v-if="chiusura.avvisi.length" class="lista-pulita spazio-sopra">
        <li v-for="(a, i) in chiusura.avvisi" :key="i" class="piccolo">⚠️ {{ a }}</li>
      </ul>
    </section>
  </template>
</template>
