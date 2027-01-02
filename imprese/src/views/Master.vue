<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { api } from '../store/api'
import {
  aggiornaImpresa,
  caricaImprese,
  caricaTutto,
  messaggioErrore,
  rimuoviImpresaDalloStato,
  scaricaTesto,
  stato,
  trovaImpresa,
} from '../store/stato'
import type { Collegamento, Giocatore, Gravita, Impresa } from '../lib/tipi'
import {
  descrizioneGravita,
  descrizioneTermineLieve,
  esempiGravita,
  etichettaGravita,
  multaSanzione,
  segnalatoAllaCamera,
  sospensioneGraveAttiva,
  termineSanzioneLieve,
} from '../lib/sanzioni'
import { datiLivello, verificaUpgrade } from '../lib/requisiti'
import { nuovoValoreCorrezione, type CampoCorrezione } from '../lib/azioni'
import { formattaMo, regolamento } from '../lib/util'
import { datiPatente, siglePatenti } from '../lib/licenze'

const emit = defineEmits<{ apri: [id: string]; cambiato: [] }>()

const messaggio = ref('')
const errore = ref('')
const giocatori = ref<Giocatore[]>([])
const selezioneId = ref<string>(stato.imprese[0]?.id ?? '')
const noteMaster = ref('')
const collegamenti = ref<Collegamento[]>([])
const mappaSoci = reactive<Record<string, string>>({})
const patentiSocio = ref<Record<string, string[]>>({})
const sigle = siglePatenti()

function pulisci() {
  messaggio.value = ''
  errore.value = ''
}

function mostra(testo: string) {
  errore.value = ''
  messaggio.value = testo
}

// Se l'Impresa scelta non esiste più (per esempio dopo un'importazione) seleziona la prima disponibile.
watch(
  () => stato.imprese.map((i) => i.id),
  (ids) => {
    if (!ids.includes(selezioneId.value)) selezioneId.value = ids[0] ?? ''
  },
  { immediate: true },
)

const selezionata = computed<Impresa | undefined>(() => trovaImpresa(selezioneId.value))
const segnalate = computed(() => stato.imprese.filter((i) => segnalatoAllaCamera(i)))
const sanzioniVista = computed(() =>
  (selezionata.value?.sanzioni ?? []).map((sanzione) => ({ sanzione, termine: termineSanzioneLieve(sanzione) })),
)
const lieviScadute = computed(
  () =>
    sanzioniVista.value.filter(
      (r) => r.sanzione.gravita === 'lieve' && !r.sanzione.regolarizzata && r.termine?.scaduta,
    ).length,
)

/** Esegue un'azione del master, aggiorna l'Impresa e mostra gli avvisi. */
async function eseguiMaster(fn: (versione: number) => Promise<{ impresa: Impresa; avvisi: string[] }>, ok = 'Fatto.'): Promise<boolean> {
  if (!selezionata.value) return false
  pulisci()
  try {
    const r = await fn(selezionata.value.versione)
    aggiornaImpresa(r.impresa)
    messaggio.value = r.avvisi.join(' · ') || ok
    return true
  } catch (e) {
    errore.value = messaggioErrore(e)
    return false
  }
}

async function caricaGiocatori() {
  giocatori.value = (await api.giocatori()).giocatori
}

