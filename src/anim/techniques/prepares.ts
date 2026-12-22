import { GARDE_DEFAUT, TYPES_GARDE, type GardeConfig } from '../gardes'
import { mouvement } from '../mouvement'
import { emballer, type Paquet } from '../paquet'
import type { Variantes } from '../types'
import { CLIP_IDS, cleClip, getClip } from '.'

/*
 * Mouvements préparés à la construction du site : toutes les techniques, les trois départs, la
 * hauteur de garde par défaut et chaque variante. Les autres réglages sont calculés à la demande.
 */

export interface Prepare {
  id: string
  cfg: GardeConfig
  variantes: Variantes
  fichier: string
}

const nomFichier = (cle: string) => `mouvements/${cle.replace(/[^a-z0-9.]+/gi, '_')}.json`

export function mouvementsPrepares(): Prepare[] {
  return CLIP_IDS.flatMap((id) => {
    const choix: Variantes[] = [{}]
    for (const v of getClip(id)!.variantes ?? []) for (const o of v.options.slice(1)) choix.push({ [v.id]: o.id })
    return TYPES_GARDE.flatMap(({ id: depart }) =>
      choix.map((variantes) => {
        const cfg = { depart, hauteur: GARDE_DEFAUT.hauteur }
        return { id, cfg, variantes, fichier: nomFichier(cleClip(id, cfg, variantes)) }
      }),
    )
  })
}

/** Calcule un mouvement et le range pour le fichier. */
export const preparer = (p: Prepare): Paquet => emballer(mouvement(getClip(p.id, p.cfg, p.variantes)!).poses)

let noms: Set<string> | undefined

/** Fichier préparé pour un clip (clé donnée par `cleDe`), s'il existe. */
export function fichierMouvement(cle: string): string | undefined {
  noms ??= new Set(mouvementsPrepares().map((p) => p.fichier))
  const f = nomFichier(cle)
  return noms.has(f) ? f : undefined
}
