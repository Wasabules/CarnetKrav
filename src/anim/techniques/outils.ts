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

export function partenaire(p: Pose, duree: number): ActorTrack {
  return {
    id: 'partenaire',
    label: 'Partenaire (pattes d’ours)',
    role: 'partenaire',
    placement: { pos: [0, 0, PARTENAIRE_Z], yaw: 180 },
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

/**
 * La main qui ne frappe pas reste à sa place de garde par rapport à la tête et au buste,
 * même quand le buste tourne (sinon elle resterait en arrière pendant la rotation).
 * `decalage` (m, repère du buste : extérieur, haut, avant) permet de la ramener un peu.
 */
export function garderLaMain(p: Pose, garde: Pose, cote: 'L' | 'R', decalage: Vec3 = [0, 0, 0]): Pose {
  const jg = solvePose(garde)
  const jp = solvePose(p)
  const main = cote === 'L' ? 'handL' : 'handR'
  const rel = (cote === 'L' ? jg.wristL : jg.wristR).clone().sub(jg.head).applyQuaternion(jg.qChest.clone().invert())
  rel.add(new Vector3(decalage[0] * (cote === 'L' ? 1 : -1), decalage[1], decalage[2]))
  const cible = rel.applyQuaternion(jp.qChest).add(jp.head)
  return { ...p, [main]: { ...garde[main], ...p[main], pos: [cible.x, cible.y, cible.z] } }
}
