import { Vector3 } from 'three'
import { chevilleDepuisBalle, pointBalle, quatYXZ, solvePose, v } from './skeleton'
import type { ActorTrack, Clip, Ease, FootPose, HandPose, Key, Membre, Pose, Vec3 } from './types'

export function ease(kind: Ease | undefined, u: number): number {
  switch (kind ?? 'inOut') {
    case 'linear':
      return u
    case 'in':
      return u * u * u
    case 'out':
      return 1 - (1 - u) ** 3
    case 'inOut':
      return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2
  }
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u
const lerpN = (a: number | undefined, b: number | undefined, u: number) => lerp(a ?? 0, b ?? 0, u)
const lerpV = (a: Vec3, b: Vec3, u: number): Vec3 => [
  lerp(a[0], b[0], u),
  lerp(a[1], b[1], u),
  lerp(a[2], b[2], u),
]

const DEFAULT_ELBOW: Vec3 = [0.25, -1, 0.2]

function lerpHand(a: HandPose, b: HandPose, u: number): HandPose {
  return {
    pos: lerpV(a.pos, b.pos, u),
    roll: lerpN(a.roll, b.roll, u),
    elbow: lerpV(a.elbow ?? DEFAULT_ELBOW, b.elbow ?? DEFAULT_ELBOW, u),
    pad: a.pad && b.pad ? lerpV(a.pad, b.pad, u) : u < 0.5 ? a.pad : b.pad,
    ouverte: lerpN(a.ouverte, b.ouverte, u),
    poignet: lerpN(a.poignet, b.poignet, u),
  }
}

/**
 * Le pied est interpolé autour de l'avant du pied (et non de la cheville) : quand il
 * tourne sur place, c'est le talon qui se déplace, comme dans un vrai pivot.
 */
function lerpFoot(a: FootPose, b: FootPose, u: number): FootPose {
  const yaw = lerpN(a.yaw, b.yaw, u)
  const pitch = lerpN(a.pitch, b.pitch, u)
  if (u <= 0) return { pos: a.pos, yaw, pitch }
  if (u >= 1) return { pos: b.pos, yaw, pitch }
  const balle = lerpV(pointBalle(a), pointBalle(b), u)
  return { pos: chevilleDepuisBalle(balle, yaw, pitch), yaw, pitch }
}

/** Interpolation entre deux poses (u entre 0 et 1, déjà « easé »). */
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
    head: { yaw: lerpN(a.head?.yaw, b.head?.yaw, u), pitch: lerpN(a.head?.pitch, b.head?.pitch, u) },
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

export function samplePose(keys: Key[], t: number): Pose {
  if (keys.length === 0) throw new Error('Piste sans clé')
  if (t <= keys[0].t) return keys[0].pose
  const last = keys[keys.length - 1]
  if (t >= last.t) return last.pose
  let i = 1
  while (keys[i].t < t) i++
  const k0 = keys[i - 1]
  const k1 = keys[i]
  const u = (t - k0.t) / (k1.t - k0.t)
  return mixPose(k0.pose, k1.pose, ease(k1.ease, u))
}

// ---------------------------------------------------------------------------
// Miroir (pratiquant gaucher / garde inversée)
// ---------------------------------------------------------------------------

const mx = (p: Vec3): Vec3 => [-p[0], p[1], p[2]]
const neg = (n: number | undefined) => (n === undefined ? undefined : -n)

function mirrorHand(h: HandPose): HandPose {
  return { ...h, pos: mx(h.pos), pad: h.pad ? mx(h.pad) : undefined }
}
function mirrorFoot(f: FootPose): FootPose {
  return { ...f, pos: mx(f.pos), yaw: neg(f.yaw) }
}

export function mirrorPose(p: Pose): Pose {
  return {
    hips: { pos: mx(p.hips.pos), yaw: neg(p.hips.yaw), pitch: p.hips.pitch, roll: neg(p.hips.roll) },
    chest: { yaw: neg(p.chest.yaw), pitch: p.chest.pitch, roll: neg(p.chest.roll) },
    head: p.head ? { yaw: neg(p.head.yaw), pitch: p.head.pitch } : undefined,
    handL: mirrorHand(p.handR),
    handR: mirrorHand(p.handL),
    footL: mirrorFoot(p.footR),
    footR: mirrorFoot(p.footL),
  }
}

const SWAP: Record<Membre, Membre> = { handL: 'handR', handR: 'handL', footL: 'footR', footR: 'footL' }

export function mirrorClip(c: Clip): Clip {
  return {
    ...c,
    acteurs: c.acteurs.map((a) => ({
      ...a,
      placement: { pos: mx(a.placement.pos), yaw: -a.placement.yaw },
      keys: a.keys.map((k) => ({ ...k, pose: mirrorPose(k.pose) })),
    })),
    traces: c.traces?.map((tr) => ({ ...tr, membre: SWAP[tr.membre] })),
  }
}

// ---------------------------------------------------------------------------
// Enchaînements : mise bout à bout de plusieurs clips
// ---------------------------------------------------------------------------

/**
 * Concatène des clips qui commencent et finissent dans la même position (la garde).
 * `couper` retire, à la fin de chaque partie sauf la dernière, ce temps de repos
 * pour que l'enchaînement soit fluide.
 */
export function sequence(id: string, titre: string, parts: Clip[], couper = 0): Clip {
  const acteurs = new Map<string, ActorTrack>()
  const etapes: Clip['etapes'] = []
  const traces = new Map<string, NonNullable<Clip['traces']>[number]>()
  let offset = 0
  parts.forEach((part, idx) => {
    const isLast = idx === parts.length - 1
    const dur = isLast ? part.duree : part.duree - couper
    for (const a of part.acteurs) {
      const kept = a.keys.filter((k) => k.t <= dur + 1e-9)
      // Maintient la dernière pose jusqu'à la fin de la partie (sinon la transition
      // vers la partie suivante s'étalerait sur toute la partie courante).
      if (kept[kept.length - 1].t < dur - 1e-9) kept.push({ t: dur, pose: samplePose(a.keys, dur) })
      const keys = kept.map((k) => ({ ...k, t: k.t + offset }))
      const existing = acteurs.get(a.id)
      if (!existing) acteurs.set(a.id, { ...a, keys })
      else existing.keys.push(...keys.filter((k) => k.t > existing.keys[existing.keys.length - 1].t + 1e-6))
    }
    for (const s of part.etapes) {
      if (s.t <= dur + 1e-9 && !(idx > 0 && s.t === 0)) etapes.push({ ...s, t: s.t + offset })
    }
    for (const tr of part.traces ?? []) traces.set(`${tr.acteur}:${tr.membre}`, tr)
    offset += dur
  })
  return { id, titre, duree: offset, acteurs: [...acteurs.values()], etapes, traces: [...traces.values()] }
}

// ---------------------------------------------------------------------------
// Positions dans la scène (pour les trajectoires)
// ---------------------------------------------------------------------------

export function toWorld(track: ActorTrack, local: Vector3): Vector3 {
  return local.clone().applyQuaternion(quatYXZ(track.placement.yaw)).add(v(track.placement.pos))
}

export function effectorAt(track: ActorTrack, membre: Membre, t: number): Vector3 {
  const j = solvePose(samplePose(track.keys, t))
  const local = { handL: j.wristL, handR: j.wristR, footL: j.ankleL, footR: j.ankleR }[membre]
  return toWorld(track, local)
}

/** Échantillonne la trajectoire d'un membre sur toute la durée du clip. */
export function tracePoints(clip: Clip, acteur: string, membre: Membre, n = 90): Vector3[] {
  const track = clip.acteurs.find((a) => a.id === acteur)
  if (!track) return []
  return Array.from({ length: n + 1 }, (_, i) => effectorAt(track, membre, (clip.duree * i) / n))
}

/** Étape courante pour le mode pas à pas. */
export function currentStep(clip: Clip, t: number) {
  let idx = 0
  clip.etapes.forEach((s, i) => {
    if (s.t <= t + 1e-6) idx = i
  })
  return idx
}
