import { courbe } from './courbes'
import { chevilleDepuisBalle, FERMETURE, pointBalle, solvePose } from './skeleton'
import type { Appui, Clip, FootPose, HandPose, Key, Membre, Pose, Vec3 } from './types'

const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const lerpN = (a: number | undefined, b: number | undefined, u: number) => lerp(a ?? 0, b ?? 0, u)
const lerpV = (a: Vec3, b: Vec3, u: number): Vec3 => [
  lerp(a[0], b[0], u),
  lerp(a[1], b[1], u),
  lerp(a[2], b[2], u),
]

const DEFAULT_ELBOW: Vec3 = [0.25, -1, 0.2]

function lerpHand(a: HandPose, b: HandPose, u: number): HandPose {
  const m: HandPose = {
    pos: lerpV(a.pos, b.pos, u),
    roll: lerpN(a.roll, b.roll, u),
    elbow: lerpV(a.elbow ?? DEFAULT_ELBOW, b.elbow ?? DEFAULT_ELBOW, u),
    pad: a.pad && b.pad ? lerpV(a.pad, b.pad, u) : u < 0.5 ? a.pad : b.pad,
    main: u < 0.5 ? a.main : b.main,
    poignet: lerpN(a.poignet, b.poignet, u),
    inclinaison: lerpN(a.inclinaison, b.inclinaison, u),
    fermeture: lerp(a.fermeture ?? FERMETURE[a.main ?? 'poing'], b.fermeture ?? FERMETURE[b.main ?? 'poing'], u),
  }
  if (a.epaule || b.epaule)
    m.epaule = {
      hausse: lerpN(a.epaule?.hausse, b.epaule?.hausse, u),
      avance: lerpN(a.epaule?.avance, b.epaule?.avance, u),
    }
  return m
}

/**
 * Le pied est interpolé autour de l'avant du pied (et non de la cheville) : quand il
 * tourne sur place, c'est le talon qui se déplace, comme dans un vrai pivot.
 */
function lerpFoot(a: FootPose, b: FootPose, u: number): FootPose {
  const yaw = lerpN(a.yaw, b.yaw, u)
  const pitch = lerpN(a.pitch, b.pitch, u)
  const genou = a.genou && b.genou ? lerpV(a.genou, b.genou, u) : u < 0.5 ? a.genou : b.genou
  const libre = a.suit || b.suit ? { pointe: lerpN(a.pointe ?? b.pointe, b.pointe ?? a.pointe, u), suit: lerpN(a.suit, b.suit, u) } : {}
  if (u <= 0) return { pos: a.pos, yaw, pitch, genou, ...libre }
  if (u >= 1) return { pos: b.pos, yaw, pitch, genou, ...libre }
  // en l'air, dans un coup de pied, c'est la cheville qui suit la jambe
  if (a.suit || b.suit) return { pos: lerpV(a.pos, b.pos, u), yaw, pitch, genou, ...libre }
  const balle = lerpV(pointBalle(a), pointBalle(b), u)
  return { pos: chevilleDepuisBalle(balle, yaw, pitch), yaw, pitch, genou }
}

/** Mélange de deux poses (u entre 0 et 1). */
export function mixPose(a: Pose, b: Pose, u: number): Pose {
  return {
    hips: {
      pos: lerpV(a.hips.pos, b.hips.pos, u),
      yaw: lerpN(a.hips.yaw, b.hips.yaw, u),
      pitch: lerpN(a.hips.pitch, b.hips.pitch, u),
      roll: lerpN(a.hips.roll, b.hips.roll, u),
    },
    chest: {
      yaw: lerpN(a.chest.yaw, b.chest.yaw, u),
      pitch: lerpN(a.chest.pitch, b.chest.pitch, u),
      roll: lerpN(a.chest.roll, b.chest.roll, u),
    },
    head: {
      yaw: lerpN(a.head?.yaw, b.head?.yaw, u),
      pitch: lerpN(a.head?.pitch, b.head?.pitch, u),
      roll: lerpN(a.head?.roll, b.head?.roll, u),
    },
    handL: lerpHand(a.handL, b.handL, u),
    handR: lerpHand(a.handR, b.handR, u),
    footL: lerpFoot(a.footL, b.footL, u),
    footR: lerpFoot(a.footR, b.footR, u),
  }
}