async function caricaDettaglio() {
  noteMaster.value = ''
  collegamenti.value = []
  for (const chiave of Object.keys(mappaSoci)) delete mappaSoci[chiave]
  patentiSocio.value = {}
  if (!selezioneId.value) return
  try {
    const r = await api.impresa(selezioneId.value)
    // L'Impresa nel dettaglio può essere più recente di quella in elenco.
    aggiornaImpresa(r.impresa)
    noteMaster.value = r.noteMaster ?? ''
    collegamenti.value = r.collegamenti ?? []
    for (const c of collegamenti.value) mappaSoci[c.socioId] = c.utenteId
    patentiSocio.value = Object.fromEntries(r.impresa.soci.map((s) => [s.id, s.patenti.map((p) => p.sigla)]))
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

onMounted(async () => {
  try {
    await Promise.all([caricaImprese(), caricaGiocatori()])
    await caricaDettaglio()
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
})

watch(selezioneId, caricaDettaglio)

// --- Collegamenti giocatori ↔ soci ---
const salvandoCollegamenti = ref(false)

async function salvaCollegamenti() {
  if (!selezionata.value) return
  pulisci()
  salvandoCollegamenti.value = true
  try {
    const imp = selezionata.value
    const lista = imp.soci.filter((s) => mappaSoci[s.id]).map((s) => ({ utenteId: mappaSoci[s.id], socioId: s.id }))
    const r = await api.collegamenti(imp.id, lista, imp.versione)
    aggiornaImpresa(r.impresa)
    collegamenti.value = r.collegamenti
    mostra('Collegamenti salvati.')
  } catch (e) {
    errore.value = messaggioErrore(e)
  } finally {
    salvandoCollegamenti.value = false
  }
}

// --- Patenti dei soci ---
function togglePatente(socioId: string, sigla: string) {
  const attuali = patentiSocio.value[socioId] ?? []
  patentiSocio.value = {
    ...patentiSocio.value,
    [socioId]: attuali.includes(sigla) ? attuali.filter((x) => x !== sigla) : [...attuali, sigla],
  }
}

async function salvaPatenti(socioId: string) {
  if (!selezionata.value) return
  await eseguiMaster((versione) => api.patenti(selezionata.value!.id, socioId, patentiSocio.value[socioId] ?? [], versione))
}

// --- Sanzioni ---
const gravita = ref<Gravita>('lieve')
const descrizione = ref('')
const gravitaLista: Gravita[] = ['lieve', 'grave', 'gravissima']

async function assegna() {
  if (!selezionata.value) return
  const ok = await eseguiMaster((versione) => api.sanzione(selezionata.value!.id, gravita.value, descrizione.value, versione))
  if (ok) descrizione.value = ''
}

function regolarizza(id: string) {
  if (selezionata.value) void eseguiMaster((versione) => api.regolarizza(selezionata.value!.id, id, versione))
}

function diventaGrave(id: string) {
  if (!selezionata.value) return
  if (!confirm('Trasformare questa sanzione Lieve in Grave? La multa diventa 200 Mo e contratti e affitti si fermano.')) return
  void eseguiMaster((versione) => api.sanzioneGrave(selezionata.value!.id, id, versione))
}

function pagaMulta(id: string) {
  if (selezionata.value) void eseguiMaster((versione) => api.multa(selezionata.value!.id, id, versione))
}

// --- Impostazioni ---
function setCamera(valore: boolean) {
  if (selezionata.value) void eseguiMaster((versione) => api.impostazioni(selezionata.value!.id, { approvazioneCamera: valore }, versione))
}

function setProduzioneFerma(valore: boolean) {
  if (selezionata.value) void eseguiMaster((versione) => api.impostazioni(selezionata.value!.id, { produzioneFerma: valore }, versione))
}

async function salvaNote() {
  if (!selezionata.value) return
  pulisci()
  try {
    const r = await api.impostazioni(selezionata.value.id, { noteMaster: noteMaster.value }, selezionata.value.versione)
    aggiornaImpresa(r.impresa)
    mostra('Note private del master salvate.')
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

// --- Correzione manuale ---
const correzione = reactive<{ campo: CampoCorrezione; delta: number; motivo: string }>({
  campo: 'cassa',
  delta: 0,
  motivo: '',
})

const etichetteCampo: Record<string, string> = {
  cassa: 'Cassa',
  riserva: 'Fondo di Riserva',
  tassaAccantonata: 'Tassa Camera accantonata',
  bonusCompetenza: 'Bonus Competenza del Responsabile',
}

const nuovoValore = computed(() =>
  selezionata.value ? nuovoValoreCorrezione(selezionata.value[correzione.campo], Number(correzione.delta) || 0, correzione.campo) : 0,
)

async function applicaCorrezione() {
  if (!selezionata.value) return
  const ok = await eseguiMaster((versione) =>
    api.correzione(selezionata.value!.id, { campo: correzione.campo, delta: Number(correzione.delta) || 0, motivo: correzione.motivo }, versione),
  )
  if (ok) {
    correzione.delta = 0
    correzione.motivo = ''
  }
}

// --- Annulla ultima chiusura ---
const motivoAnnullo = ref('')

async function annullaChiusura() {
  if (!selezionata.value) return
  if (!confirm(`Annullare l'ultima chiusura dell'Impresa "${selezionata.value.nome}"? Si torna al mese precedente.`)) return
  const ok = await eseguiMaster((versione) => api.annullaChiusura(selezionata.value!.id, motivoAnnullo.value, versione))
  if (ok) motivoAnnullo.value = ''
}

// --- Elimina Impresa ---
async function eliminaImpresa() {
  if (!selezionata.value) return
  const imp = selezionata.value
  if (!confirm(`Eliminare l'Impresa "${imp.nome}" per tutti? L'operazione non si può annullare.`)) return
  pulisci()
  try {
    await api.eliminaImpresa(imp.id)
    rimuoviImpresaDalloStato(imp.id)
    mostra('Impresa eliminata.')
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

// --- Backup ---
async function esportaBackup() {
  pulisci()
  try {
    const backup = await api.backup()
    const data = new Date().toISOString().slice(0, 10)
    scaricaTesto(`arcamis-backup-${data}.json`, JSON.stringify(backup, null, 2))
    mostra(
      `Backup esportato: ${backup.imprese.length} Imprese, ${backup.alleanze.length} alleanze, ${backup.jointVenture.length} Joint Venture. Gli account non sono inclusi.`,
    )
  } catch (e) {
    errore.value = messaggioErrore(e)
  }
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  pulisci()
  try {
    const testo = await file.text()
    let dati: unknown
    try {
      dati = JSON.parse(testo)
    } catch {
      throw new Error('Il file non è un JSON valido')
    }
    if (!confirm('Importare il backup? Tutte le Imprese, le alleanze e le Joint Venture attuali verranno sostituite. Gli account restano.')) {
      input.value = ''
      return
    }
    const esito = await api.importaBackup(dati)
    await caricaTutto()
    await caricaDettaglio()
    emit('cambiato')
    mostra(`Backup importato: ${esito.imprese} Imprese, ${esito.alleanze} alleanze, ${esito.jointVenture} Joint Venture.`)
  } catch (e) {
    errore.value = messaggioErrore(e)
  } finally {
    input.value = ''
  }
}

const upgrade = computed(() => (selezionata.value ? verificaUpgrade(selezionata.value) : null))
const correzioni = computed(() =>
  selezionata.value ? [...selezionata.value.storico].filter((e) => e.tipo === 'correzione' || e.tipo === 'sanzione').reverse() : [],
)
const ultimaChiusura = computed(() => {
  if (!selezionata.value || selezionata.value.chiusure.length === 0) return null
  return selezionata.value.chiusure[selezionata.value.chiusure.length - 1]
})
</script>

<template>
  <section class="card oro">
    <h2>Vista Master</h2>
    <p class="muto">
      Collega gli account ai soci, assegna sanzioni, approva la Camera e registra correzioni.
      Ogni modifica finisce nello storico dell'Impresa. Il tuo account vede tutte le Imprese.
      Gli account (utenti, ruoli, password, accessi) si gestiscono dal Registro: gli amministratori sono i master, gli altri account sono i giocatori.
    </p>
    <div class="riga">
      <button id="master-backup" class="btn" @click="esportaBackup">Esporta backup JSON</button>
      <label class="btn">
        Importa backup JSON
        <input type="file" accept=".json,application/json" hidden @change="onFile" />
      </label>
    </div>
    <p class="piccolo muto spazio-sopra">
      Il backup contiene Imprese (con note private), alleanze e Joint Venture. Gli account non sono inclusi.
    </p>
  </section>

  <div v-if="messaggio" class="avviso-box ok">{{ messaggio }}</div>
  <div v-if="errore" class="avviso-box errore">{{ errore }}</div>

  <!-- Imprese -->
  <section id="master-imprese" class="card">
    <h3>Imprese salvate ({{ stato.imprese.length }})</h3>
    <p v-if="stato.imprese.length === 0" class="muto">Nessuna Impresa. Un giocatore può fondarne una dalla sua schermata «Imprese», oppure importa un backup.</p>
    <div v-else class="campo">
      <label for="m-impresa">Scegli l'Impresa</label>
      <select id="m-impresa" v-model="selezioneId">
        <option v-for="i in stato.imprese" :key="i.id" :value="i.id">{{ i.nome }} — Liv. {{ i.livello }} · mese {{ i.meseCorrente }}</option>
      </select>
    </div>
    <div v-if="segnalate.length" class="avviso-box errore spazio-sopra">
      <strong>Soci segnalati alla Camera:</strong>
      <ul class="lista-pulita">
        <li v-for="i in segnalate" :key="i.id">{{ i.nome }}</li>
      </ul>
    </div>
  </section>

  <template v-if="selezionata">
    <section class="card">
      <div class="riga spuntata">
        <div>
          <h3>{{ selezionata.nome }}</h3>
          <div class="piccolo muto">
            Liv. {{ selezionata.livello }} · {{ datiLivello(selezionata.livello).nome }} · mese {{ selezionata.meseCorrente }} ·
            cassa {{ formattaMo(selezionata.cassa) }} · riserva {{ formattaMo(selezionata.riserva) }}
          </div>
        </div>
        <button class="btn piccolo primario" @click="emit('apri', selezionata.id)">Apri scheda</button>
      </div>
      <div class="riga spazio-sopra">
        <span v-if="selezionata.stato === 'sciolta'" class="badge ko">Sciolta</span>
        <span v-if="lieviScadute" class="badge ko">Sanzioni Lievi scadute: {{ lieviScadute }}</span>
        <span v-if="sospensioneGraveAttiva(selezionata, selezionata.meseCorrente)" class="badge avviso">Contratti e affitti sospesi</span>
        <span v-if="selezionata.produzioneFerma" class="badge avviso">Produzione ferma</span>
        <span v-if="selezionata.meseRimedio !== null" class="badge avviso">Rimedio requisiti entro mese {{ selezionata.meseRimedio }}</span>
      </div>
      <div v-if="upgrade && upgrade.livelloTarget !== null" class="piccolo muto spazio-sopra">
        Prossimo Livello: {{ upgrade.livelloTarget }} ({{ upgrade.nomeTarget }}) — requisiti mancanti:
        {{ upgrade.mancanti.length ? upgrade.mancanti.map((m) => m.etichetta).join('; ') : 'nessuno' }}
      </div>
    </section>

    <!-- Collegamenti giocatori -->
    <section id="master-collegamenti" class="card">
      <h3>Account e soci</h3>
      <p class="piccolo muto">
        Ogni socio può avere un solo account collegato. Un giocatore vede e gestisce l'Impresa solo se è collegato a un suo socio.
        I master vedono comunque tutte le Imprese.
      </p>
      <p v-if="giocatori.length === 0" class="muto">Nessun account attivo: crea prima un account dal Registro.</p>
      <div v-for="s in selezionata.soci" :key="s.id" class="campo">
        <label :for="`col-${s.id}`">{{ s.nome }} <span class="muto">· {{ s.mestiere || 'mestiere n/d' }}</span></label>
        <select :id="`col-${s.id}`" v-model="mappaSoci[s.id]">
          <option value="">— nessun account —</option>
          <option
            v-for="g in giocatori.filter((x) => !mappaSoci[s.id] || mappaSoci[s.id] === x.id || !Object.values(mappaSoci).includes(x.id))"
            :key="g.id"
            :value="g.id"
          >
            {{ g.username }}
          </option>
        </select>
      </div>
      <p class="piccolo muto">Collegati ora: {{ collegamenti.length ? collegamenti.map((c) => `${c.username} → ${selezionata!.soci.find((s) => s.id === c.socioId)?.nome ?? 'socio'}`).join(' · ') : 'nessuno' }}</p>
      <button class="btn primario" :disabled="salvandoCollegamenti" @click="salvaCollegamenti">
        {{ salvandoCollegamenti ? 'Salvataggio…' : 'Salva collegamenti' }}
      </button>
    </section>

    <!-- Patenti dei soci -->
    <section class="card">
      <h3>Patenti dei soci</h3>
      <p class="piccolo muto">
        Scegli quali patenti ha ogni socio. Le patenti già presenti mantengono le loro date; quelle nuove partono dal mese
        corrente (scadenza dopo {{ regolamento.tempo.patenteDurataMesi }} mesi). Nessun costo addebitato alla cassa.
        Ogni modifica finisce nello storico.
      </p>
      <div v-for="s in selezionata.soci" :key="`pat-${s.id}`" class="card">
        <div class="riga spuntata">
          <strong>{{ s.nome }}</strong>
          <span class="piccolo muto">{{ s.mestiere || 'mestiere n/d' }} · liv. {{ s.livelloMestiere }}</span>
        </div>
        <div class="riga">
          <label v-for="sigla in sigle" :key="sigla" class="etichetta-check">
            <input
              type="checkbox"
              :checked="(patentiSocio[s.id] ?? []).includes(sigla)"
              @change="togglePatente(s.id, sigla)"
            />
            <span>
              <strong>{{ sigla }}</strong> {{ datiPatente(sigla).nome }}
              <small v-if="s.patenti.some((p) => p.sigla === sigla)" class="muto">
                (fino al mese {{ s.patenti.find((p) => p.sigla === sigla)?.scadenzaMese }})
              </small>
            </span>
          </label>
        </div>
        <button class="btn piccolo primario" @click="salvaPatenti(s.id)">Salva patenti di {{ s.nome }}</button>
      </div>
    </section>

    <!-- Sanzioni -->
    <section class="card">
      <h3>Assegna una sanzione</h3>
      <div class="campo">
        <label for="m-gravita">Gravità</label>
        <select id="m-gravita" v-model="gravita">
          <option v-for="g in gravitaLista" :key="g" :value="g">{{ etichettaGravita(g) }}</option>
        </select>
        <small class="muto">{{ descrizioneGravita(gravita) }}</small>
      </div>
      <div class="campo">
        <label for="m-descrizione">Descrizione</label>
        <input id="m-descrizione" v-model="descrizione" type="text" placeholder="Scegli un esempio o scrivi la violazione" />
      </div>
      <div class="riga spazio-sotto">
        <button v-for="e in esempiGravita(gravita)" :key="e" class="btn piccolo" @click="descrizione = e">{{ e }}</button>
      </div>
      <button class="btn primario" @click="assegna">Assegna sanzione {{ etichettaGravita(gravita) }}</button>
      <p v-if="gravita === 'gravissima'" class="avviso-box errore spazio-sopra">
        Attenzione: la sanzione Gravissima scioglie l'Impresa, confisca la cassa e dà il Sigillo Spezzato ai soci.
      </p>
    </section>

    <section class="card">
      <h3>Sanzioni dell'Impresa</h3>
      <p v-if="sanzioniVista.length === 0" class="muto">Nessuna sanzione.</p>
      <div v-for="r in sanzioniVista" :key="r.sanzione.id" class="card">
        <div class="riga spuntata">
          <span :class="['badge', r.sanzione.gravita === 'lieve' ? 'avviso' : 'ko']">{{ etichettaGravita(r.sanzione.gravita) }}</span>
          <span class="piccolo muto">Mese {{ r.sanzione.mese }}</span>
        </div>
        <strong>{{ r.sanzione.descrizione }}</strong>
        <div class="piccolo muto">
          <template v-if="r.sanzione.regolarizzata">Regolarizzata</template>
          <template v-else-if="r.sanzione.gravita !== 'gravissima'">Da regolarizzare</template>
          <template v-else>Scioglimento e confisca già applicati</template>
          <template v-if="r.sanzione.gravita === 'lieve' && !r.sanzione.regolarizzata">
            · {{ descrizioneTermineLieve(r.sanzione) ?? `entro ${regolamento.sanzioni.lieve.giorniRegolarizzazione} giorni` }} · poi il master la trasforma in Grave
          </template>
          <template v-if="multaSanzione(r.sanzione) > 0"> · multa {{ formattaMo(multaSanzione(r.sanzione)) }} da pagare</template>
          <template v-else-if="r.sanzione.gravita !== 'gravissima'"> · multa pagata</template>
        </div>
        <p v-if="r.termine?.scaduta" class="avviso-box errore spazio-sopra">
          Termine scaduto: il master può trasformarla in Grave.
        </p>
        <div class="riga spazio-sopra" v-if="r.sanzione.gravita !== 'gravissima'">
          <button v-if="!r.sanzione.regolarizzata" class="btn piccolo primario" @click="regolarizza(r.sanzione.id)">Regolarizza</button>
          <button v-if="r.sanzione.gravita === 'lieve' && !r.sanzione.regolarizzata" class="btn piccolo pericolo" @click="diventaGrave(r.sanzione.id)">Diventa Grave</button>
          <button v-if="multaSanzione(r.sanzione) > 0" class="btn piccolo" @click="pagaMulta(r.sanzione.id)">Segna multa pagata</button>
        </div>
      </div>
    </section>

    <!-- Impostazioni -->
    <section class="card">
      <h3>Approvazione, produzione e note private</h3>
      <label class="etichetta-check">
        <input type="checkbox" :checked="selezionata.approvazioneCamera" @change="setCamera(($event.target as HTMLInputElement).checked)" />
        Approvazione della Camera (richiesta per il Livello 4)
      </label>
      <label class="etichetta-check">
        <input type="checkbox" :checked="selezionata.produzioneFerma" @change="setProduzioneFerma(($event.target as HTMLInputElement).checked)" />
        Produzione ferma in questo mese (rendite dei contratti a zero, Banco vietato)
      </label>
      <div class="campo spazio-sopra">
        <label for="m-note">Note private del master (i giocatori non le vedono)</label>
        <textarea id="m-note" v-model="noteMaster"></textarea>
      </div>
      <button class="btn" @click="salvaNote">Salva note</button>
    </section>

    <!-- Chiusura mese -->
    <section class="card">
      <h3>Chiusura mese</h3>
      <template v-if="ultimaChiusura">
        <p class="piccolo muto">
          Ultima chiusura: mese {{ ultimaChiusura.mese }} · fatturato {{ formattaMo(ultimaChiusura.fatturato) }} · base
          {{ formattaMo(ultimaChiusura.base) }}. Annullandola si torna al mese {{ ultimaChiusura.mese }} e cassa, riserva, sanzioni e
          requisiti tornano come prima della chiusura.
        </p>
        <div class="campo">
          <label for="m-annullo">Motivo (facoltativo, finisce nello storico)</label>
          <input id="m-annullo" v-model="motivoAnnullo" type="text" />
        </div>
        <button class="btn pericolo" @click="annullaChiusura">Annulla ultima chiusura (mese {{ ultimaChiusura.mese }})</button>
      </template>
      <p v-else class="muto">Nessuna chiusura registrata per questa Impresa.</p>
    </section>

    <!-- Correzione manuale -->
    <section class="card">
      <h3>Correzione manuale</h3>
      <div class="campo-riga">
        <div class="campo">
          <label for="m-campo">Valore da correggere</label>
          <select id="m-campo" v-model="correzione.campo">
            <option value="cassa">Cassa</option>
            <option value="riserva">Fondo di Riserva</option>
            <option value="tassaAccantonata">Tassa Camera accantonata</option>
            <option value="bonusCompetenza">Bonus Competenza del Responsabile</option>
          </select>
        </div>
        <div class="campo">
          <label for="m-delta">Variazione (Mo, anche negativa)</label>
          <input id="m-delta" v-model.number="correzione.delta" type="number" step="0.01" />
        </div>
      </div>
      <div class="campo">
        <label for="m-motivo">Motivo (obbligatorio, finisce nello storico)</label>
        <input id="m-motivo" v-model="correzione.motivo" type="text" />
      </div>
      <p class="piccolo muto">
        Valore attuale: {{ etichetteCampo[correzione.campo] }} = {{ selezionata[correzione.campo] }} → nuovo valore:
        {{ nuovoValore }}
      </p>
      <button class="btn primario" @click="applicaCorrezione">Registra correzione</button>
      <p class="piccolo muto spazio-sopra">Per correggere un rinnovo o un pagamento non segnato, usa anche «Segna multa pagata» o regolarizza le sanzioni.</p>
    </section>

    <section class="card">
      <h3>Sanzioni e correzioni nello storico</h3>
      <p v-if="correzioni.length === 0" class="muto">Nessun evento.</p>
      <ul v-else class="lista-pulita">
        <li v-for="e in correzioni" :key="e.id"><span class="badge">Mese {{ e.mese }}</span> {{ e.testo }}</li>
      </ul>
      <p class="piccolo muto spazio-sopra">
        Sanzioni Lievi: {{ regolamento.sanzioni.lieve.multa }} {{ regolamento.valuta }}. Gravi: {{ regolamento.sanzioni.grave.multa }}
        {{ regolamento.valuta }}.
      </p>
    </section>

    <section class="card">
      <h3>Elimina Impresa</h3>
      <p class="piccolo muto">Cancella l'Impresa per tutti i giocatori. Non si può annullare: prima esporta un backup.</p>
      <button class="btn pericolo" @click="eliminaImpresa">Elimina «{{ selezionata.nome }}»</button>
    </section>
  </template>
</template>
