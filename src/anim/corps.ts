import { Quaternion, Vector3 } from 'three'
import { AMPLITUDE_EPAULE } from './epaule'
import { BALLE_PIED, TALON_PIED, v, type Joints } from './skeleton'
import type { Pose } from './types'

/*
 * Modèle du corps : volumes (pour le dessin et les collisions), masses (équilibre),
 * repères (cibles : menton, foie, poignet…), surfaces (ce qui frappe ou bloque :
 * phalanges, face musculaire de l'avant-bras…) et limites articulaires.
 * Tout se calcule à partir des articulations (`Joints`) d'un acteur, dans son repère.
 */

/** Rayons des volumes (m) : le mannequin est dessiné et testé avec les mêmes valeurs. */
export const RAYON = {
  bras: 0.046,
  avantBras: 0.039,
  main: 0.042,
  cuisse: 0.068,
  jambe: 0.052,
  pied: 0.035,
  cou: 0.045,
  epaules: 0.058,
  abdomen: 0.105,
  lombaires: 0.1,
  thorax: 0.11,
  bassin: 0.1,
  tete: 0.1,
} as const

/** Patte d'ours : disque tenu devant la main (rayon, épaisseur, écart avec la main). */
export const PATTE = { rayon: 0.11, epaisseur: 0.06, ecart: 0.04 } as const

const avec = (o: Vector3, q: Quaternion, x: number, y: number, z: number) => o.clone().add(new Vector3(x, y, z).applyQuaternion(q))
const milieu = (a: Vector3, b: Vector3, u = 0.5) => a.clone().lerp(b, u)

type Cote = 'L' | 'R'
const SIGNE: Record<Cote, 1 | -1> = { L: 1, R: -1 }

/** Articulations d'un côté. */
export function cote(j: Joints, c: Cote) {
  return c === 'L'
    ? { epaule: j.shoulderL, coude: j.elbowL, poignet: j.wristL, qAvantBras: j.qForeArmL, qMain: j.qFistL, main: j.mainL, hanche: j.hipL, genou: j.kneeL, cheville: j.ankleL, qPied: j.qFootL, patte: j.padL }
    : { epaule: j.shoulderR, coude: j.elbowR, poignet: j.wristR, qAvantBras: j.qForeArmR, qMain: j.qFistR, main: j.mainR, hanche: j.hipR, genou: j.kneeR, cheville: j.ankleR, qPied: j.qFootR, patte: j.padR }
}

// ---------------------------------------------------------------------------
// Volumes (capsules)
// ---------------------------------------------------------------------------

export interface Capsule {
  id: string
  a: Vector3
  b: Vector3
  r: number
}

export function capsules(j: Joints): Capsule[] {
  const list: Capsule[] = [
    { id: 'tete', a: j.head, b: j.head, r: RAYON.tete },
    { id: 'cou', a: j.chest, b: j.neck, r: RAYON.cou },
    { id: 'thorax', a: avec(j.chest, j.qChest, 0.07, -0.13, 0), b: avec(j.chest, j.qChest, -0.07, -0.13, 0), r: RAYON.thorax },
    { id: 'abdomen', a: j.waist, b: j.spineMid, r: RAYON.lombaires },
    { id: 'bassin', a: avec(j.hips, j.qHips, 0.06, 0.02, 0), b: avec(j.hips, j.qHips, -0.06, 0.02, 0), r: RAYON.bassin },
    { id: 'epaules', a: j.shoulderL, b: j.shoulderR, r: RAYON.epaules },
  ]
  for (const c of ['L', 'R'] as const) {
    const s = cote(j, c)
    list.push(
      { id: `bras${c}`, a: s.epaule, b: s.coude, r: RAYON.bras },
      { id: `avantBras${c}`, a: s.coude, b: s.poignet, r: RAYON.avantBras },
      { id: `main${c}`, a: avec(s.poignet, s.qMain, 0, 0, 0.03), b: avec(s.poignet, s.qMain, 0, 0, 0.08), r: RAYON.main },
      { id: `cuisse${c}`, a: s.hanche, b: s.genou, r: RAYON.cuisse },
      { id: `jambe${c}`, a: s.genou, b: s.cheville, r: RAYON.jambe },
      { id: `pied${c}`, a: avec(s.cheville, s.qPied, 0, -0.05, -0.04), b: avec(s.cheville, s.qPied, 0, -0.05, 0.16), r: RAYON.pied },
    )
  }
  return list
}

