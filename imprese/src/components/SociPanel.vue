<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { Impresa, Ruolo, Sigla } from '../lib/tipi'
import { azioneImpresa, messaggioErrore } from '../store/stato'
import { costoPatente, patenteDelSocio, patenteValida, rinnovoAnnullabile, siglePatenti } from '../lib/licenze'
import { parteCassaUscita, votiNecessari } from '../lib/soci'
import { formattaMo, regolamento } from '../lib/util'

const props = defineProps<{ impresa: Impresa }>()

const messaggio = ref('')
const errore = ref('')
const sigle = siglePatenti()
const ruoli: { valore: Ruolo; testo: string }[] = [
  { valore: 'responsabile', testo: 'Responsabile' },
  { valore: 'contabile', testo: 'Addetto contabilità' },
  { valore: 'socio', testo: 'Socio' },
]

const numeroSoci = computed(() => props.impresa.soci.length)
const votiRichiesti = computed(() => votiNecessari(numeroSoci.value))
const quotaUscita = computed(() => parteCassaUscita(props.impresa.cassa, numeroSoci.value))

/** Invia un'azione al server; true se è riuscita. */
async function esegui(tipo: string, dati: Record<string, unknown>, ok: string): Promise<boolean> {
  messaggio.value = ''
  errore.value = ''
  try {
    const r = await azioneImpresa(props.impresa.id, tipo, dati)
    messaggio.value = r.avvisi.join(' · ') || ok
    return true
  } catch (e) {
    errore.value = messaggioErrore(e)
    return false
  }
}

function statoPatente(socio: Impresa['soci'][number], sigla: Sigla) {
  const p = patenteDelSocio(socio, sigla)
  if (!p) return { tipo: 'mancante' as const, scadenzaMese: null }
  const valida = patenteValida(p, props.impresa.meseCorrente)
  return { tipo: valida ? ('valida' as const) : ('scaduta' as const), scadenzaMese: p.scadenzaMese }
}

function rilascia(socio: Impresa['soci'][number], sigla: Sigla) {
  const costo = costoPatente(props.impresa, sigla)
  if (!confirm(`Rilasciare la patente ${sigla} a ${socio.nome}? Costo ${formattaMo(costo)} dalla cassa.`)) return
  esegui('rilasciaPatente', { socioId: socio.id, sigla }, 'Patente rilasciata.')
}

function rinnova(socio: Impresa['soci'][number], sigla: Sigla) {
  const p = patenteDelSocio(socio, sigla)
  const costo = costoPatente(props.impresa, sigla)
  const scadenza = Math.max(p?.scadenzaMese ?? props.impresa.meseCorrente, props.impresa.meseCorrente) + regolamento.tempo.patenteDurataMesi
  if (!confirm(`Rinnovare la patente ${sigla} di ${socio.nome}? Costo ${formattaMo(costo)} dalla cassa. Nuova scadenza: mese ${scadenza}.`)) return
  esegui('rinnovaPatente', { socioId: socio.id, sigla }, 'Patente rinnovata.')
}

function annullaRinnovo(socio: Impresa['soci'][number], sigla: Sigla) {
  if (!confirm(`Annullare il rinnovo della patente ${sigla} di ${socio.nome}? La scadenza torna come prima e il costo viene restituito alla cassa.`)) return
  esegui('annullaRinnovoPatente', { socioId: socio.id, sigla }, 'Rinnovo annullato.')
}

// Nuovo socio
const nuovo = reactive<{ nome: string; mestiere: string; livelloMestiere: number; ruolo: Ruolo; voti: number }>({
  nome: '',
  mestiere: '',
  livelloMestiere: 1,
  ruolo: 'socio',
  voti: 0,
})

async function aggiungi() {
  const ok = await esegui(
    'aggiungiSocio',
    {
      nome: nuovo.nome,
      mestiere: nuovo.mestiere,
      livelloMestiere: Number(nuovo.livelloMestiere) || 1,
      ruolo: nuovo.ruolo,
      votiFavorevoli: Number(nuovo.voti) || 0,
    },
    'Socio aggiunto.',
  )
  if (ok) {
    nuovo.nome = ''
    nuovo.mestiere = ''
    nuovo.livelloMestiere = 1
    nuovo.ruolo = 'socio'
    nuovo.voti = 0
  }
}

// Uscita socio
const uscita = ref<{ socioId: string; motivo: 'dimissioni' | 'voto'; voti: number } | null>(null)

function apriUscita(socioId: string) {
  uscita.value = uscita.value?.socioId === socioId ? null : { socioId, motivo: 'dimissioni', voti: 0 }
}

async function confermaUscita() {
  if (!uscita.value) return
  const u = uscita.value
  const ok = await esegui('rimuoviSocio', { socioId: u.socioId, motivo: u.motivo, votiFavorevoli: Number(u.voti) || 0 }, 'Socio rimosso.')
  if (ok) uscita.value = null
}
</script>

