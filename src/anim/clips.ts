import { GARDE_DEFAUT, gardeActive } from './gardes'
import { CLIP_IDS, getClip } from './techniques'
import type { Clip, Pose } from './types'

/*
 * Point d'entrée des animations. Chaque technique est décrite dans son propre fichier,
 * dans le dossier techniques/ ; ce module garde l'interface publique.
 * À faire valider par un instructeur diplômé avant toute publication large.
 */

export { pose } from './gardes'
export { CLIP_IDS, getClip }

/** Garde active par défaut (poings à hauteur des épaules). */
export const GARDE: Pose = gardeActive(GARDE_DEFAUT.hauteur)

/** Clips construits avec la garde par défaut. */
export const CLIPS: Record<string, Clip> = Object.fromEntries(CLIP_IDS.map((id) => [id, getClip(id)!]))