// ---------------------------------------------------------------------------
// Masses et équilibre
// ---------------------------------------------------------------------------

/** Centre de gravité : masses des segments en fraction du poids du corps (tables de Dempster). */
export function centreDeGravite(j: Joints): Vector3 {
  const parts: [number, Vector3][] = [
    [0.081, j.head],
    [0.216, avec(j.chest, j.qChest, 0, -0.12, 0)],
    [0.139, j.spineMid],
    [0.142, j.hips],
  ]
  for (const c of ['L', 'R'] as const) {
    const s = cote(j, c)
    parts.push(
      [0.028, milieu(s.epaule, s.coude)],
      [0.016, milieu(s.coude, s.poignet)],
      [0.006, avec(s.poignet, s.qMain, 0, 0, 0.05)],
      [0.1, milieu(s.hanche, s.genou, 0.433)],
      [0.0465, milieu(s.genou, s.cheville, 0.433)],
      [0.0145, avec(s.cheville, s.qPied, 0, -0.04, 0.05)],
    )
  }
  const g = new Vector3()
  for (const [m, p] of parts) g.addScaledVector(p, m)
  return g
}

/** Points du pied posés au sol (avant du pied, talon), largeur du pied comprise. */
export function appuis(j: Joints): Vector3[] {
  const pts: Vector3[] = []
  for (const c of ['L', 'R'] as const) {
    const s = cote(j, c)
    for (const base of [BALLE_PIED, TALON_PIED])
      for (const dx of [-0.045, 0.045]) {
        const p = s.cheville.clone().add(v([base[0] + dx, base[1], base[2]]).applyQuaternion(s.qPied))
        if (p.y < 0.035) pts.push(p)
      }
  }
  return pts
}

function enveloppe(points: [number, number][]): [number, number][] {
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
 * Équilibre statique : distance (m) entre la projection du centre de gravité au sol et le bord
 * de la surface d'appui. Positive = à l'intérieur (stable), négative = à l'extérieur.
 */
export function equilibre(j: Joints): { centre: Vector3; marge: number; polygone: [number, number][] } {
  const centre = centreDeGravite(j)
  const poly = enveloppe(appuis(j).map((p) => [p.x, p.z]))
  if (poly.length < 3) return { centre, marge: -1, polygone: poly }
  let marge = Infinity
  let dedans = true
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i]
    const [bx, bz] = poly[(i + 1) % poly.length]
    const ex = bx - ax
    const ez = bz - az
    const l = Math.hypot(ex, ez)
    // polygone dans le sens trigonométrique : l'intérieur est à gauche de chaque arête
    const d = (ex * (centre.z - az) - ez * (centre.x - ax)) / l
    if (d < 0) dedans = false
    marge = Math.min(marge, Math.abs(d))
  }
  return { centre, marge: dedans ? marge : -marge, polygone: poly }
}

// ---------------------------------------------------------------------------
// Repères (cibles) et surfaces (ce qui touche)
// ---------------------------------------------------------------------------

