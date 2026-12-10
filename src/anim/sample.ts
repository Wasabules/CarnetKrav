import { chevilleDepuisBalle, pointBalle, solvePose } from './skeleton'
import type { ActorTrack, Attache, Clip, Ease, FootPose, HandPose, Key, Membre, Pose, Vec3 } from './types'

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
    case 'doux':
      return (1 - Math.cos(Math.PI * u)) / 2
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

const memeAttache = (a?: Attache, b?: Attache) => a?.acteur === b?.acteur && a?.repere === b?.repere

/**
 * Deux cibles accrochées à des repères différents ne s'interpolent pas ici : la scène
 * (scene.ts) les convertit d'abord en positions, puis interpole.
 */
function lerpHand(a: HandPose, b: HandPose, u: number): HandPose {
  const m: HandPose = {
    pos: lerpV(a.pos, b.pos, u),
    roll: lerpN(a.roll, b.roll, u),
    elbow: lerpV(a.elbow ?? DEFAULT_ELBOW, b.elbow ?? DEFAULT_ELBOW, u),
    rotation: a.rotation !== undefined && b.rotation !== undefined ? lerp(a.rotation, b.rotation, u) : undefined,
    pad: a.pad && b.pad ? lerpV(a.pad, b.pad, u) : u < 0.5 ? a.pad : b.pad,
    main: u < 0.5 ? a.main : b.main,
    poignet: lerpN(a.poignet, b.poignet, u),
    inclinaison: lerpN(a.inclinaison, b.inclinaison, u),
  }
  if (a.epaule || b.epaule)
    m.epaule = {
      hausse: lerpN(a.epaule?.hausse, b.epaule?.hausse, u),
      avance: lerpN(a.epaule?.avance, b.epaule?.avance, u),
    }
  if (a.sur || b.sur) {
    if (memeAttache(a.sur, b.sur)) m.sur = a.sur
    else return u < 0.5 ? a : b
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

/** Les deux clés qui encadrent `t` et l'avancement (déjà « easé ») entre elles. */
export function segment(keys: Key[], t: number): { a: Pose; b: Pose; u: number } {
  if (keys.length === 0) throw new Error('Piste sans clé')
  if (t <= keys[0].t) return { a: keys[0].pose, b: keys[0].pose, u: 0 }
  const last = keys[keys.length - 1]
  if (t >= last.t) return { a: last.pose, b: last.pose, u: 0 }
  let i = 1
  while (keys[i].t < t) i++
  const k0 = keys[i - 1]
  const k1 = keys[i]
  return { a: k0.pose, b: k1.pose, u: ease(k1.ease, (t - k0.t) / (k1.t - k0.t)) }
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
 * Interpolation de deux poses où le coude va de sa place réelle à la clé a à sa place réelle à
 * la clé b. Mélanger les indications de l'auteur, elles, peut traverser l'axe du bras (le coude
 * bascule d'un coup) ou une place que l'épaule refuse. Une rotation du bras donnée aux deux clés
 * est interpolée telle quelle.
 */
export function mixPoseAnatomique(a: Pose, b: Pose, u: number): Pose {
  const m = mixPose(a, b, u)
  const ca = coudesResolus(a)
  const cb = coudesResolus(b)
  m.handL = { ...m.handL, elbow: tourner(ca.L, cb.L, u) }
  m.handR = { ...m.handR, elbow: tourner(ca.R, cb.R, u) }
  return m
}

/**
 * Direction du coude entre deux clés. Mélange simple tant que les deux directions sont proches ;
 * quand elles sont presque opposées (d'« en haut » à « en bas »), le mélange passerait par zéro
 * et le coude sauterait : on tourne alors sur l'arc, par l'extérieur du bras.
 */
function tourner(a: Vec3, b: Vec3, u: number): Vec3 {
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

export function samplePose(keys: Key[], t: number): Pose {
  const { a, b, u } = segment(keys, t)
  return u === 0 ? a : mixPoseAnatomique(a, b, u)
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
    sur: h.sur ? { ...h.sur, repere: autreCote(h.sur.repere) } : undefined,
  }
}
function mirrorFoot(f: FootPose): FootPose {
  return { ...f, pos: mx(f.pos), yaw: neg(f.yaw) }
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

const SWAP: Record<Membre, Membre> = { handL: 'handR', handR: 'handL', footL: 'footR', footR: 'footL' }
const COTE = { L: 'R', R: 'L' } as const

/**
 * Version gaucher : image miroir exacte. Les règles (points clés) restent celles du clip
 * d'origine : elles donnent le même résultat par symétrie.
 */
export function mirrorClip(c: Clip): Clip {
  return {
    ...c,
    acteurs: c.acteurs.map((a) => ({
      ...a,
      placement: { pos: mx(a.placement.pos), yaw: -a.placement.yaw },
      keys: a.keys.map((k) => ({ ...k, pose: mirrorPose(k.pose) })),
    })),
    traces: c.traces?.map((tr) => (tr.membre === 'objet' ? tr : { ...tr, membre: SWAP[tr.membre] })),
    objets: c.objets?.map((o) => ({ ...o, porteurs: o.porteurs.map((p) => ({ ...p, main: COTE[p.main] })) })),
    contacts: c.contacts?.map((ct) => ({
      ...ct,
      de: { ...ct.de, surface: autreCote(ct.de.surface) },
      sur: { ...ct.sur, repere: autreCote(ct.sur.repere) },
      recul: ct.recul ? { ...ct.recul, membre: SWAP[ct.recul.membre] as 'handL' | 'handR' } : undefined,
    })),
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
  const contacts: NonNullable<Clip['contacts']> = []
  const regles: NonNullable<Clip['regles']> = []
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
    for (const tr of part.traces ?? []) traces.set(`${tr.acteur}:${tr.membre}:${tr.objet ?? ''}`, tr)
    const renommes = new Map<string, NonNullable<Clip['contacts']>[number]>()
    for (const ct of part.contacts ?? [])
      if (ct.t <= dur + 1e-9) {
        const n = { ...ct, id: `${idx}-${ct.id}`, t: ct.t + offset, jusqua: ct.jusqua === undefined ? undefined : ct.jusqua + offset }
        renommes.set(ct.id, n)
        contacts.push(n)
      }
    // les règles ne dépendent que de l'instant courant : il suffit de décaler leur fenêtre,
    // sauf celles liées à un contact, reconstruites pour le contact renommé
    for (const r of part.regles ?? []) {
      if (r.de > dur + 1e-9) continue
      const lie = r.contact && renommes.get(r.contact.contact.id)
      if (lie) regles.push({ ...r.contact!.refaire(lie), id: `${idx}-${r.id}` })
      else if (!r.contact) regles.push({ ...r, id: `${idx}-${r.id}`, de: r.de + offset, a: Math.min(r.a, dur) + offset })
    }
    offset += dur
  })
  return {
    id,
    titre,
    duree: offset,
    acteurs: [...acteurs.values()],
    etapes,
    traces: [...traces.values()],
    contacts,
    regles,
  }
}

/** Étape courante pour le mode pas à pas. */
export function currentStep(clip: Clip, t: number) {
  let idx = 0
  clip.etapes.forEach((s, i) => {
    if (s.t <= t + 1e-6) idx = i
  })
  return idx
}