/**
 * Chaîne cinétique : pose intermédiaire où chaque segment a avancé à son propre rythme
 * (0 = pose a, 1 = pose b). Pour une frappe puissante, les pieds et le bassin partent
 * avant les épaules, et le poing arrive en dernier.
 */
export function chaine(a: Pose, b: Pose, u: { pieds: number; bassin: number; buste: number; bras: number }): Pose {
  const pieds = mixPose(a, b, u.pieds)
  const bassin = mixPose(a, b, u.bassin)
  const buste = mixPose(a, b, u.buste)
  const bras = mixPose(a, b, u.bras)
  return {
    hips: bassin.hips,
    chest: buste.chest,
    head: buste.head,
    handL: bras.handL,
    handR: bras.handR,
    footL: pieds.footL,
    footR: pieds.footR,
  }
}

/** Place réelle des coudes dans une pose clé, une fois l'épaule prise en compte (calculée une fois par pose). */
const coudesDejaCalcules = new WeakMap<Pose, { L: Vec3; R: Vec3 }>()
export function coudesResolus(p: Pose): { L: Vec3; R: Vec3 } {
  let r = coudesDejaCalcules.get(p)
  if (!r) {
    const j = solvePose(p)
    r = { L: j.directionCoudeL, R: j.directionCoudeR }
    coudesDejaCalcules.set(p, r)
  }
  return r
}

/**
 * Direction du coude entre deux clés. Mélange simple tant que les deux directions sont proches ;
 * quand elles sont presque opposées (d'« en haut » à « en bas »), le mélange passerait par zéro
 * et le coude sauterait : on tourne alors sur l'arc, par l'extérieur du bras.
 */
export function tourner(a: Vec3, b: Vec3, u: number): Vec3 {
  const na = Math.hypot(...a) || 1
  const nb = Math.hypot(...b) || 1
  const va: Vec3 = [a[0] / na, a[1] / na, a[2] / na]
  const vb: Vec3 = [b[0] / nb, b[1] / nb, b[2] / nb]
  const cos = Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]))
  if (cos > -0.9) return lerpV(a, b, u)
  let w: Vec3
  if (cos < -0.9995) {
    // directions opposées : on passe par l'extérieur (perpendiculaire à a, du côté du bras)
    const ext: Vec3 = [1, 0, 0]
    const d = ext[0] * va[0]
    w = [ext[0] - d * va[0], -d * va[1], -d * va[2]]
    const n = Math.hypot(...w) || 1
    w = [w[0] / n, w[1] / n, w[2] / n]
    const ang = Math.PI * u
    return [va[0] * Math.cos(ang) + w[0] * Math.sin(ang), va[1] * Math.cos(ang) + w[1] * Math.sin(ang), va[2] * Math.cos(ang) + w[2] * Math.sin(ang)]
  }
  const omega = Math.acos(cos)
  const s0 = Math.sin((1 - u) * omega) / Math.sin(omega)
  const s1 = Math.sin(u * omega) / Math.sin(omega)
  return [va[0] * s0 + vb[0] * s1, va[1] * s0 + vb[1] * s1, va[2] * s0 + vb[2] * s1]
}

/**
 * Pose voulue à l'instant `t` : l'intention de l'auteur, avant le calcul du mouvement (appuis,
 * équilibre, contacts : voir mouvement.ts). Sert à l'atelier et à la construction des clips.
 */
export function samplePose(keys: Key[], t: number): Pose {
  if (keys.length === 0) throw new Error('Piste sans clé')
  if (t <= keys[0].t) return keys[0].pose
  const last = keys[keys.length - 1]
  if (t >= last.t) return last.pose
  let i = 1
  while (keys[i].t < t) i++
  const a = keys[i - 1]
  const b = keys[i]
  if (b.t === t) return b.pose
  const u = courbe([a.t, b.t], [0, 1])(t)
  const m = mixPose(a.pose, b.pose, u)
  const ca = coudesResolus(a.pose)
  const cb = coudesResolus(b.pose)
  m.handL = { ...m.handL, elbow: tourner(ca.L, cb.L, u) }
  m.handR = { ...m.handR, elbow: tourner(ca.R, cb.R, u) }
  return m
}

