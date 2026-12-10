/** Caméras du lecteur 3D. Ce module reste léger : les pages le lisent sans charger three.js. */
export const CAM_IDS = ['trois-quarts', 'profil', 'face', 'dessus', 'pratiquant', 'gros-plan'] as const
export type CamPreset = (typeof CAM_IDS)[number]

/** Caméra lue dans l'URL : une valeur inconnue donne la caméra par défaut au lieu de faire planter la page. */
export function camDepuis(v: string | null): CamPreset | undefined {
  return (CAM_IDS as readonly string[]).includes(v ?? '') ? (v as CamPreset) : undefined
}
