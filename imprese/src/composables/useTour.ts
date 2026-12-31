import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, type Ref } from 'vue'
import { sessione } from '../store/sessione'

export type VistaTour = 'home' | 'fondazione' | 'master' | 'alleanze'

interface PassoTour {
  titolo: string
  testo: string
  vista?: VistaTour
  selettore?: string
}

export interface OpzioniTour {
  eMaster: Ref<boolean> | { value: boolean }
  vistaAttuale: () => string
  vaiA: (nome: VistaTour) => void
}

export function useTour(opzioni: OpzioniTour) {
  const CHIAVE_TOUR = 'arcamis-imprese-tour-v1-'
  const tour = reactive({ attiva: false, indice: 0 })
  const tourBox = ref<{ left: number; top: number; width: number; height: number } | null>(null)
  const tourCard = ref<{ left: string; top: string }>({ left: '10px', top: '10px' })
  const cardTour = ref<HTMLElement | null>(null)
  let rafTour = 0

  const passiTour = computed<PassoTour[]>(() => {
    const base: PassoTour[] = [
      {
        titolo: 'Tutorial guidato',
        testo: 'Ti mostro in pochi passi come usare Imprese & Licenze. Segui le caselle illuminate e premi «Avanti».',
      },
      {
        titolo: 'Il menu',
        testo: 'Qui scegli la sezione: Imprese (le Imprese a cui sei collegato), Vista Master (solo il master) e Alleanze e JV.',
        selettore: '#nav-principale',
      },
      {
        titolo: 'Le Imprese',
        testo: 'Qui trovi le tue Imprese: ogni giocatore vede quelle collegate ai suoi soci, il master le vede tutte.',
        vista: 'home',
        selettore: '#sezione-imprese',
      },
      {
        titolo: 'Fonda una nuova Impresa',
        testo: 'Da qui parte la fondazione guidata: nome, settore, soci e patenti iniziali.',
        vista: 'home',
        selettore: '#nuova-impresa',
      },
      {
        titolo: 'Alleanze e Joint Venture',
        testo: 'Qui registri le alleanze commerciali e le Joint Venture tra le Imprese.',
        vista: 'alleanze',
        selettore: '#nav-alleanze',
      },
    ]
    if (opzioni.eMaster.value) {
      base.push(
        {
          titolo: 'La Vista Master',
          testo: 'Solo il master vede tutte le Imprese, collega i giocatori ai soci e assegna sanzioni.',
          vista: 'master',
          selettore: '#master-imprese',
        },
        {
          titolo: 'Giocatori e soci',
          testo: 'Collega ogni giocatore a un socio: da quel momento vede e gestisce l’Impresa.',
          vista: 'master',
          selettore: '#master-collegamenti',
        },
        {
          titolo: 'Il backup',
          testo: 'Esporta il backup JSON di Imprese, alleanze e Joint Venture. Le note private del master sono incluse.',
          vista: 'master',
          selettore: '#master-backup',
        },
      )
    }
    base.push(
      {
        titolo: 'Il tuo account',
        testo: '«✦ Guida» riapre questo tutorial. «Esci» chiude la sessione. «← Registro» riporta al Registro.',
        selettore: '#barra-account',
      },
      { titolo: 'Fine del tutorial', testo: 'Hai finito. Puoi riaprire la guida con «✦ Guida» in alto a destra.' },
    )
    return base
  })

  const ultimoPasso = computed(() => tour.indice >= passiTour.value.length - 1)

  function chiaveTour(): string {
    return CHIAVE_TOUR + (sessione.utente?.ruolo ?? 'giocatore')
  }

  function posizionaTour() {
    if (!tour.attiva) return
    const passo = passiTour.value[tour.indice]
    const el = passo?.selettore ? document.querySelector<HTMLElement>(passo.selettore) : null
    const vw = window.innerWidth
    const vh = window.innerHeight
    const cw = Math.min(340, vw - 20)
    if (!el) {
      tourBox.value = null
      tourCard.value = { left: `${(vw - cw) / 2}px`, top: `${Math.max(16, (vh - 200) / 2)}px` }
      return
    }
    const r = el.getBoundingClientRect()
    tourBox.value = { left: r.left - 6, top: r.top - 6, width: r.width + 12, height: r.height + 12 }
    const ch = cardTour.value?.offsetHeight ?? 180
    let top = r.bottom + 14
    if (top + ch > vh - 12) top = r.top - 14 - ch
    if (top < 12) top = Math.max(12, vh - ch - 12)
    let left = r.left + r.width / 2 - cw / 2
    left = Math.max(10, Math.min(left, vw - cw - 10))
    tourCard.value = { left: `${left}px`, top: `${top}px` }
  }

  async function mostraPasso(i: number) {
    const passo = passiTour.value[i]
    if (!passo) return
    if (passo.vista && opzioni.vistaAttuale() !== passo.vista) opzioni.vaiA(passo.vista)
    tour.indice = i
    await nextTick()
    const el = passo.selettore ? document.querySelector<HTMLElement>(passo.selettore) : null
    if (el) {
      el.scrollIntoView({
        block: 'center',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      })
    }
    let frames = 12
    cancelAnimationFrame(rafTour)
    const attendi = () => {
      posizionaTour()
      if (--frames > 0) rafTour = requestAnimationFrame(attendi)
    }
    rafTour = requestAnimationFrame(attendi)
  }

  function vaiPasso(i: number) {
    if (i < 0) return
    if (i >= passiTour.value.length) {
      chiudiTour(true)
      return
    }
    void mostraPasso(i)
  }

  function avviaTour() {
    if (tour.attiva) chiudiTour(false)
    tour.attiva = true
    tour.indice = 0
    window.addEventListener('scroll', posizionaTour, true)
    window.addEventListener('resize', posizionaTour)
    void mostraPasso(0)
  }

  function chiudiTour(visto: boolean) {
    if (visto && sessione.utente) {
      try {
        localStorage.setItem(chiaveTour(), '1')
      } catch {
        // Senza localStorage il tour si ripropone al prossimo accesso.
      }
    }
    cancelAnimationFrame(rafTour)
    window.removeEventListener('scroll', posizionaTour, true)
    window.removeEventListener('resize', posizionaTour)
    tour.attiva = false
    tour.indice = 0
    tourBox.value = null
    if (visto) opzioni.vaiA('home')
  }

  function forseAvviaTour() {
    if (!sessione.utente || tour.attiva) return
    try {
      if (localStorage.getItem(chiaveTour())) return
    } catch {
      // Procedi pure: il tour è solo un aiuto.
    }
    avviaTour()
  }

  function tastoGlobal(e: KeyboardEvent) {
    if (e.key === 'Escape' && tour.attiva && !document.querySelector('.velo')) chiudiTour(true)
  }

  onMounted(() => window.addEventListener('keydown', tastoGlobal))
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', tastoGlobal)
    window.removeEventListener('scroll', posizionaTour, true)
    window.removeEventListener('resize', posizionaTour)
    cancelAnimationFrame(rafTour)
  })

  return {
    tour,
    tourBox,
    tourCard,
    cardTour,
    passiTour,
    ultimoPasso,
    posizionaTour,
    vaiPasso,
    avviaTour,
    chiudiTour,
    forseAvviaTour,
  }
}
