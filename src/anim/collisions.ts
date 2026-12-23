import type { Vector3 } from 'three'
import { capsules, type Capsule } from './corps'
import { etatsObjets } from './objets'
import type { Scene } from './scene'
import type { Clip } from './types'

/*
 * Collisions géométriques entre les volumes du corps (capsules effilées). Ce module dit quels
 * volumes se rencontrent et de combien ; contacts.ts s'en sert pour écarter les membres, et
 * controles.ts pour refuser une animation où il en reste.
 *
 * Toutes les paires sont testées, dans un même corps et entre deux corps. Ne sont écartées que
 * celles qui se touchent par construction (deux segments reliés par une articulation).
 */

/** Points les plus proches de deux segments : avancement sur chacun et distance. */
export function prochesSegments(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): { s: number; t: number; d: number } {
  const ux = q1.x - p1.x
  const uy = q1.y - p1.y
  const uz = q1.z - p1.z
  const vx = q2.x - p2.x
  const vy = q2.y - p2.y
  const vz = q2.z - p2.z
  const rx = p1.x - p2.x
  const ry = p1.y - p2.y
  const rz = p1.z - p2.z
  const a = ux * ux + uy * uy + uz * uz
  const e = vx * vx + vy * vy + vz * vz
  const f = vx * rx + vy * ry + vz * rz
  let s = 0
  let t = 0
  if (a <= 1e-12) t = e <= 1e-12 ? 0 : Math.min(1, Math.max(0, f / e))
  else {
    const c = ux * rx + uy * ry + uz * rz
    if (e <= 1e-12) s = Math.min(1, Math.max(0, -c / a))
    else {
      const b = ux * vx + uy * vy + uz * vz
      const den = a * e - b * b
      s = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0
      t = (b * s + f) / e
      if (t < 0) {
        t = 0
        s = Math.min(1, Math.max(0, -c / a))
      } else if (t > 1) {
        t = 1
        s = Math.min(1, Math.max(0, (b - c) / a))
      }
    }
  }
  const dx = rx + ux * s - vx * t
  const dy = ry + uy * s - vy * t
  const dz = rz + uz * s - vz * t
  return { s, t, d: Math.sqrt(dx * dx + dy * dy + dz * dz) }
}

/** Distance entre deux segments [p1,q1] et [p2,q2]. */
export function distanceSegments(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): number {
  return prochesSegments(p1, q1, p2, q2).d
}

/**
 * Écart signé (m) entre deux volumes : négatif s'ils s'interpénètrent. Le rayon est pris au point
 * le plus proche de chaque axe (les membres s'affinent lentement : l'erreur reste sous le millimètre).
 */
export function ecart(a: Capsule, b: Capsule): number {
  const { s, t, d } = prochesSegments(a.a, a.b, b.a, b.b)
  return d - (a.r + (a.r2 - a.r) * s) - (b.r + (b.r2 - b.r) * t)
}

/** Enfoncement (m) d'un volume dans l'autre ; 0 s'ils ne se touchent pas. */
export function enfoncement(a: Capsule, b: Capsule): number {
  return Math.max(0, -ecart(a, b))
}

/** Segments reliés par une articulation : ils se recouvrent à cet endroit, c'est normal. */
const RELIES: Record<string, string[]> = {
  tete: ['cou', 'epaules'],
  cou: ['epaules', 'thorax', 'cotes'],
  epaules: ['thorax', 'cotes', 'brasL', 'brasR'],
  thorax: ['cotes', 'abdomen'],
  cotes: ['abdomen', 'taille', 'bassin'],
  abdomen: ['taille', 'bassin'],
  taille: ['bassin', 'thorax'],
  bassin: ['cuisseL', 'cuisseR'],
  brasL: ['avantBrasL'],
  brasR: ['avantBrasR'],
  avantBrasL: ['mainL'],
  avantBrasR: ['mainR'],
  cuisseL: ['jambeL'],
  cuisseR: ['jambeR'],
  jambeL: ['piedL', 'orteilsL'],
  jambeR: ['piedR', 'orteilsR'],
  piedL: ['orteilsL'],
  piedR: ['orteilsR'],
}
export const relies = (a: string, b: string) => a === b || (RELIES[a]?.includes(b) ?? false) || (RELIES[b]?.includes(a) ?? false)

