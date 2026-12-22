import { mouvement } from './mouvement'
import { emballer, type Paquet } from './paquet'
import type { Clip } from './types'

/*
 * Calcul du mouvement hors du fil de la page : elle reste fluide pendant ce temps.
 */

export interface Demande {
  id: number
  /** Le clip sans ses règles (elles contiennent des fonctions, qui ne se transmettent pas). */
  clip: Clip
}

export type Reponse = { id: number; paquet: Paquet } | { id: number; erreur: string }

addEventListener('message', (e: MessageEvent<Demande>) => {
  const { id, clip } = e.data
  let r: Reponse
  try {
    r = { id, paquet: emballer(mouvement(clip).poses) }
  } catch (x) {
    r = { id, erreur: String(x) }
  }
  postMessage(r)
})
