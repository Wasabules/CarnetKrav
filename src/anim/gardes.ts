import { chevilleDepuisBalle, pointBalle } from './skeleton'
import type { FootPose, HandPose, Pose, Vec3 } from './types'

/*
 * Gardes paramétrées.
 *
 * Les programmes officiels parlent de « position neutre » et de « position de garde »
 * (FEKM) ou de « position équilibrée de combat » (FFK). Les clubs disent souvent
 * garde passive, semi-passive et active (vocabulaire hérité de l'anglais
 * « passive / semi-passive stance »). La hauteur des poings varie selon les clubs :
 * elle est réglable, et toutes les frappes partent de la garde choisie puis y reviennent.
 *
 * Pratiquant droitier en garde « orthodoxe » : pied gauche et main gauche devant.
 */

export type GardeType = 'passive' | 'semi-passive' | 'active'

export interface GardeConfig {
  /** Position dans laquelle on se trouve quand la technique commence. */
  depart: GardeType
  /** Hauteur des poings en garde active : 0 = poitrine, 0,5 = épaules, 1 = visage. */
  hauteur: number
}

export const GARDE_DEFAUT: GardeConfig = { depart: 'active', hauteur: 0.5 }

export const TYPES_GARDE: { id: GardeType; nom: string; court: string; officiel: string; resume: string }[] = [
  {
    id: 'passive',
    nom: 'Garde passive (position neutre)',
    court: 'Passive',
    officiel: 'FEKM et FFK : « position neutre »',
    resume: 'Debout, détendu, mains basses : la situation de surprise, sans aucun signe de préparation.',
  },
  {
    id: 'semi-passive',
    nom: 'Garde semi-passive',
    court: 'Semi-passive',
    officiel: 'Terme de club, absent des programmes officiels',
    resume: 'Mains ouvertes devant la poitrine, paumes vers l’avant : on se protège sans paraître agressif.',
  },
  {
    id: 'active',
    nom: 'Garde active',
    court: 'Active',
    officiel: 'FEKM : « position de garde générale » ; FFK : « position équilibrée de combat »',
    resume: 'Poings fermés, garde montée : prêt à frapper et à se défendre.',
  },
]

export const TYPE_GARDE_BY_ID = Object.fromEntries(TYPES_GARDE.map((t) => [t.id, t])) as Record<GardeType, (typeof TYPES_GARDE)[number]>

export function isGardeConfig(x: unknown): x is GardeConfig {
  if (!x || typeof x !== 'object') return false
  const g = x as GardeConfig
  return TYPES_GARDE.some((t) => t.id === g.depart) && typeof g.hauteur === 'number' && g.hauteur >= 0 && g.hauteur <= 1
}

/** « à hauteur des épaules », etc. (repère le plus proche). */
export function hauteurTexte(h: number): string {
  if (h < 0.25) return 'à hauteur de la poitrine'
  if (h < 0.75) return 'à hauteur des épaules'
  return 'à hauteur du visage'
}

export function hauteurCourt(h: number): string {
  if (h < 0.25) return 'Poitrine'
  if (h < 0.75) return 'Épaules'
  return 'Visage'
}

// ---------------------------------------------------------------------------
// Outils de construction de poses
// ---------------------------------------------------------------------------

export type PoseOverride = {
  hips?: Partial<Pose['hips']>
  chest?: Partial<Pose['chest']>
  head?: Partial<NonNullable<Pose['head']>>
  handL?: Partial<HandPose>
  handR?: Partial<HandPose>
  footL?: Partial<FootPose>
  footR?: Partial<FootPose>
}

/** Copie d'une pose avec quelques valeurs remplacées. */
export function pose(base: Pose, o: PoseOverride = {}): Pose {
  return {
    hips: { ...base.hips, ...o.hips },
    chest: { ...base.chest, ...o.chest },
    head: { ...base.head, ...o.head },
    handL: { ...base.handL, ...o.handL },
    handR: { ...base.handR, ...o.handR },
    footL: { ...base.footL, ...o.footL },
    footR: { ...base.footR, ...o.footR },
  }
}

/** Hauteur de cheville qui garde la plante du pied au sol quand le talon se lève. */
export function heel(x: number, z: number, pitch: number, yaw: number): FootPose {
  const p = (pitch * Math.PI) / 180
  return { pos: [x, 0.08 * Math.cos(p) + 0.13 * Math.sin(p), z], pitch, yaw }
}

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

/**
 * Pivot sur l'avant du pied : même point d'appui au sol, nouvelle orientation.
 * `pitch` positif = talon levé.
 */
