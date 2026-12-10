import { Vector3 } from 'three'
import { capsules, type Capsule } from './corps'
import { etatsObjets } from './objets'
import type { Scene } from './scene'
import type { Clip } from './types'

/*
 * Collisions géométriques entre les volumes du corps (capsules). Pas de moteur physique :
 * les mouvements restent ceux écrits par l'enseignant, et ce module vérifie qu'ils ne
 * font pas traverser un membre dans un autre (le sien ou celui du partenaire).
 */

/** Distance entre deux segments [p1,q1] et [p2,q2] (méthode classique des points les plus proches). */
export function distanceSegments(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): number {
  const d1 = q1.clone().sub(p1)
  const d2 = q2.clone().sub(p2)
  const r = p1.clone().sub(p2)
  const a = d1.dot(d1)
  const e = d2.dot(d2)
  const f = d2.dot(r)
  let s: number
  let t: number
  if (a <= 1e-12 && e <= 1e-12) return p1.distanceTo(p2)
  if (a <= 1e-12) {
    s = 0
    t = Math.min(1, Math.max(0, f / e))
  } else {
    const c = d1.dot(r)
    if (e <= 1e-12) {
      t = 0
      s = Math.min(1, Math.max(0, -c / a))
    } else {
      const b = d1.dot(d2)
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
  const c1 = p1.clone().addScaledVector(d1, s)
  const c2 = p2.clone().addScaledVector(d2, t)
  return c1.distanceTo(c2)
}

/** Enfoncement (m) d'une capsule dans l'autre ; 0 si elles ne se touchent pas. */
export function enfoncement(a: Capsule, b: Capsule): number {
  return Math.max(0, a.r + b.r - distanceSegments(a.a, a.b, b.a, b.b))
}

/** Membres qui peuvent toucher le reste du corps (les autres paires sont voisines par construction). */
const MOBILES = ['avantBrasL', 'avantBrasR', 'mainL', 'mainR', 'jambeL', 'jambeR', 'piedL', 'piedR']
/** Paires voisines ou toujours en contact (bras le long du buste, cuisses entre elles…). */
const VOISINS = new Set([
  'avantBrasL|brasL',
  'avantBrasR|brasR',
  'avantBrasL|mainL',
  'avantBrasR|mainR',
  'jambeL|cuisseL',
  'jambeR|cuisseR',
  'jambeL|piedL',
  'jambeR|piedR',
  'mainL|brasL',
  'mainR|brasR',
  'piedL|cuisseL',
  'piedR|cuisseR',
])
const voisins = (a: string, b: string) => VOISINS.has(`${a}|${b}`) || VOISINS.has(`${b}|${a}`)

export interface Collision {
  t: number
  a: { acteur: string; volume: string }
  b: { acteur: string; volume: string }
  enfoncement: number
}

/** Volumes d'un membre (pour excuser le contact voulu d'une frappe ou d'une saisie). */
export function volumesDeSurface(surfaceOuRepere: string): string[] {
  const c = surfaceOuRepere.slice(-1)
  const nom = surfaceOuRepere.slice(0, -1)
  if (['phalanges', 'paume', 'main', 'poignet', 'patte'].includes(nom)) return [`main${c}`, `avantBras${c}`]
  if (['avantBrasMusculaire', 'avantBrasDos', 'cubitus', 'radius', 'avantBras', 'avantBrasPoignet', 'coude'].includes(nom))
    return [`avantBras${c}`, `main${c}`, `bras${c}`]
  if (['menton', 'machoire', 'nez', 'tempe', 'oreille', 'tete'].includes(nom)) return ['tete']
  if (['entrejambe', 'basVentre'].includes(nom)) return ['bassin', 'abdomen', 'cuisseL', 'cuisseR']
  if (nom === 'aisselle') return [`bras${c}`, 'thorax', 'epaules']
  // un bras serré ou enroulé touche aussi le côté du buste
  if (['bras', 'epaule'].includes(nom)) return [`bras${c}`, `avantBras${c}`, 'epaules', 'thorax']
  if (['plexus', 'foie', 'ventre'].includes(nom)) return ['thorax', 'abdomen']
  if (['tibia', 'genou', 'cheville'].includes(nom)) return [`jambe${c}`, `pied${c}`, `cuisse${c}`]
  return []
}

/**
 * Enfoncement admis entre deux volumes qui se touchent comme prévu (frappe, blocage, saisie) :
 * les muscles s'écrasent un peu, mais un avant-bras ne passe pas à travers un autre.
 */
export const ENFONCEMENT_CONTACT = 0.035
/** Une main qui saisit se referme autour du membre : son volume recouvre celui qu'elle tient. */
export const ENFONCEMENT_SAISIE = 0.09
/** La tête est une sphère qui déborde des oreilles : un bras collé contre elle s'y enfonce un peu. */
const TOLERANCE_TETE_BRAS = 0.035

/**
 * Collisions à l'instant `t` : un membre dans son propre corps, un acteur dans l'autre, un objet
 * dans un corps (y compris celui qui le tient). Autour d'un contact déclaré dans le clip, les deux
 * membres concernés peuvent se toucher, sans se traverser.
 */
export function collisions(clip: Clip, sc: Scene, t: number, tolerance = 0.02): Collision[] {
  const vols = new Map([...sc].map(([id, a]) => [id, capsules(a.monde)]))
  const out: Collision[] = []
  for (const [id, caps] of vols) {
    for (const x of caps) {
      if (!MOBILES.includes(x.id)) continue
      const jambe = x.id.startsWith('pied') || x.id.startsWith('jambe')
      for (const y of caps) {
        if (x === y || voisins(x.id, y.id)) continue
        if (MOBILES.includes(y.id) && y.id < x.id) continue
        if (jambe) {
          // une jambe ne peut croiser que l'autre jambe
          if (!y.id.startsWith('pied') && !y.id.startsWith('jambe')) continue
        } else if (y.id === 'epaules' || /^(cuisse|jambe|pied)/.test(y.id)) continue
        const e = enfoncement(x, y)
        if (e > tolerance) out.push({ t, a: { acteur: id, volume: x.id }, b: { acteur: id, volume: y.id }, enfoncement: e })
      }
    }
    // le haut du bras contre sa propre tête (bras levé, oreille collée au bras)
    const tete = caps.find((c) => c.id === 'tete')!
    for (const x of caps.filter((c) => c.id === 'brasL' || c.id === 'brasR')) {
      const e = enfoncement(x, tete)
      if (e > TOLERANCE_TETE_BRAS) out.push({ t, a: { acteur: id, volume: x.id }, b: { acteur: id, volume: 'tete' }, enfoncement: e })
    }
  }
  // objets (bâton, lame…) : ils ne traversent aucun corps, sauf contact prévu avec l'objet
  // (`de.acteur` = id de l'objet) ; chez celui qui le tient, seule la main qui serre le touche
  for (const o of etatsObjets(clip.objets, sc, t)) {
    const excuse = (clip.contacts ?? []).some((c) => c.de.acteur === o.objet.id && t >= c.t - 0.1 && t <= (c.jusqua ?? c.t) + 0.12)
    if (excuse) continue
    const vol = { id: o.objet.id, a: o.dangereux.a, b: o.dangereux.b, r: o.rayon }
    const tenue = [`main${o.porteur.main}`, `avantBras${o.porteur.main}`]
    for (const [id, caps] of vols) {
      for (const y of caps) {
        if (id === o.porteur.acteur && tenue.includes(y.id)) continue
        const e = enfoncement(vol, y)
        if (e > tolerance) out.push({ t, a: { acteur: 'objet', volume: o.objet.id }, b: { acteur: id, volume: y.id }, enfoncement: e })
      }
    }
  }
  const ids = [...vols.keys()]
  for (let i = 0; i < ids.length; i++)
    for (let k = i + 1; k < ids.length; k++) {
      const prevus = contactsPrevus(clip, ids[i], ids[k], t)
      for (const x of vols.get(ids[i])!)
        for (const y of vols.get(ids[k])!) {
          // seuls les deux membres d'un contact prévu peuvent se toucher, et sans se traverser
          let max = tolerance
          for (const c of prevus)
            if (c.vols.has(`${ids[i]}:${x.id}`) && c.vols.has(`${ids[k]}:${y.id}`)) max = Math.max(max, c.max)
          const e = enfoncement(x, y)
          if (e > max)
            out.push({ t, a: { acteur: ids[i], volume: x.id }, b: { acteur: ids[k], volume: y.id }, enfoncement: e })
        }
    }
  return out
}

/** Contacts prévus entre deux acteurs autour de `t` : volumes concernés et enfoncement admis. */
function contactsPrevus(clip: Clip, a: string, b: string, t: number): { vols: Set<string>; max: number }[] {
  const out: { vols: Set<string>; max: number }[] = []
  for (const c of clip.contacts ?? []) {
    const fin = c.jusqua ?? c.t
    // un bras qui vient bloquer ou saisir frôle déjà sa cible juste avant l'instant prévu
    if (t < c.t - 0.12 || t > fin + 0.12) continue
    const acteurs = [c.de.acteur, c.sur.acteur]
    if (!acteurs.includes(a) || !acteurs.includes(b)) continue
    const vols = new Set<string>()
    for (const vol of volumesDeSurface(c.de.surface)) vols.add(`${c.de.acteur}:${vol}`)
    for (const vol of volumesDeSurface(c.sur.repere)) vols.add(`${c.sur.acteur}:${vol}`)
    out.push({ vols, max: c.type === 'saisie' ? ENFONCEMENT_SAISIE : ENFONCEMENT_CONTACT })
  }
  return out
}
