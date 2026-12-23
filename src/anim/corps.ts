import { Euler, Quaternion, Vector3 } from 'three'
import { AMPLITUDE_EPAULE, FLEXION_COUDE_MAX, FLEXION_COUDE_MIN } from './epaule'
import { DIM, type Joints } from './skeleton'
import type { Pose } from './types'

/*
 * Modèle du corps : volumes (pour le dessin et les collisions), masses (équilibre),
 * repères (cibles : menton, foie, poignet…), surfaces (ce qui frappe ou bloque :
 * phalanges, face musculaire de l'avant-bras…) et limites articulaires.
 * Tout se calcule à partir des articulations (`Joints`) d'un acteur, dans son repère.
 */

/**
 * Rayons des volumes (m) : le mannequin est dessiné et testé avec les mêmes valeurs. Les membres
 * s'affinent vers l'extrémité : [près du corps, au bout].
 */
export const RAYON = {
  bras: [0.05, 0.04],
  avantBras: [0.041, 0.029],
  poing: 0.04,
  /** Demi-épaisseur de la paume et des doigts. */
  paume: 0.015,
  cuisse: [0.078, 0.054],
  jambe: [0.052, 0.036],
  pied: 0.034,
  orteils: 0.017,
  cou: 0.05,
  epaules: 0.055,
  thorax: 0.108,
  cotes: 0.104,
  abdomen: 0.099,
  taille: 0.098,
  bassin: 0.1,
  tete: 0.09,
} as const

/** Le tronc est plus large qu'épais : demi-longueur de chaque volume, couché d'un côté à l'autre (m). */
export const DEMI_LARGEUR = { thorax: 0.047, cotes: 0.041, abdomen: 0.036, taille: 0.041, bassin: 0.055 } as const

/** Rayon de l'avant-bras à la fraction `u` (0 = coude, 1 = poignet). */
export const rayonAvantBras = (u: number) => RAYON.avantBras[0] + (RAYON.avantBras[1] - RAYON.avantBras[0]) * u
const rayonBras = (u: number) => RAYON.bras[0] + (RAYON.bras[1] - RAYON.bras[0]) * u

/**
 * Main qui saisit (repère de la main) : le membre tenu passe côté paume, en travers des doigts.
 * `avant` : distance du poignet à l'axe du membre tenu, le long de la main.
 */
export const PRISE = { avant: 0.066, recul: 0.05 } as const

/** Patte d'ours : disque tenu devant la main (rayon, épaisseur, écart avec la main). */
export const PATTE = { rayon: 0.11, epaisseur: 0.06, ecart: 0.04 } as const

const avec = (o: Vector3, q: Quaternion, x: number, y: number, z: number) => o.clone().add(new Vector3(x, y, z).applyQuaternion(q))
const milieu = (a: Vector3, b: Vector3, u = 0.5) => a.clone().lerp(b, u)

type Cote = 'L' | 'R'
const SIGNE: Record<Cote, 1 | -1> = { L: 1, R: -1 }

/** Articulations d'un côté. */
export function cote(j: Joints, c: Cote) {
  return c === 'L'
    ? { epaule: j.shoulderL, coude: j.elbowL, poignet: j.wristL, qAvantBras: j.qForeArmL, qMain: j.qFistL, main: j.mainL, hanche: j.hipL, genou: j.kneeL, cheville: j.ankleL, qPied: j.qFootL, balle: j.balleL, qOrteils: j.qOrteilsL, patte: j.padL }
    : { epaule: j.shoulderR, coude: j.elbowR, poignet: j.wristR, qAvantBras: j.qForeArmR, qMain: j.qFistR, main: j.mainR, hanche: j.hipR, genou: j.kneeR, cheville: j.ankleR, qPied: j.qFootR, balle: j.balleR, qOrteils: j.qOrteilsR, patte: j.padR }
}

// ---------------------------------------------------------------------------
// Volumes (capsules)
// ---------------------------------------------------------------------------

/** Capsule dont le rayon varie de `r` (en `a`) à `r2` (en `b`). */
export interface Capsule {
  id: string
  a: Vector3
  b: Vector3
  r: number
  r2: number
}

