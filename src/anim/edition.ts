import type { Clip, Key, Pose, Vec3 } from './types'

/*
 * Édition des clips (atelier) : modifications immuables des clés et export en TypeScript,
 * prêt à coller dans un fichier de technique (src/anim/techniques/).
 */

export type Effecteur = 'handL' | 'handR' | 'footL' | 'footR' | 'hips'

export const EFFECTEURS: { id: Effecteur; label: string }[] = [
  { id: 'handL', label: 'Main G' },
  { id: 'handR', label: 'Main D' },
  { id: 'hips', label: 'Bassin' },
  { id: 'footL', label: 'Pied G' },
  { id: 'footR', label: 'Pied D' },
]

function avecCles(clip: Clip, acteur: string, f: (keys: Key[]) => Key[]): Clip {
  return { ...clip, acteurs: clip.acteurs.map((a) => (a.id === acteur ? { ...a, keys: f(a.keys) } : a)) }
}

export function avecPose(clip: Clip, acteur: string, index: number, pose: Pose): Clip {
  return avecCles(clip, acteur, (keys) => keys.map((k, i) => (i === index ? { ...k, pose } : k)))
}

/** Déplace la cible d'un effecteur (position dans le repère de l'acteur, ou décalage si la main est accrochée). */
export function deplacer(pose: Pose, e: Effecteur, pos: Vec3): Pose {
  return { ...pose, [e]: { ...pose[e], pos } }
}

/** Ajoute une clé à l'instant `t` (les clés restent triées) ; renvoie son index. */
export function ajouterCle(clip: Clip, acteur: string, t: number, pose: Pose): { clip: Clip; index: number } {
  let index = 0
  const c = avecCles(clip, acteur, (keys) => {
    const out = keys.filter((k) => Math.abs(k.t - t) > 1e-6)
    index = out.findIndex((k) => k.t > t)
    if (index < 0) index = out.length
    out.splice(index, 0, { t, pose })
    return out
  })
  return { clip: c, index }
}

/** Supprime une clé (on en garde toujours au moins une). */
export function supprimerCle(clip: Clip, acteur: string, index: number): Clip {
  return avecCles(clip, acteur, (keys) => (keys.length <= 1 ? keys : keys.filter((_, i) => i !== index)))
}

/** Change l'instant d'une clé, sans la faire passer avant la précédente ni après la suivante. */
export function deplacerCle(clip: Clip, acteur: string, index: number, t: number): Clip {
  return avecCles(clip, acteur, (keys) => {
    const min = index > 0 ? keys[index - 1].t + 0.01 : 0
    const max = index < keys.length - 1 ? keys[index + 1].t - 0.01 : clip.duree
    const tt = Math.round(Math.min(max, Math.max(min, t)) * 100) / 100
    return keys.map((k, i) => (i === index ? { ...k, t: tt } : k))
  })
}

// ---------------------------------------------------------------------------
// Export TypeScript
// ---------------------------------------------------------------------------

const arrondi = (x: number, n: number) => {
  const r = Math.round(x * 10 ** n) / 10 ** n
  return Object.is(r, -0) ? 0 : r
}

/** Distances au millimètre, angles au dixième de degré. */
const ENMETRES = new Set(['pos', 'elbow', 'pad', 'hausse', 'avance', 't'])

function valeur(v: unknown, cle: string): string {
  if (typeof v === 'number') return String(arrondi(v, ENMETRES.has(cle) ? 3 : 1))
  if (typeof v === 'string') return `'${v.replace(/'/g, "\\'")}'`
  if (Array.isArray(v)) return `[${v.map((x) => valeur(x, cle)).join(', ')}]`
  if (v && typeof v === 'object') {
    const champs = Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .map(([k, x]) => `${k}: ${valeur(x, k)}`)
    return champs.length ? `{ ${champs.join(', ')} }` : '{}'
  }
  return String(v)
}

const ORDRE: (keyof Pose)[] = ['hips', 'chest', 'head', 'handL', 'handR', 'footL', 'footR']

/** Une pose en littéral TypeScript, une partie du corps par ligne. */
export function exporterPose(p: Pose, retrait = ''): string {
  const lignes = ORDRE.filter((k) => p[k] !== undefined).map((k) => `${retrait}  ${k}: ${valeur(p[k], k)},`)
  return `{\n${lignes.join('\n')}\n${retrait}}`
}

/** Toutes les clés d'un acteur, prêtes à coller dans `keys: [...]`. */
export function exporterCles(keys: Key[]): string {
  const corps = keys.map((k) => {
    const ease = k.ease ? `, ease: '${k.ease}'` : ''
    return `  { t: ${arrondi(k.t, 3)}, pose: ${exporterPose(k.pose, '  ')}${ease} },`
  })
  return `[\n${corps.join('\n')}\n]`
}