// ---------------------------------------------------------------------------
// Miroir (pratiquant gaucher / garde inversée)
// ---------------------------------------------------------------------------

const mx = (p: Vec3): Vec3 => [-p[0], p[1], p[2]]
const neg = (n: number | undefined) => (n === undefined ? undefined : -n)

/** Gauche ↔ droite dans un nom de repère ou de surface (« poignetR » → « poignetL »). */
export function autreCote(nom: string): string {
  if (nom.endsWith('L')) return `${nom.slice(0, -1)}R`
  if (nom.endsWith('R')) return `${nom.slice(0, -1)}L`
  return nom
}

function mirrorHand(h: HandPose): HandPose {
  return {
    ...h,
    pos: mx(h.pos),
    pad: h.pad ? mx(h.pad) : undefined,
  }
}
function mirrorFoot(f: FootPose): FootPose {
  return { ...f, pos: mx(f.pos), yaw: neg(f.yaw), genou: f.genou && mx(f.genou) }
}

export function mirrorPose(p: Pose): Pose {
  return {
    hips: { pos: mx(p.hips.pos), yaw: neg(p.hips.yaw), pitch: p.hips.pitch, roll: neg(p.hips.roll) },
    chest: { yaw: neg(p.chest.yaw), pitch: p.chest.pitch, roll: neg(p.chest.roll) },
    head: p.head ? { yaw: neg(p.head.yaw), pitch: p.head.pitch, roll: neg(p.head.roll) } : undefined,
    handL: mirrorHand(p.handR),
    handR: mirrorHand(p.handL),
    footL: mirrorFoot(p.footR),
    footR: mirrorFoot(p.footL),
  }
}

const mirrorAppuis = (a: Appui[] | undefined) => a?.map((x) => ({ ...x, pied: mirrorFoot(x.pied) }))

const SWAP: Record<Membre, Membre> = { handL: 'handR', handR: 'handL', footL: 'footR', footR: 'footL' }
const COTE = { L: 'R', R: 'L' } as const

/**
 * Version gaucher : image miroir exacte. Les règles (points clés) restent celles du clip
 * d'origine : elles donnent le même résultat par symétrie.
 */
export function mirrorClip(c: Clip): Clip {
  const m: Clip = {
    ...c,
    acteurs: c.acteurs.map((a) => ({
      ...a,
      placement: { pos: mx(a.placement.pos), yaw: -a.placement.yaw },
      keys: a.keys.map((k) => ({ ...k, pose: mirrorPose(k.pose) })),
      appuis: a.appuis ? { footL: mirrorAppuis(a.appuis.footR), footR: mirrorAppuis(a.appuis.footL) } : undefined,
    })),
    traces: c.traces?.map((tr) => (tr.membre === 'objet' ? tr : { ...tr, membre: SWAP[tr.membre] })),
    objets: c.objets?.map((o) => ({ ...o, porteurs: o.porteurs.map((p) => ({ ...p, main: COTE[p.main] })) })),
    contacts: c.contacts?.map((ct) => ({
      ...ct,
      de: { ...ct.de, surface: autreCote(ct.de.surface) },
      sur: { ...ct.sur, repere: autreCote(ct.sur.repere) },
      recul: ct.recul ? { ...ct.recul, membre: ct.recul.membre === 'handL' ? 'handR' : ct.recul.membre === 'handR' ? 'handL' : ct.recul.membre } : undefined,
    })),
  }
  originaux.set(m, c)
  return m
}

const originaux = new WeakMap<Clip, Clip>()

/** Clip droitier dont celui-ci est l'image miroir. */
export const originalDe = (c: Clip): Clip | undefined => originaux.get(c)

/** Étape courante pour le mode pas à pas. */
export function currentStep(clip: Clip, t: number) {
  let idx = 0
  clip.etapes.forEach((s, i) => {
    if (s.t <= t + 1e-6) idx = i
  })
  return idx
}