/**
 * Écart entre deux volumes d'un même corps. Un segment n'est pris qu'à partir de l'endroit où il
 * se dégage de l'articulation : le haut du bras part de l'épaule, le haut de la cuisse du bassin.
 */
export function ecartPropre(a: Capsule, b: Capsule): number {
  return ecart(degage(a, b.id), degage(b, a.id))
}

const TRONC = new Set(['thorax', 'cotes', 'abdomen', 'taille', 'bassin', 'cou', 'epaules', 'tete'])

function degage(c: Capsule, autre: string): Capsule {
  const u = c.id.startsWith('bras') && TRONC.has(autre) ? 0.45 : c.id.startsWith('cuisse') && TRONC.has(autre) ? 0.5 : 0
  if (!u) return c
  return { ...c, a: c.a.clone().lerp(c.b, u), r: c.r + (c.r2 - c.r) * u }
}

export interface Collision {
  t: number
  a: { acteur: string; volume: string }
  b: { acteur: string; volume: string }
  enfoncement: number
}

/** La peau s'écrase un peu : au-delà de cet enfoncement (m), deux volumes se traversent. */
export const SOUPLESSE = 0.012
/** Contact appuyé et prévu (frappe, blocage, bras serré) : les muscles s'écrasent davantage, pas plus. */
export const SOUPLESSE_CONTACT = 0.02

/** Volumes d'un membre concernés par un contact déclaré. */
export function volumesDeSurface(surfaceOuRepere: string): string[] {
  const c = surfaceOuRepere.slice(-1)
  const nom = surfaceOuRepere.slice(0, -1)
  if (['phalanges', 'paume', 'main'].includes(nom)) return [`main${c}`]
  if (['patte'].includes(nom)) return [`main${c}`, `avantBras${c}`]
  if (['avantBrasMusculaire', 'avantBrasDos', 'cubitus', 'radius', 'avantBras', 'avantBrasPoignet', 'poignet'].includes(nom)) return [`avantBras${c}`]
  if (nom === 'coude') return [`avantBras${c}`, `bras${c}`]
  if (nom === 'bras') return [`bras${c}`]
  if (nom === 'epaule') return ['epaules', `bras${c}`]
  if (nom === 'cuisse') return [`cuisse${c}`]
  if (nom === 'aisselle') return ['thorax', 'cotes', `bras${c}`]
  if (['menton', 'machoire', 'nez', 'tempe', 'oreille', 'tete'].includes(surfaceOuRepere) || ['machoire', 'tempe', 'oreille'].includes(nom)) return ['tete']
  if (['entrejambe', 'basVentre'].includes(surfaceOuRepere)) return ['bassin', 'cuisseL', 'cuisseR']
  if (['plexus', 'foie', 'ventre'].includes(surfaceOuRepere)) return ['thorax', 'cotes', 'abdomen', 'taille']
  if (['genou'].includes(nom)) return [`cuisse${c}`, `jambe${c}`]
  if (['tibia', 'cheville'].includes(nom)) return [`jambe${c}`]
  return []
}

/** Enfoncement admis entre deux volumes de deux acteurs à l'instant `t`. */
export function toleranceEntre(clip: Clip, t: number): (a: string, va: string, b: string, vb: string) => number {
  const actifs = (clip.contacts ?? [])
    .filter((c) => t >= c.t - 0.03 && t <= (c.jusqua ?? c.t) + 0.06)
    .map((c) => ({
      de: new Set(volumesDeSurface(c.de.surface).map((v) => `${c.de.acteur}:${v}`)),
      sur: new Set(volumesDeSurface(c.sur.repere).map((v) => `${c.sur.acteur}:${v}`)),
    }))
  return (a, va, b, vb) => {
    const x = `${a}:${va}`
    const y = `${b}:${vb}`
    return actifs.some((c) => (c.de.has(x) && c.sur.has(y)) || (c.de.has(y) && c.sur.has(x))) ? SOUPLESSE_CONTACT : SOUPLESSE
  }
}