export function capsules(j: Joints): Capsule[] {
  const cap = (id: string, a: Vector3, b: Vector3, r: number, r2 = r): Capsule => ({ id, a, b, r, r2 })
  const L = DEMI_LARGEUR
  const list: Capsule[] = [
    cap('tete', avec(j.head, j.qHead, 0, 0.022, 0), avec(j.head, j.qHead, 0, -0.026, 0.008), RAYON.tete, RAYON.tete * 0.9),
    cap('cou', avec(j.chest, j.qChest, 0, 0.01, 0), j.neck, RAYON.cou),
    cap('thorax', avec(j.chest, j.qChest, L.thorax, -0.11, 0), avec(j.chest, j.qChest, -L.thorax, -0.11, 0), RAYON.thorax),
    cap('cotes', avec(j.chest, j.qChest, L.cotes, -0.21, 0), avec(j.chest, j.qChest, -L.cotes, -0.21, 0), RAYON.cotes),
    cap('abdomen', avec(j.waist, j.qSpineMid, L.abdomen, 0.095, 0), avec(j.waist, j.qSpineMid, -L.abdomen, 0.095, 0), RAYON.abdomen),
    cap('taille', avec(j.waist, j.qHips, L.taille, 0, 0), avec(j.waist, j.qHips, -L.taille, 0, 0), RAYON.taille),
    cap('bassin', avec(j.hips, j.qHips, L.bassin, 0.02, 0), avec(j.hips, j.qHips, -L.bassin, 0.02, 0), RAYON.bassin),
    cap('epaules', j.shoulderL, j.shoulderR, RAYON.epaules),
  ]
  for (const c of ['L', 'R'] as const) {
    const s = cote(j, c)
    list.push(...capsulesBras(c, s), ...capsulesJambe(c, s))
  }
  return list
}

type CoteCorps = ReturnType<typeof cote>

/** Volumes d'un bras. La main change de forme : poing plein, main ouverte plate, main refermée en crochet. */
export function capsulesBras(c: Cote, s: Pick<CoteCorps, 'epaule' | 'coude' | 'poignet' | 'qMain' | 'main'>): Capsule[] {
  const out: Capsule[] = [
    { id: `bras${c}`, a: s.epaule, b: s.coude, r: RAYON.bras[0], r2: RAYON.bras[1] },
    { id: `avantBras${c}`, a: s.coude, b: s.poignet, r: RAYON.avantBras[0], r2: RAYON.avantBras[1] },
  ]
  const p = (x: number, y: number, z: number) => avec(s.poignet, s.qMain, x, y, z)
  const id = `main${c}`
  if (s.main === 'poing') out.push({ id, a: p(0, 0, 0.032), b: p(0, 0, 0.07), r: RAYON.poing, r2: RAYON.poing })
  else {
    // paume (deux boudins côte à côte), puis doigts : tendus, ou repliés autour de ce qu'ils tiennent
    const bout = s.main === 'ouverte' ? 0.16 : 0.085
    for (const y of [-0.026, 0.026]) out.push({ id, a: p(0, y, 0.012), b: p(0, y, bout), r: RAYON.paume + 0.001, r2: RAYON.paume - 0.002 })
  }
  return out
}

export function capsulesJambe(c: Cote, s: Pick<CoteCorps, 'hanche' | 'genou' | 'cheville' | 'qPied' | 'balle' | 'qOrteils'>): Capsule[] {
  const h = DIM.hautCheville
  return [
    { id: `cuisse${c}`, a: s.hanche, b: s.genou, r: RAYON.cuisse[0], r2: RAYON.cuisse[1] },
    { id: `jambe${c}`, a: s.genou, b: s.cheville, r: RAYON.jambe[0], r2: RAYON.jambe[1] },
    { id: `pied${c}`, a: avec(s.cheville, s.qPied, 0, RAYON.pied - h, -0.026), b: avec(s.cheville, s.qPied, 0, RAYON.pied - h - 0.004, 0.1), r: RAYON.pied, r2: RAYON.pied - 0.004 },
    { id: `orteils${c}`, a: avec(s.balle, s.qOrteils, 0, RAYON.orteils, 0), b: avec(s.balle, s.qOrteils, 0, RAYON.orteils, 0.045), r: RAYON.orteils, r2: RAYON.orteils - 0.002 },
  ]
}