/** Repères du corps, par ex. pour viser ou saisir. Suffixe L / R = côté gauche / droit de l'acteur. */
export function repere(j: Joints, nom: string): Vector3 {
  const c = (nom.endsWith('L') ? 'L' : 'R') as Cote
  const s = cote(j, c)
  const x = SIGNE[c]
  switch (nom.replace(/[LR]$/, '')) {
    case 'tete':
      return j.head.clone()
    case 'menton':
      return avec(j.head, j.qHead, 0, -0.095, 0.075)
    case 'nez':
      return avec(j.head, j.qHead, 0, -0.01, 0.1)
    case 'machoire':
      return avec(j.head, j.qHead, 0.065 * x, -0.06, 0.045)
    case 'tempe':
      return avec(j.head, j.qHead, 0.085 * x, 0.02, 0.03)
    case 'oreille':
      return avec(j.head, j.qHead, 0.075 * x, 0, -0.01)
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
      return avec(j.hips, j.qHips, 0, -0.15, 0.07)
    case 'aisselle':
      // creux sous l'épaule, sur la peau des côtes : là où l'on serre un bras enroulé
      return avec(s.epaule, j.qChest, -0.01 * x, -0.12, 0)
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
      return s.poignet.clone()
    case 'main':
      return avec(s.poignet, s.qMain, 0, 0, 0.06)
    case 'hanche':
      return s.hanche.clone()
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
      return RAYON.bras
    case 'avantBras':
    case 'avantBrasPoignet':
    case 'poignet':
    case 'coude':
      return RAYON.avantBras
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
  const surAvantBras = (n: Vector3) => ({ point: milieu(s.coude, s.poignet, 0.55).addScaledVector(n, RAYON.avantBras), normale: n })
  switch (nom.replace(/[LR]$/, '')) {
    case 'phalanges':
      return { point: avec(s.poignet, s.qMain, 0, 0.012, 0.105), normale: new Vector3(0, 0, 1).applyQuaternion(s.qMain) }
    case 'paume': {
      const n = new Vector3(-x, 0, 0).applyQuaternion(s.qMain)
      return { point: avec(s.poignet, s.qMain, -x * 0.02, 0, 0.03), normale: n }
    }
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
      return { point: s.coude.clone().addScaledVector(n, RAYON.avantBras), normale: n }
    }
    case 'genou': {
      // dessus du genou plié, celui qui frappe (coup de genou)
      const n = s.genou.clone().sub(s.hanche).normalize()
      return { point: s.genou.clone().addScaledVector(n, RAYON.jambe), normale: n }
    }
    case 'tibia': {
      const axe = s.cheville.clone().sub(s.genou).normalize()
      const avant = new Vector3(0, 0, 1).applyQuaternion(s.qPied)
      const n = avant.sub(axe.clone().multiplyScalar(avant.dot(axe))).normalize()
      return { point: milieu(s.genou, s.cheville, 0.5).addScaledVector(n, RAYON.jambe), normale: n }
    }
  }
  throw new Error(`Surface inconnue : ${nom}`)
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
  const out: Record<string, number> = {
    torsionBuste: (p.chest.yaw ?? 0) - (p.hips.yaw ?? 0),
    flexionBuste: (p.chest.pitch ?? 0) - (p.hips.pitch ?? 0),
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
    const orteils = new Vector3(0, 0, 1).applyQuaternion(s.qPied)
    const pli = s.genou.clone().sub(milieu(s.hanche, s.cheville))
    out[`sensGenou${c}`] = pli.lengthSq() < 1e-6 ? 1 : pli.normalize().dot(orteils)
  }
  return out
}

/** Plages articulaires admises (degrés ; mètres pour l'épaule). */
export const LIMITES: Record<string, [number, number]> = {
  torsionBuste: [-50, 50],
  flexionBuste: [-30, 60],
  teteRotation: [-85, 85],
  teteFlexion: [-40, 60],
  teteInclinaison: [-40, 40],
  coude: [0, 160],
  rotationBras: AMPLITUDE_EPAULE.rotation,
  horsConeEpaule: [0, 2],
  genou: [0, 150],
  pronation: [-95, 100],
  poignet: [-75, 75],
  inclinaison: [-35, 25],
  hausseEpaule: [-0.02, 0.07],
  sensGenou: [-0.2, 1],
}

/** Articulations hors de leur plage. */
export function horsLimites(p: Pose, j: Joints): string[] {
  const a = angles(p, j)
  const out: string[] = []
  for (const [nom, val] of Object.entries(a)) {
    const lim = LIMITES[nom.replace(/[LR]$/, '')]
    if (lim && (val < lim[0] - 1e-6 || val > lim[1] + 1e-6)) out.push(`${nom} = ${val.toFixed(1)} (plage ${lim[0]} à ${lim[1]})`)
  }
  return out
}
