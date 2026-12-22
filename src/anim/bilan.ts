import { ECART_ACCELERATION, poussee } from './bassin'
import { appuis, dansAppui, enveloppe, masses } from './corps'
import { CADENCE, PAS } from './courbes'
import { mouvement } from './mouvement'
import { scene, type Scene } from './scene'
import type { Clip } from './types'

/** Appui d'un acteur à l'instant `t` : où pousse le sol, et de combien ce point sort des pieds (m). */
export function bilanAppui(clip: Clip, acteur: string, t: number, lire: (t: number) => Scene = (x) => scene(clip, x)) {
  const m = mouvement(clip)
  const e = ECART_ACCELERATION
  const i = Math.round(t * CADENCE)
  const a = (k: number) => lire(Math.min(Math.max(k, 0), m.n - 1) * PAS).get(acteur)!.local
  const j = a(i)
  const p = poussee(masses(a(i - e)), masses(j), masses(a(i + e)), e * PAS, m.arretes(acteur, i))
  const poly = enveloppe(appuis(j).map((x) => [x.x, x.z]))
  const { marge } = dansAppui(poly, p.x, p.z)
  return { ...p, poly, dehors: Math.max(0, -marge) }
}