// ---------------------------------------------------------------------------
// Masses et équilibre
// ---------------------------------------------------------------------------

/** Segments du corps : fraction du poids (tables de Dempster) et centre de masse. */
/** Membre entier, pour dire lequel est arrêté par une cible. */
export type MembreEntier = `${'bras' | 'jambe'}${Cote}`

export function masses(j: Joints): { m: number; p: Vector3; membre?: MembreEntier }[] {
  const parts: { m: number; p: Vector3; membre?: MembreEntier }[] = [
    { m: 0.081, p: j.head },
    { m: 0.216, p: avec(j.chest, j.qChest, 0, -0.12, 0) },
    { m: 0.139, p: j.spineMid },
    { m: 0.142, p: j.hips },
  ]
  for (const c of ['L', 'R'] as const) {
    const s = cote(j, c)
    parts.push(
      { m: 0.028, p: milieu(s.epaule, s.coude), membre: `bras${c}` },
      { m: 0.016, p: milieu(s.coude, s.poignet), membre: `bras${c}` },
      { m: 0.006, p: avec(s.poignet, s.qMain, 0, 0, 0.05), membre: `bras${c}` },
      { m: 0.1, p: milieu(s.hanche, s.genou, 0.433), membre: `jambe${c}` },
      { m: 0.0465, p: milieu(s.genou, s.cheville, 0.433), membre: `jambe${c}` },
      { m: 0.0145, p: avec(s.cheville, s.qPied, 0, -0.04, 0.05), membre: `jambe${c}` },
    )
  }
  return parts
}

/** Centre de gravité du corps. */
export function centreDeGravite(j: Joints): Vector3 {
  const g = new Vector3()
  for (const { m, p } of masses(j)) g.addScaledVector(p, m)
  return g
}

/** Points du dessous du pied, avec la largeur : talon (2), avant du pied (2), bout des orteils (2). */
export function pointsDuPied(s: Pick<CoteCorps, 'cheville' | 'qPied' | 'balle' | 'qOrteils'>): Vector3[] {
  const h = -DIM.hautCheville
  return [
    ...[-0.032, 0.032].map((x) => avec(s.cheville, s.qPied, x, h, -DIM.talon + 0.005)),
    ...[-0.042, 0.042].map((x) => avec(s.cheville, s.qPied, x, h, DIM.balle)),
    ...[-0.034, 0.034].map((x) => avec(s.balle, s.qOrteils, x, 0, DIM.pointe - DIM.balle - 0.008)),
  ]
}

/** Au-dessus de cette hauteur (m), un point du pied ne porte plus. */
export const HAUTEUR_APPUI = 0.012

/** Points du pied posés au sol (talon, avant du pied, orteils), largeur du pied comprise. */
export function appuis(j: Joints, tolerance = HAUTEUR_APPUI): Vector3[] {
  return (['L', 'R'] as const).flatMap((c) => pointsDuPied(cote(j, c))).filter((p) => p.y < tolerance)
}

/** Point le plus bas de chaque pied (négatif : sous le sol). */
export function basDuPied(j: Joints, c: Cote): number {
  return Math.min(...pointsDuPied(cote(j, c)).map((p) => p.y))
}

export function enveloppe(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (p.length < 3) return p
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const bas: [number, number][] = []
  for (const q of p) {
    while (bas.length >= 2 && cross(bas[bas.length - 2], bas[bas.length - 1], q) <= 0) bas.pop()
    bas.push(q)
  }
  const haut: [number, number][] = []
  for (const q of [...p].reverse()) {
    while (haut.length >= 2 && cross(haut[haut.length - 2], haut[haut.length - 1], q) <= 0) haut.pop()
    haut.push(q)
  }
  return [...bas.slice(0, -1), ...haut.slice(0, -1)]
}

/**
 * Position d'un point du sol par rapport à une surface d'appui : distance signée au bord
 * (positive à l'intérieur) et point de la surface le plus proche.
 */
