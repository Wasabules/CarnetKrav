import {
  add,
  gardeActive,
  hauteurTexte,
  pied,
  pivot,
  pose,
  poseDepart,
  type GardeConfig,
} from '../gardes'
import { Vector3 } from 'three'
import { mainProtege, type Regle } from '../regles'
import { mixPose } from '../sample'
import { solvePose } from '../skeleton'
import type { ActorTrack, Appui, HandPose, Key, Pose, Step, Variante, Variantes, Vec3 } from '../types'

/*
 * Outils communs aux fiches techniques : contexte (garde choisie, variantes), textes qui
 * dépendent de la garde, partenaire qui tient les pattes d'ours, petites aides de pose.
 */

export { add, pied, pivot, pose }

export interface Ctx {
  cfg: GardeConfig
  /** Variantes choisies dans le lecteur. */
  v: Variantes
  /** Pose de départ. */
  depart: Pose
  /** Garde active de retour. */
  garde: Pose
}

export function ctx(cfg: GardeConfig, v: Variantes = {}): Ctx {
  return { cfg, v, depart: poseDepart(cfg), garde: gardeActive(cfg.hauteur) }
}

/** Même garde, mais en partant déjà en garde active (pour la suite d'un enchaînement). */
export function enGarde(c: Ctx): Ctx {
  return { cfg: { ...c.cfg, depart: 'active' }, v: c.v, depart: c.garde, garde: c.garde }
}

/** Poing fermé, poignet dans l'axe. */
export const POING: Partial<HandPose> = { main: 'poing', poignet: 0 }

// ---------------------------------------------------------------------------
// Textes qui dépendent de la garde
// ---------------------------------------------------------------------------

export function texteDepart(c: Ctx, precision = ''): Step {
  const fin = precision ? ` ${precision}` : ''
  switch (c.cfg.depart) {
    case 'passive':
      return {
        t: 0,
        titre: 'Départ en position neutre',
        texte: `Mains basses, sans garde. Le corps bascule vers l’avant, le pied avant avance, et le coup part en même temps, sans geste préparatoire (« sans appel »).${fin}`,
      }
    case 'semi-passive':
      return {
        t: 0,
        titre: 'Départ en garde semi-passive',
        texte: `Mains ouvertes devant la poitrine : la main se ferme pendant le trajet, sans armer.${fin}`,
      }
    default:
      return { t: 0, titre: 'Garde', texte: `Départ en garde active, poings ${hauteurTexte(c.cfg.hauteur)}, menton rentré.${fin}` }
  }
}

export function texteRetour(c: Ctx, t: number, actif: string): Step {
  return {
    t,
    titre: 'Retour',
    texte: c.cfg.depart === 'active' ? actif : `${actif} On reste ensuite en garde active, poings ${hauteurTexte(c.cfg.hauteur)}.`,
  }
}

// ---------------------------------------------------------------------------
// Partenaire qui tient les pattes d'ours (placé en face, tourné de 180°)
// ---------------------------------------------------------------------------

export const PARTENAIRE_Z = 1.3
export const FACE: Vec3 = [0, 0, 1]

/**
 * Partenaire en appui, un pied derrière pour encaisser, pattes d'ours relevées.
 * `avance` = distance dont il est plus près (m).
 */
export function porteur(o: { L?: HandPose; R?: HandPose; avance?: number } = {}): Pose {
  const a = o.avance ?? 0
  return {
    hips: { pos: [0, 0.92, a], yaw: -8 },
    chest: { yaw: -3, pitch: 5 },
    head: { yaw: 3, pitch: 6 },
    handL: o.L ?? { pos: [0.15, 1.44, 0.27 + a], roll: 0, pad: FACE, elbow: [0.4, -1, 0.1] },
    handR: o.R ?? { pos: [-0.15, 1.44, 0.27 + a], roll: 0, pad: FACE, elbow: [0.4, -1, 0.1] },
    footL: pied(0.15, 0.25 + a, 4),
    footR: pied(-0.17, -0.02 + a, -26, 4),
  }
}

export function partenaire(p: Pose, duree: number, z = PARTENAIRE_Z): ActorTrack {
  return {
    id: 'partenaire',
    label: 'Partenaire (pattes d’ours)',
    role: 'partenaire',
    placement: { pos: [0, 0, z], yaw: 180 },
    keys: [
      { t: 0, pose: p },
      { t: duree, pose: p },
    ],
  }
}

export function pratiquant(keys: Key[], appuis?: ActorTrack['appuis']): ActorTrack {
  return { id: 'pratiquant', label: 'Pratiquant', role: 'pratiquant', placement: { pos: [0, 0, 0], yaw: 0 }, keys, appuis }
}

/**
 * Temps de mise en route selon la garde de départ. En garde, le coup part tout de suite. Debout,
 * pieds à la même hauteur, le corps doit d'abord basculer vers l'avant et le pied avant faire un
 * vrai pas : on ne déplace pas 75 kg sans appui. `retard` : temps ajouté avant l'impact (s).
 */
export function elan(c: Ctx): { retard: number; court: number; bras: number } {
  // `bras` : part du trajet déjà faite par la main 0,1 s avant l'impact (elle part de plus loin)
  // `court` : à l'impact, le corps n'a pas fini d'avancer ; la cible est d'autant plus près (m)
  switch (c.cfg.depart) {
    case 'passive':
      return { retard: 0.44, court: 0.075, bras: 0.62 }
    case 'semi-passive':
      return { retard: 0.12, court: 0.03, bras: 0.4 }
    default:
      return { retard: 0, court: 0, bras: 0.3 }
  }
}

/** Arrondi à l'image (10 ms). */
export const img = (t: number) => Math.round(t * 100) / 100

