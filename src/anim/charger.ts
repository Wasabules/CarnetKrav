import { useEffect, useState } from 'react'
import { fixerMouvement, mouvement, mouvementPret } from './mouvement'
import type { Demande, Reponse } from './mouvement.worker'
import { deballer, type Paquet } from './paquet'
import { originalDe } from './sample'
import { cleDe } from './techniques'
import { fichierMouvement } from './techniques/prepares'
import type { Clip } from './types'

/*
 * Obtenir le mouvement d'un clip sans bloquer la page : fichier préparé à la construction du site
 * pour les réglages courants, sinon calcul dans un autre fil d'exécution.
 */

let ouvrier: Worker | undefined
let numero = 0
const attente = new Map<number, (r: Reponse) => void>()

function calculerAilleurs(clip: Clip): Promise<Paquet> {
  if (!ouvrier) {
    ouvrier = new Worker(new URL('./mouvement.worker.ts', import.meta.url), { type: 'module' })
    ouvrier.addEventListener('message', (e: MessageEvent<Reponse>) => {
      attente.get(e.data.id)?.(e.data)
      attente.delete(e.data.id)
    })
    // l'ouvrier n'a pas pu démarrer : tout ce qui attend sera calculé sur place
    ouvrier.addEventListener('error', () => {
      for (const [id, f] of attente) f({ id, erreur: 'calcul indisponible' })
      attente.clear()
      ouvrier = undefined
    })
  }
  const id = ++numero
  const demande: Demande = { id, clip: { ...clip, regles: undefined } }
  return new Promise((ok, ko) => {
    attente.set(id, (r) => ('paquet' in r ? ok(r.paquet) : ko(new Error(r.erreur))))
    ouvrier!.postMessage(demande)
  })
}

async function lireFichier(clip: Clip): Promise<Paquet | undefined> {
  const cle = cleDe(clip)
  const nom = import.meta.env.PROD && cle ? fichierMouvement(cle) : undefined
  if (!nom) return undefined
  const r = await fetch(`${import.meta.env.BASE_URL}${nom}?v=${__VERSION_MOUVEMENTS__}`)
  return r.ok ? ((await r.json()) as Paquet) : undefined
}

const enCours = new WeakMap<Clip, Promise<void>>()

/** Prépare le mouvement du clip ; après quoi le lire est immédiat. */
export function chargerMouvement(clip: Clip): Promise<void> {
  const base = originalDe(clip) ?? clip
  if (mouvementPret(base)) return Promise.resolve()
  let p = enCours.get(base)
  if (!p) {
    p = (async () => {
      for (const obtenir of [lireFichier, calculerAilleurs]) {
        try {
          const paquet = await obtenir(base)
          if (mouvementPret(base)) return
          if (!paquet) continue
          fixerMouvement(base, deballer(paquet))
          return
        } catch {
          // fichier périmé ou calcul indisponible : on passe au moyen suivant
        }
      }
      mouvement(base)
    })()
    enCours.set(base, p)
  }
  return p
}

/**
 * Le dernier clip dont le mouvement est prêt. Pendant qu'on prépare `clip`, on continue de montrer
 * le précédent ; `delai` (ms) évite de tout recalculer à chaque cran d'un curseur.
 */
export function useClipPret(clip: Clip, delai = 0): { clip: Clip | undefined; attend: boolean } {
  const [pret, setPret] = useState<Clip | undefined>(() => (mouvementPret(clip) ? clip : undefined))
  useEffect(() => {
    let perime = false
    const lancer = () => void chargerMouvement(clip).then(() => !perime && setPret(clip))
    if (mouvementPret(clip) || !delai) lancer()
    else {
      const id = setTimeout(lancer, delai)
      return () => {
        perime = true
        clearTimeout(id)
      }
    }
    return () => {
      perime = true
    }
  }, [clip, delai])
  return { clip: mouvementPret(clip) ? clip : pret, attend: !mouvementPret(clip) }
}