export function dansAppui(poly: [number, number][], x: number, z: number): { marge: number; proche: [number, number] } {
  if (poly.length === 0) return { marge: -Infinity, proche: [x, z] }
  let d = Infinity
  let dedans = poly.length >= 3
  let proche: [number, number] = [x, z]
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i]
    const [bx, bz] = poly[(i + 1) % poly.length]
    const ex = bx - ax
    const ez = bz - az
    // polygone dans le sens trigonométrique : l'intérieur est à gauche de chaque arête
    if (ex * (z - az) - ez * (x - ax) < 0) dedans = false
    const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-12)))
    const p: [number, number] = [ax + u * ex, az + u * ez]
    const e = Math.hypot(x - p[0], z - p[1])
    if (e < d) {
      d = e
      proche = p
    }
  }
  return dedans ? { marge: d, proche: [x, z] } : { marge: -d, proche }
}

/**
 * Équilibre statique : distance (m) entre la projection du centre de gravité au sol et le bord
 * de la surface d'appui. Positive = à l'intérieur (stable), négative = à l'extérieur.
 */
export function equilibre(j: Joints): { centre: Vector3; marge: number; polygone: [number, number][] } {
  const centre = centreDeGravite(j)
  const poly = enveloppe(appuis(j).map((p) => [p.x, p.z]))
  if (poly.length < 3) return { centre, marge: -1, polygone: poly }
  return { centre, marge: dansAppui(poly, centre.x, centre.z).marge, polygone: poly }
}

// ---------------------------------------------------------------------------
// Repères (cibles) et surfaces (ce qui touche)
// ---------------------------------------------------------------------------

/**
 * Bâton tenu par l'autre : on le saisit à cette distance de son poing (m), vers la pointe, assez loin
 * pour que les deux mains tiennent côte à côte. Rayon du bâton (m).
 */
export const PRISE_BATON = { ecart: 0.15, rayon: 0.016 } as const
/** Un coup de pied bas vise l'extérieur de la cuisse, à cette part de sa longueur depuis la hanche. */
const BAS_DE_CUISSE = 0.62
/** …avec le tiers inférieur du tibia. */
const BAS_DU_TIBIA = 0.66

/** Repères du corps, par ex. pour viser ou saisir. Suffixe L / R = côté gauche / droit de l'acteur. */
export function repere(j: Joints, nom: string): Vector3 {
  const c = (nom.endsWith('L') ? 'L' : 'R') as Cote
  const s = cote(j, c)
  const x = SIGNE[c]
  switch (nom.replace(/[LR]$/, '')) {
    case 'tete':
      return j.head.clone()
    case 'menton':
      return avec(j.head, j.qHead, 0, -0.09, 0.066)
    case 'nez':
      return avec(j.head, j.qHead, 0, -0.01, 0.094)
    case 'machoire':
      return avec(j.head, j.qHead, 0.064 * x, -0.06, 0.042)
    case 'tempe':
      return avec(j.head, j.qHead, 0.085 * x, 0.02, 0.03)
    case 'oreille':
      return avec(j.head, j.qHead, 0.09 * x, 0, -0.01)
    case 'gorge':
      return avec(j.neck, j.qChest, 0, -0.01, 0.05)
    case 'nuque':
      return avec(j.neck, j.qChest, 0, 0, -0.05)
    case 'plexus':
      return avec(j.chest, j.qChest, 0, -0.17, 0.11)
    case 'foie':
      return avec(j.chest, j.qChest, -0.11, -0.27, 0.08)
    case 'ventre':
      return avec(j.spineMid, j.qSpineMid, 0, 0, 0.1)
    case 'basVentre':
      return avec(j.hips, j.qHips, 0, -0.08, 0.1)
    case 'entrejambe':
      // à la surface, devant, là où un genou arrive entre les cuisses
      return avec(j.hips, j.qHips, 0, -0.12, 0.09)
    case 'aisselle':
      // creux sous l'épaule, sur la peau des côtes : là où l'on serre un bras enroulé
      return avec(j.chest, j.qChest, (DEMI_LARGEUR.thorax + RAYON.thorax + 0.005) * x, -0.12, 0)
    case 'epaule':
      return s.epaule.clone()
    case 'bras':
      return milieu(s.epaule, s.coude)
    case 'coude':
      return s.coude.clone()
    case 'avantBras':
      return milieu(s.coude, s.poignet)
    case 'avantBrasPoignet':
      // avant-bras, près du poignet : là où l'on bloque un bras armé
      return milieu(s.coude, s.poignet, 0.7)
    case 'poignet':
      // là où une main le saisit : juste sous l'articulation, côté avant-bras
      return milieu(s.coude, s.poignet, 1 - PRISE.recul / DIM.foreArm)
    case 'main':
      return avec(s.poignet, s.qMain, 0, 0, 0.06)
    case 'baton':
      // sur le bâton que tient cette main, un peu au-delà du poing (voir objets.ts)
      return avec(s.poignet, s.qMain, 0, PRISE_BATON.ecart, 0.055)
    case 'hanche':
      return s.hanche.clone()
    case 'cuisse':
      return milieu(s.hanche, s.genou, BAS_DE_CUISSE)
    case 'genou':
      return s.genou.clone()
    case 'cheville':
      return s.cheville.clone()
    case 'patte': {
      // face avant de la patte d'ours tenue par cette main
      if (!s.patte) throw new Error(`Pas de patte d'ours dans la main ${c}`)
      return s.patte.pos.clone().addScaledVector(s.patte.normal, PATTE.ecart + PATTE.epaisseur / 2)
    }
  }
  throw new Error(`Repère inconnu : ${nom}`)
}