export function pivot(foot: FootPose, yaw: number, pitch: number): FootPose {
  return { pos: chevilleDepuisBalle(pointBalle(foot), yaw, pitch), yaw, pitch }
}

/** Pied posé avec l'avant du pied en (x, z) : c'est lui qui porte et sur lui qu'on pivote. */
export function pied(x: number, z: number, yaw: number, pitch = 0): FootPose {
  return { pos: chevilleDepuisBalle([x, 0, z], yaw, pitch), yaw, pitch }
}

const clamp01 = (h: number) => Math.min(1, Math.max(0, h))
const lerp = (a: number, b: number, u: number) => a + (b - a) * u

/** Interpolation par morceaux entre trois repères : h = 0, 0,5 et 1. */
function trois(h: number, bas: Vec3, milieu: Vec3, haut: Vec3): Vec3 {
  const [a, b, u] = h <= 0.5 ? [bas, milieu, h / 0.5] : [milieu, haut, (h - 0.5) / 0.5]
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]
}

const trois1 = (h: number, bas: number, milieu: number, haut: number) => trois(h, [bas, 0, 0], [milieu, 0, 0], [haut, 0, 0])[0]

// ---------------------------------------------------------------------------
// Les trois gardes
// ---------------------------------------------------------------------------

/**
 * Avant du pied arrière, commun aux trois gardes : passer de l'une à l'autre, c'est avancer le pied
 * avant et pivoter sur le pied arrière, qui ne change pas de place.
 */
const APPUI_ARRIERE = [-0.223, -0.133] as const

/** Garde passive / position neutre : debout, détendu, mains basses et ouvertes. */
export function gardePassive(): Pose {
  const x = -0.075
  const z = -0.262
  return {
    hips: { pos: [x, 1.0, z], yaw: 0 },
    chest: { yaw: 0, pitch: 2 },
    head: { yaw: 0, pitch: 3 },
    handL: { pos: [x + 0.24, 0.945, z + 0.05], roll: -10, elbow: [0.25, 0, -1], main: 'ouverte' },
    handR: { pos: [x - 0.24, 0.945, z + 0.05], roll: -10, elbow: [0.25, 0, -1], main: 'ouverte' },
    footL: pied(2 * x - APPUI_ARRIERE[0], APPUI_ARRIERE[1], 8),
    footR: pied(APPUI_ARRIERE[0], APPUI_ARRIERE[1], -8),
  }
}

/** Garde semi-passive : un pied devant, mains ouvertes devant la poitrine. */
export function gardeSemiPassive(): Pose {
  return {
    hips: { pos: [-0.03, 0.91, -0.03], yaw: -20 },
    chest: { yaw: -14, pitch: 5 },
    head: { yaw: 10, pitch: 4 },
    handL: { pos: [0.12, 1.28, 0.39], roll: 79, elbow: [0.2, -1, 0.3], main: 'ouverte', poignet: 60 },
    handR: { pos: [-0.11, 1.28, 0.33], roll: 85, elbow: [0.2, -1, 0.3], main: 'ouverte', poignet: 60 },
    footL: pied(0.09, 0.27, -10),
    footR: pied(APPUI_ARRIERE[0], APPUI_ARRIERE[1], -30, 6),
  }
}

/**
 * Garde active (position de garde générale) : poings fermés, coudes bas.
 * `hauteur` : 0 = poings à hauteur de poitrine, 0,5 = des épaules, 1 = du visage.
 */
export function gardeActive(hauteur: number): Pose {
  const h = clamp01(hauteur)
  return {
    hips: { pos: [-0.01, 0.88, 0], yaw: -30 },
    chest: { yaw: -22, pitch: 8 },
    head: { yaw: 16, pitch: lerp(10, 8, h) },
    // rotation des avant-bras mesurée comme en anatomie : poing avant presque neutre, poing arrière un peu tourné
    handL: { pos: trois(h, [0.13, 1.25, 0.38], [0.12, 1.37, 0.4], [0.1, 1.48, 0.36]), roll: trois1(h, 3, 0, -5), elbow: [0.15, -1, 0.35] },
    handR: { pos: trois(h, [-0.08, 1.25, 0.28], [-0.09, 1.37, 0.27], [-0.1, 1.5, 0.22]), roll: trois1(h, 20, 28, 37), elbow: [0.3, -1, 0.3] },
    footL: { pos: [0.12, 0.08, 0.24], yaw: -15 },
    footR: pied(APPUI_ARRIERE[0], APPUI_ARRIERE[1], -40, 10),
  }
}

export function poseDepart(c: GardeConfig): Pose {
  if (c.depart === 'passive') return gardePassive()
  if (c.depart === 'semi-passive') return gardeSemiPassive()
  return gardeActive(c.hauteur)
}