/**
 * Appuis du pied avant : il quitte sa place à `leve`, se pose à `pose`, puis suit la technique
 * (`suite`). En garde active il est déjà en place : seule la suite compte.
 */
export function pasAvant(c: Ctx, leve: number, pose: number, arrivee: Appui['pied'], suite: Appui[]): Appui[] {
  if (c.cfg.depart === 'active') return [{ t: 0, pied: c.depart.footL }, ...suite]
  return [{ t: 0, pied: c.depart.footL }, { t: leve, pied: c.depart.footL }, { t: pose, pied: arrivee }, ...suite.filter((a) => a.t > pose)]
}

/** Couleur des trajectoires de pied (pivot du talon). */
export const PIVOT = '#5eead4'

/** Pose intermédiaire du trajet, avec une rotation de poing donnée pour une main. */
export function trajet(a: Pose, b: Pose, u: number, main: 'handL' | 'handR', roll: number): Pose {
  return avecRoll(mixPose(a, b, u), main, roll)
}

export function avecRoll(p: Pose, main: 'handL' | 'handR', roll: number): Pose {
  return { ...p, [main]: { ...p[main], roll } }
}


/** Variante choisie, ou la première option si rien (ou une valeur inconnue) n'est demandé. */
export function variante(c: Ctx, v: Variante): string {
  const id = c.v[v.id]
  return v.options.some((o) => o.id === id) ? id : v.options[0].id
}

/** Ce que fait la main qui ne frappe pas : elle protège la tête, plus ou moins selon qu'on peut nous répondre. */
export const PROTECTION: Variante = {
  id: 'protection',
  label: 'Main opposée',
  options: [
    { id: 'visage', label: 'Au visage', titre: 'Pour apprendre : le poing vient se coller à la joue, coude bas, pendant que l’autre main frappe.' },
    {
      id: 'coiffe',
      label: 'Coiffée (sparring)',
      titre: 'En sparring ou en shadow, on peut nous répondre : la main glisse derrière l’oreille, comme pour se coiffer, et tout le bras couvre ce côté de la tête.',
    },
  ],
}

/** Place du poignet dans le repère de la tête (vers l'extérieur, haut, avant), et forme du bras. */
const MAIN_PROTEGE = {
  visage: { place: [0.12, -0.065, 0.1] as Vec3, main: { roll: -35, elbow: [0.2, -1, 0.35] as Vec3, ...POING } },
  coiffe: { place: [0.127, 0.0, -0.02] as Vec3, main: { roll: 28, elbow: [0.18, -0.25, 1] as Vec3, main: 'ouverte', poignet: -8, inclinaison: 20 } as Partial<HandPose> },
}

export const coiffee = (c: Ctx) => variante(c, PROTECTION) === 'coiffe'

/** Le poignet ne vient pas plus près de l'épaule (m) : le coude ne se plie pas davantage. */
const PRES_EPAULE = 0.185

/**
 * La main opposée protège la tête, du côté opposé au poing qui frappe. `u` : part du chemin déjà
 * faite ; pour coiffer, la main passe d'abord devant la joue, puis glisse derrière l'oreille.
 */
export function proteger(p: Pose, c: Ctx, cote: 'L' | 'R', u = 1): Pose {
  const j = solvePose(p)
  const passe = coiffee(c) && u < 1
  const { place, main } = MAIN_PROTEGE[coiffee(c) && !passe ? 'coiffe' : 'visage']
  const s = cote === 'L' ? 1 : -1
  const cle = cote === 'L' ? 'handL' : 'handR'
  const epaule = cote === 'L' ? j.shoulderL : j.shoulderR
  const [x, y, z] = passe ? [place[0] + 0.03, place[1], place[2] + 0.02] : place
  const pos = new Vector3()
  // épaule très proche (buste tourné ou penché) : le poing monte et s'avance un peu le long de la joue
  for (let k = 0; k <= 8; k++) {
    pos.set(x * s, y + 0.008 * k, z + 0.006 * k).applyQuaternion(j.qHead).add(j.head)
    if (pos.distanceTo(epaule) >= PRES_EPAULE) break
  }
  const fini: Pose = { ...p, [cle]: { ...p[cle], ...main, ...(passe ? { main: 'ouverte' } : {}), pos: [pos.x, pos.y, pos.z] } }
  return u >= 1 ? fini : { ...p, [cle]: mixPose(p, fini, u)[cle] }
}

/**
 * Pose de passage quand la main « coiffe » : elle repasse devant la joue, entre deux poses `a` et `b`.
 * Au visage, le chemin est direct : aucune clé de plus.
 */
export function passage(t: number, a: Pose, b: Pose, u: number, c: Ctx, cote: 'L' | 'R', part = 0.95): Key[] {
  return coiffee(c) ? [{ t: img(t), pose: proteger(mixPose(a, b, u), c, cote, part) }] : []
}

/** Le point clé correspondant. */
export const reglesProtection = (c: Ctx, cote: 'L' | 'R', de: number, a: number): Regle[] => [mainProtege('pratiquant', cote, coiffee(c), de, coiffee(c) ? a - 0.02 : a)]

/** Même pose, tout le corps déplacé au sol. */
export function decaler(p: Pose, dx: number, dz: number): Pose {
  const d = (q: Vec3): Vec3 => [q[0] + dx, q[1], q[2] + dz]
  return {
    ...p,
    hips: { ...p.hips, pos: d(p.hips.pos) },
    handL: { ...p.handL, pos: d(p.handL.pos) },
    handR: { ...p.handR, pos: d(p.handR.pos) },
    footL: { ...p.footL, pos: d(p.footL.pos) },
    footR: { ...p.footR, pos: d(p.footR.pos) },
  }
}