/**
 * Rayon du membre autour d'un repère pris sur son axe (bras, avant-bras, poignet…) : un contact
 * parfait laisse cette distance entre la surface qui touche et le repère. 0 pour un point de surface.
 */
export function rayonRepere(nom: string): number {
  switch (nom.replace(/[LR]$/, '')) {
    case 'bras':
      return rayonBras(0.5)
    case 'epaule':
      return RAYON.epaules
    case 'avantBras':
      return rayonAvantBras(0.5)
    case 'avantBrasPoignet':
      return rayonAvantBras(0.7)
    case 'poignet':
      return rayonAvantBras(1 - PRISE.recul / DIM.foreArm)
    case 'coude':
      return RAYON.avantBras[0]
    case 'cuisse':
      return RAYON.cuisse[0] + (RAYON.cuisse[1] - RAYON.cuisse[0]) * BAS_DE_CUISSE
    case 'baton':
      return PRISE_BATON.rayon
    default:
      return 0
  }
}

export interface Surface {
  point: Vector3
  /** Direction vers laquelle la surface fait face (unitaire). */
  normale: Vector3
}

/**
 * Surfaces qui frappent ou qui bloquent. Avant-bras : la face « musculaire » est le côté de
 * la paume (fléchisseurs), le « dos » le côté du dos de la main ; le cubitus forme l'arête
 * osseuse côté auriculaire, le radius l'arête côté pouce.
 */
export function surface(j: Joints, nom: string): Surface {
  const c = (nom.endsWith('L') ? 'L' : 'R') as Cote
  const s = cote(j, c)
  const x = SIGNE[c]
  const dirAvantBras = (dx: number, dy: number) => new Vector3(dx, dy, 0).applyQuaternion(s.qAvantBras).normalize()
  const surAvantBras = (n: Vector3) => ({ point: milieu(s.coude, s.poignet, 0.55).addScaledVector(n, rayonAvantBras(0.55)), normale: n })
  switch (nom.replace(/[LR]$/, '')) {
    case 'phalanges':
      return { point: avec(s.poignet, s.qMain, 0, 0.012, 0.108), normale: new Vector3(0, 0, 1).applyQuaternion(s.qMain) }
    case 'paume': {
      const n = new Vector3(-x, 0, 0).applyQuaternion(s.qMain)
      return { point: avec(s.poignet, s.qMain, -x * RAYON.paume, 0, PRISE.avant), normale: n }
    }
    case 'avantBras': // sans préciser la face
    case 'avantBrasMusculaire':
      return surAvantBras(dirAvantBras(-x, 0))
    case 'avantBrasDos':
      return surAvantBras(dirAvantBras(x, 0))
    case 'cubitus':
      return surAvantBras(dirAvantBras(0, -1))
    case 'radius':
      return surAvantBras(dirAvantBras(0, 1))
    case 'coude': {
      const n = s.coude.clone().sub(milieu(s.epaule, s.poignet)).normalize()
      return { point: s.coude.clone().addScaledVector(n, RAYON.avantBras[0]), normale: n }
    }
    case 'genou': {
      // dessus du genou plié, celui qui frappe (coup de genou)
      const n = s.genou.clone().sub(s.hanche).normalize()
      return { point: s.genou.clone().addScaledVector(n, RAYON.cuisse[1]), normale: n }
    }
    case 'tibia': {
      const axe = s.cheville.clone().sub(s.genou).normalize()
      const avant = new Vector3(0, 0, 1).applyQuaternion(s.qPied)
      const n = avant.sub(axe.clone().multiplyScalar(avant.dot(axe))).normalize()
      return { point: milieu(s.genou, s.cheville, BAS_DU_TIBIA).addScaledVector(n, RAYON.jambe[0] + (RAYON.jambe[1] - RAYON.jambe[0]) * BAS_DU_TIBIA), normale: n }
    }
  }
  throw new Error(`Surface inconnue : ${nom}`)
}