<template>
  <div v-if="messaggio" class="avviso-box ok">{{ messaggio }}</div>
  <div v-if="errore" class="avviso-box errore">{{ errore }}</div>

  <section class="card">
    <h3>Soci ({{ numeroSoci }})</h3>
    <p class="piccolo muto">
      Voto per ingresso o uscita: almeno {{ regolamento.soci.quorumVoto.numeratore }}/{{ regolamento.soci.quorumVoto.denominatore }}
      dei soci, per eccesso. Ora servono <strong>{{ votiRichiesti }} voti favorevoli</strong> su {{ numeroSoci }} soci.
      Le dimissioni non richiedono voto. Chi esce riceve la sua parte uguale della cassa ({{ formattaMo(quotaUscita) }}),
      Riserva e sede restano all'Impresa.
    </p>

    <div class="soci-grid">
      <div v-for="socio in impresa.soci" :key="socio.id" class="card">
        <div class="riga spuntata">
          <strong>{{ socio.nome }}</strong>
          <button class="btn piccolo pericolo" @click="apriUscita(socio.id)">
            {{ uscita?.socioId === socio.id ? 'Annulla' : 'Rimuovi' }}
          </button>
        </div>
        <div class="piccolo muto">{{ socio.mestiere || 'mestiere n/d' }} · livello mestiere {{ socio.livelloMestiere }}</div>

        <div class="campo spazio-sopra">
          <label :for="`ruolo-${socio.id}`">Ruolo</label>
          <select
            :id="`ruolo-${socio.id}`"
            :value="socio.ruolo"
            @change="esegui('cambiaRuolo', { socioId: socio.id, ruolo: ($event.target as HTMLSelectElement).value }, 'Ruolo aggiornato.')"
          >
            <option v-for="r in ruoli" :key="r.valore" :value="r.valore">{{ r.testo }}</option>
          </select>
        </div>

        <h4>Patenti</h4>
        <ul class="lista-pulita">
          <li v-for="sigla in sigle" :key="sigla">
            <div class="riga spuntata">
              <span>
                <strong>{{ sigla }}</strong>
                <template v-if="statoPatente(socio, sigla).tipo === 'mancante'">
                  <span class="badge">assente</span>
                </template>
                <template v-else-if="statoPatente(socio, sigla).tipo === 'valida'">
                  <span class="badge ok">valida fino al mese {{ statoPatente(socio, sigla).scadenzaMese }}</span>
                </template>
                <template v-else>
                  <span class="badge ko">scaduta dal mese {{ statoPatente(socio, sigla).scadenzaMese }}</span>
                </template>
              </span>
              <span>
                <button
                  v-if="statoPatente(socio, sigla).tipo === 'mancante'"
                  class="btn piccolo"
                  @click="rilascia(socio, sigla)"
                >
                  Rilascia · {{ formattaMo(costoPatente(impresa, sigla)) }}
                </button>
                <template v-else>
                  <button class="btn piccolo" @click="rinnova(socio, sigla)">
                    Rinnova · {{ formattaMo(costoPatente(impresa, sigla)) }}
                  </button>
                  <button
                    v-if="rinnovoAnnullabile(impresa, socio.id, sigla)"
                    class="btn piccolo"
                    @click="annullaRinnovo(socio, sigla)"
                  >
                    Annulla rinnovo
                  </button>
                </template>
              </span>
            </div>
          </li>
        </ul>
        <div v-if="uscita?.socioId === socio.id" class="card spazio-sopra">
          <h4>Uscita di {{ socio.nome }}</h4>
          <div class="riga spazio-sotto">
            <label class="etichetta-check">
              <input v-model="uscita.motivo" type="radio" value="dimissioni" /> Dimissioni (nessun voto)
            </label>
            <label class="etichetta-check">
              <input v-model="uscita.motivo" type="radio" value="voto" /> Voto dei soci
            </label>
          </div>
          <div v-if="uscita.motivo === 'voto'" class="campo">
            <label :for="`voti-uscita-${socio.id}`">Voti favorevoli (servono {{ votiRichiesti }} su {{ numeroSoci }})</label>
            <input :id="`voti-uscita-${socio.id}`" v-model.number="uscita.voti" type="number" min="0" :max="numeroSoci" step="1" />
          </div>
          <p class="piccolo">Rimborso cassa: <strong>{{ formattaMo(quotaUscita) }}</strong> (parte uguale della cassa).</p>
          <button class="btn pericolo piccolo" @click="confermaUscita">Conferma uscita</button>
        </div>
      </div>
    </div>

    <details class="spazio-sopra">
      <summary>Cosa permette ogni patente</summary>
      <ul class="lista-pulita piccolo">
        <li v-for="p in regolamento.patenti" :key="p.sigla">
          <strong>{{ p.sigla }} — {{ p.nome }}:</strong> {{ p.permette }}. <span class="muto">Limiti: {{ p.limiti }}.</span>
        </li>
      </ul>
    </details>
  </section>

  <section class="card">
    <h3>Ingresso di un nuovo socio</h3>
    <p class="piccolo muto">
      Serve il voto favorevole di {{ votiRichiesti }} soci su {{ numeroSoci }}. Le patenti si rilasciano dalla scheda del socio dopo l'ingresso.
    </p>
    <div class="campo-riga">
      <div class="campo">
        <label for="ns-nome">Nome</label>
        <input id="ns-nome" v-model="nuovo.nome" type="text" />
      </div>
      <div class="campo">
        <label for="ns-mestiere">Mestiere</label>
        <input id="ns-mestiere" v-model="nuovo.mestiere" type="text" />
      </div>
      <div class="campo">
        <label for="ns-livello">Livello mestiere</label>
        <input id="ns-livello" v-model.number="nuovo.livelloMestiere" type="number" min="1" :max="regolamento.mestieri.livelloMassimo" step="1" />
      </div>
    </div>
    <div class="campo-riga">
      <div class="campo">
        <label for="ns-ruolo">Ruolo</label>
        <select id="ns-ruolo" v-model="nuovo.ruolo">
          <option v-for="r in ruoli" :key="r.valore" :value="r.valore">{{ r.testo }}</option>
        </select>
      </div>
      <div class="campo">
        <label for="ns-voti">Voti favorevoli (servono {{ votiRichiesti }})</label>
        <input id="ns-voti" v-model.number="nuovo.voti" type="number" min="0" :max="numeroSoci" step="1" />
      </div>
    </div>
    <button class="btn primario" @click="aggiungi">Aggiungi socio</button>
  </section>
</template>
