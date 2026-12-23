import { GARDE_DEFAUT, type GardeConfig } from '../gardes'
import type { Clip, Variantes } from '../types'
import { crochet } from './crochet'
import { defenseBatonCirculaire } from './defense-baton-circulaire'
import { defenseBatonHaut } from './defense-baton-haut'
import { deplacements } from './deplacements'
import { directArriere } from './direct-arriere'
import { directAvant } from './direct-avant'
import { enchainementDirects, enchainementTrois } from './enchainements'
import { garde } from './garde'
import { lowKick } from './low-kick'
import { ctx, type Ctx } from './outils'
import { uppercut } from './uppercut'

/*
 * Registre des techniques animées : une technique = un fichier de ce dossier, qui construit
 * son clip à partir de la garde choisie (voir outils.ts).
 */

const BUILDERS: Record<string, (c: Ctx) => Clip> = {
  garde,
  deplacements,
  'direct-avant': directAvant,
  'direct-arriere': directArriere,
  uppercut,
  crochet,
  'low-kick': lowKick,
  'enchainement-directs': enchainementDirects,
  'enchainement-direct-direct-uppercut': enchainementTrois,
  'defense-baton-circulaire': defenseBatonCirculaire,
  'defense-baton-haut': defenseBatonHaut,
}

export const CLIP_IDS = Object.keys(BUILDERS)

const cache = new Map<string, Clip>()

const cles = new WeakMap<Clip, string>()

/** Ce qui identifie un clip : technique, garde et variantes. */
export function cleClip(id: string, cfg: GardeConfig, v: Variantes = {}): string {
  const hauteur = Math.round(Math.min(1, Math.max(0, cfg.hauteur)) * 100) / 100
  const variantes = Object.entries(v)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, x]) => `${k}=${x}`)
    .join('&')
  return `${id}|${cfg.depart}|${hauteur}|${variantes}`
}

/** Clé d'un clip venu de `getClip` ; rien pour un clip modifié à la main (atelier). */
export const cleDe = (clip: Clip): string | undefined => cles.get(clip)

/** Clip construit pour une garde et des variantes données (garde par défaut si rien n'est précisé). */
export function getClip(id: string, cfg: GardeConfig = GARDE_DEFAUT, v: Variantes = {}): Clip | undefined {
  const build = BUILDERS[id]
  if (!build) return undefined
  const key = cleClip(id, cfg, v)
  let clip = cache.get(key)
  if (!clip) {
    const hauteur = Math.round(Math.min(1, Math.max(0, cfg.hauteur)) * 100) / 100
    clip = build(ctx({ depart: cfg.depart, hauteur }, v))
    if (cache.size > 300) cache.clear()
    cache.set(key, clip)
    // une variante laissée à son choix par défaut ne change rien au mouvement
    const parDefaut = new Set((clip.variantes ?? []).map((x) => `${x.id}=${x.options[0].id}`))
    cles.set(clip, cleClip(id, cfg, Object.fromEntries(Object.entries(v).filter(([k, x]) => !parDefaut.has(`${k}=${x}`)))))
  }
  return clip
}