/** Coude ou genou : ils touchent par n'importe quel point de leur pointe arrondie (centre et rayon). */
export function pointeArticulation(j: Joints, nom: string): { centre: Vector3; rayon: number } | undefined {
  const s = cote(j, nom.slice(-1) as Cote)
  switch (nom.slice(0, -1)) {
    case 'coude':
      return { centre: s.coude, rayon: RAYON.avantBras[0] }
    case 'genou':
      return { centre: s.genou, rayon: RAYON.cuisse[1] }
  }
  return undefined
}

export type FaceAvantBras = 'musculaire' | 'dos' | 'cubitus' | 'radius'

/** Face de l'avant-bras tournée vers `direction` (par ex. vers le coup qui arrive). */
export function faceAvantBras(j: Joints, c: Cote, direction: Vector3): FaceAvantBras {
  const s = cote(j, c)
  const xL = new Vector3(1, 0, 0).applyQuaternion(s.qAvantBras)
  const yL = new Vector3(0, 1, 0).applyQuaternion(s.qAvantBras)
  const anterieur = -SIGNE[c] * direction.dot(xL)
  const radial = direction.dot(yL)
  const a = (Math.atan2(radial, anterieur) * 180) / Math.PI
  if (Math.abs(a) <= 45) return 'musculaire'
  if (Math.abs(a) >= 135) return 'dos'
  return a > 0 ? 'radius' : 'cubitus'
}

// ---------------------------------------------------------------------------
// Angles anatomiques et limites articulaires
// ---------------------------------------------------------------------------

const deg = (r: number) => (r * 180) / Math.PI

export function angles(p: Pose, j: Joints) {
  const flexion = (a: Vector3, b: Vector3, c: Vector3) => deg(b.clone().sub(a).angleTo(c.clone().sub(b)))
  // buste par rapport au bassin : torsion, flexion, inclinaison sur le côté
  const tronc = new Euler().setFromQuaternion(j.qHips.clone().invert().multiply(j.qChest), 'YXZ')
  const out: Record<string, number> = {
    torsionBuste: deg(tronc.y),
    flexionBuste: deg(tronc.x),
    inclinaisonBuste: deg(tronc.z),
    teteRotation: p.head?.yaw ?? 0,
    teteFlexion: p.head?.pitch ?? 0,
    teteInclinaison: p.head?.roll ?? 0,
  }
  for (const c of ['L', 'R'] as const) {
    const s = cote(j, c)
    const h = c === 'L' ? p.handL : p.handR
    out[`coude${c}`] = flexion(s.epaule, s.coude, s.poignet)
    out[`rotationBras${c}`] = c === 'L' ? j.rotationBrasL : j.rotationBrasR
    out[`horsConeEpaule${c}`] = c === 'L' ? j.horsConeL : j.horsConeR
    out[`genou${c}`] = flexion(s.hanche, s.genou, s.cheville)
    out[`pronation${c}`] = h.roll ?? 0
    out[`poignet${c}`] = h.poignet ?? 0
    out[`inclinaison${c}`] = h.inclinaison ?? 0
    out[`hausseEpaule${c}`] = h.epaule?.hausse ?? 0
    // le genou plie vers l'avant, au-dessus des orteils (jamais vers l'arrière ni en dedans)
    // (mesuré autour du tibia : une pointe tendue ne change pas le sens du genou)
    const tibia = s.cheville.clone().sub(s.genou).normalize()
    const autour = (d: Vector3) => d.sub(tibia.clone().multiplyScalar(d.dot(tibia))).normalize()
    const pli = s.genou.clone().sub(milieu(s.hanche, s.cheville))
    out[`sensGenou${c}`] = pli.lengthSq() < 1e-6 ? 1 : autour(pli).dot(autour(new Vector3(0, 0, 1).applyQuaternion(s.qPied)))
    Object.assign(out, anglesJambe(j, c))
  }
  return out
}