/** Cette main est-elle en train de prendre (ou de lâcher) le bâton que tient `porteur` ? */
export function mainSurBaton(clip: Clip, t: number, porteur: { acteur: string; main: 'L' | 'R' }, acteur: string, volume: string): boolean {
  return (clip.contacts ?? []).some((c) => {
    if (!c.sur.repere.startsWith('baton')) return false
    const cede = c.sur.acteur === acteur && volume === `main${c.sur.repere.slice(-1)}` && c.de.acteur === porteur.acteur
    const prend = c.de.acteur === acteur && volume === `main${c.de.surface.slice(-1)}` && c.sur.acteur === porteur.acteur
    // la main qui prend se referme juste avant ; celle qui cède s'ouvre juste après
    return (prend && t >= c.t - 0.12 && t <= (c.jusqua ?? c.t) + 0.02) || (cede && t <= (c.jusqua ?? c.t) + 0.15)
  })
}

/** Toutes les interpénétrations à l'instant `t` : dans un même corps, entre deux corps, avec les objets tenus. */
export function collisions(clip: Clip, sc: Scene, t: number, marge = 0): Collision[] {
  const vols = [...sc].map(([id, a]) => ({ id, caps: capsules(a.monde) }))
  const out: Collision[] = []
  for (const { id, caps } of vols)
    for (let i = 0; i < caps.length; i++)
      for (let k = i + 1; k < caps.length; k++) {
        if (relies(caps[i].id, caps[k].id)) continue
        const e = -ecartPropre(caps[i], caps[k])
        if (e > SOUPLESSE + marge) out.push({ t, a: { acteur: id, volume: caps[i].id }, b: { acteur: id, volume: caps[k].id }, enfoncement: e })
      }

  const admis = toleranceEntre(clip, t)
  for (let i = 0; i < vols.length; i++)
    for (let k = i + 1; k < vols.length; k++)
      for (const x of vols[i].caps)
        for (const y of vols[k].caps) {
          const e = enfoncement(x, y)
          if (e > SOUPLESSE + marge && e > admis(vols[i].id, x.id, vols[k].id, y.id) + marge)
            out.push({ t, a: { acteur: vols[i].id, volume: x.id }, b: { acteur: vols[k].id, volume: y.id }, enfoncement: e })
        }

  // objets (bâton, lame…) : ils ne traversent aucun corps, sauf contact prévu avec l'objet
  // (`de.acteur` = id de l'objet) ; chez celui qui le tient, la main qui serre le touche
  for (const o of etatsObjets(clip.objets, sc, t)) {
    if ((clip.contacts ?? []).some((c) => c.de.acteur === o.objet.id && t >= c.t - 0.1 && t <= (c.jusqua ?? c.t) + 0.12)) continue
    const vol: Capsule = { id: o.objet.id, a: o.dangereux.a, b: o.dangereux.b, r: o.rayon, r2: o.rayon }
    const tenue = [`main${o.porteur.main}`, `avantBras${o.porteur.main}`]
    for (const { id, caps } of vols)
      for (const y of caps) {
        if (id === o.porteur.acteur && tenue.includes(y.id)) continue
        if (mainSurBaton(clip, t, o.porteur, id, y.id)) continue
        const e = enfoncement(vol, y)
        if (e > SOUPLESSE + marge) out.push({ t, a: { acteur: 'objet', volume: o.objet.id }, b: { acteur: id, volume: y.id }, enfoncement: e })
      }
  }
  return out
}
