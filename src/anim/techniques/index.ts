import { GARDE_DEFAUT, type GardeConfig } from '../gardes'
import type { Clip, Variantes } from '../types'
import { crochet } from './crochet'
import { defenseBatonCirculaire } from './defense-baton-circulaire'
import { defenseBatonHaut } from './defense-baton-haut'
import { directArriere } from './direct-arriere'
import { directAvant } from './direct-avant'
import { enchainementDirects, enchainementTrois } from './enchainements'
import { garde } from './garde'
import { ctx, type Ctx } from './outils'
import { uppercut } from './uppercut'

/*
 * Registre des techniques animées : une technique = un fichier de ce dossier, qui construit
 * son clip à partir de la garde choisie (voir outils.ts).
 */

const BUILDERS: Record<string, (c: Ctx) => Clip> = {
  garde,
  'direct-avant': directAvant,
  'direct-arriere': directArriere,
  uppercut,
  crochet,
  'enchainement-directs': enchainementDirects,
  'enchainement-direct-direct-uppercut': enchainementTrois,
  'defense-baton-circulaire': defenseBatonCirculaire,
  'defense-baton-haut': defenseBatonHaut,
}

export const CLIP_IDS = Object.keys(BUILDERS)

const cache = new Map<string, Clip>()

/** Clip construit pour une garde et des variantes données (garde par défaut si rien n'est précisé). */
export function getClip(id: string, cfg: GardeConfig = GARDE_DEFAUT, v: Variantes = {}): Clip | undefined {
  const build = BUILDERS[id]
  if (!build) return undefined
  const hauteur = Math.round(Math.min(1, Math.max(0, cfg.hauteur)) * 100) / 100
  const variantes = Object.entries(v)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, x]) => `${k}=${x}`)
    .join('&')
  const key = `${id}|${cfg.depart}|${hauteur}|${variantes}`
  let clip = cache.get(key)
  if (!clip) {
    clip = build(ctx({ depart: cfg.depart, hauteur }, v))
    if (cache.size > 300) cache.clear()
    cache.set(key, clip)
  }
  return clip
}