/**
 * Hanche (flexion, écartement, rotation : + = externe) et cheville (flexion : + = genou au-dessus
 * des orteils, − = pointe tendue ; roulis : + = plante tournée vers l'intérieur), en degrés.
 */
export function anglesJambe(j: Joints, c: Cote): Record<string, number> {
  const s = cote(j, c)
  const x = SIGNE[c]
  const qi = j.qHips.clone().invert()
  const cuisse = s.genou.clone().sub(s.hanche).normalize().applyQuaternion(qi)
  const tibia = s.cheville.clone().sub(s.genou).normalize()
  const out: Record<string, number> = {
    [`hancheFlexion${c}`]: deg(Math.atan2(cuisse.z, -cuisse.y)),
    [`hancheEcart${c}`]: deg(Math.asin(borne(cuisse.x * x))),
    [`cheville${c}`]: deg(new Vector3(0, 0, 1).applyQuaternion(s.qPied).angleTo(tibia)) - 90,
    [`roulisPied${c}`]: (deg(new Vector3(1, 0, 0).applyQuaternion(s.qPied).angleTo(tibia)) - 90) * x,
  }
  // rotation de la hanche : où regarde le genou, par rapport à la cuisse amenée sans tourner
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), cuisse)
  const t = tibia.clone().applyQuaternion(qi)
  const devant = t.sub(cuisse.clone().multiplyScalar(t.dot(cuisse))).negate()
  // jambe presque tendue : la direction du genou n'est plus définie par le tibia
  out[`hancheRotation${c}`] =
    devant.length() < 0.15
      ? 0
      : deg(Math.atan2(devant.dot(new Vector3(x, 0, 0).applyQuaternion(q)), devant.dot(new Vector3(0, 0, 1).applyQuaternion(q))))
  return out
}

const borne = (x: number) => Math.max(-1, Math.min(1, x))

/**
 * Plages articulaires admises (degrés ; mètres pour l'épaule), d'après les normes cliniques
 * (AAOS et tables usuelles), avec la marge d'un pratiquant échauffé.
 */
export const LIMITES: Record<string, [number, number]> = {
  torsionBuste: [-50, 50],
  flexionBuste: [-30, 65],
  inclinaisonBuste: [-35, 35],
  teteRotation: [-80, 80],
  teteFlexion: [-45, 50],
  teteInclinaison: [-40, 40],
  coude: [FLEXION_COUDE_MIN - 0.5, FLEXION_COUDE_MAX + 0.5],
  rotationBras: AMPLITUDE_EPAULE.rotation,
  horsConeEpaule: [0, 2],
  genou: [0, 145],
  pronation: [-90, 90],
  poignet: [-75, 70],
  inclinaison: [-35, 25],
  hausseEpaule: [-0.03, 0.05],
  sensGenou: [0.2, 1],
  hancheFlexion: [-25, 120],
  hancheEcart: [-25, 45],
  hancheRotation: [-45, 50],
  // en appui, genou plié, la cheville fléchit plus que sur une table d'examen
  cheville: [-55, 40],
  roulisPied: [-20, 35],
}

/** Articulations hors de leur plage. */
export function horsLimites(p: Pose, j: Joints): string[] {
  const a = angles(p, j)
  const out: string[] = []
  for (const [nom, val] of Object.entries(a)) {
    const lim = LIMITES[nom.replace(/[LR]$/, '')]
    if (lim && (val < lim[0] - 0.05 || val > lim[1] + 0.05)) out.push(`${nom} = ${val.toFixed(1)} (plage ${lim[0]} à ${lim[1]})`)
  }
  return out
}
