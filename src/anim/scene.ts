import { Quaternion, Vector3 } from 'three'
import { repere, surface, rayonRepere } from './corps'
import { etatObjet } from './objets'
import { mixPoseAnatomique, segment } from './sample'
import { quatYXZ, solvePose, v, type Joints } from './skeleton'
import type { ActorTrack, Clip, Contact, HandPose, Pose, Trace } from './types'

/*
 * Scène : tous les acteurs d'un clip à un instant donné, dans un repère commun.
 * C'est ici que les cibles accrochées à un autre acteur (`sur`) sont résolues, et que
 * la cible d'une frappe recule après l'impact.
 */

export interface ActeurEnScene {
  track: ActorTrack
  /** Pose résolue : toutes les cibles en coordonnées de l'acteur. */
  pose: Pose
  /** Articulations dans le repère de l'acteur (pour le dessin). */
  local: Joints
  /** Articulations dans le repère de la scène (contacts, collisions, trajectoires). */
  monde: Joints
}

export type Scene = Map<string, ActeurEnScene>

const qPlacement = (track: ActorTrack) => quatYXZ(track.placement.yaw)

export function versMonde(track: ActorTrack, p: Vector3): Vector3 {
  return p.clone().applyQuaternion(qPlacement(track)).add(v(track.placement.pos))
}

export function versLocal(track: ActorTrack, p: Vector3): Vector3 {
  return p.clone().sub(v(track.placement.pos)).applyQuaternion(qPlacement(track).invert())
}

export function directionVersLocal(track: ActorTrack, d: Vector3): Vector3 {
  return d.clone().applyQuaternion(qPlacement(track).invert())
}

/** Articulations converties dans le repère de la scène. */
export function jointsMonde(track: ActorTrack, j: Joints): Joints {
  const q = qPlacement(track)
  const o = v(track.placement.pos)
  const out: Record<string, unknown> = {}
  for (const [k, val] of Object.entries(j)) {
    if (val instanceof Vector3) out[k] = val.clone().applyQuaternion(q).add(o)
    else if (val instanceof Quaternion) out[k] = q.clone().multiply(val)
    else if (val && typeof val === 'object' && 'normal' in val) {
      const pad = val as { pos: Vector3; normal: Vector3 }
      out[k] = { pos: pad.pos.clone().applyQuaternion(q).add(o), normal: pad.normal.clone().applyQuaternion(q) }
    } else out[k] = val
  }
  return out as unknown as Joints
}

/**
 * Ordre de calcul à l'instant `t` : un acteur qui s'accroche à un autre est calculé après lui.
 * Seules comptent les deux clés qui encadrent `t` : qui suit qui peut changer au cours d'une
 * technique (le défenseur va chercher le poignet, puis c'est le bras saisi qui suit sa main).
 */
function ordre(clip: Clip, t: number): ActorTrack[] {
  const deps = new Map<string, Set<string>>()
  for (const a of clip.acteurs) {
    const d = new Set<string>()
    const { a: k0, b: k1 } = segment(a.keys, t)
    for (const p of [k0, k1]) for (const h of [p.handL, p.handR]) if (h.sur && h.sur.acteur !== a.id) d.add(h.sur.acteur)
    deps.set(a.id, d)
  }
  const fait = new Set<string>()
  const out: ActorTrack[] = []
  while (out.length < clip.acteurs.length) {
    const pret = clip.acteurs.find((a) => !fait.has(a.id) && [...deps.get(a.id)!].every((d) => fait.has(d)))
    if (!pret) throw new Error(`Accroches circulaires entre acteurs dans « ${clip.id} » à t = ${t}`)
    fait.add(pret.id)
    out.push(pret)
  }
  return out
}

function resoudreMain(h: HandPose, track: ActorTrack, sc: Scene): HandPose {
  if (!h.sur) return h
  const autre = sc.get(h.sur.acteur)
  if (!autre) throw new Error(`Acteur inconnu : ${h.sur.acteur}`)
  const cible = versLocal(track, repere(autre.monde, h.sur.repere))
  return { ...h, sur: undefined, pos: [cible.x + h.pos[0], cible.y + h.pos[1], cible.z + h.pos[2]] }
}

function resoudre(p: Pose, track: ActorTrack, sc: Scene): Pose {
  if (!p.handL.sur && !p.handR.sur) return p
  return { ...p, handL: resoudreMain(p.handL, track, sc), handR: resoudreMain(p.handR, track, sc) }
}

/** Profil du recul après un impact : monte en 60 ms puis s'amortit. */
export function profilRecul(dt: number): number {
  if (dt <= 0 || dt > 0.6) return 0
  const x = dt / 0.06
  return x * Math.exp(1 - x)
}

function avecRecul(p: Pose, track: ActorTrack, clip: Clip, t: number): Pose {
  const infos = clip.contacts?.length ? analyseContacts(clip) : undefined
  if (!infos) return p
  let out = p
  for (const c of clip.contacts!) {
    if (!c.recul || c.recul.acteur !== track.id) continue
    const k = profilRecul(t - c.t) * c.recul.amplitude
    if (!k) continue
    const info = infos.get(c.id)
    if (!info) continue
    const d = directionVersLocal(track, info.direction).multiplyScalar(k)
    const h = out[c.recul.membre]
    out = { ...out, [c.recul.membre]: { ...h, pos: [h.pos[0] + d.x, h.pos[1] + d.y, h.pos[2] + d.z] } }
  }
  return out
}

export function scene(clip: Clip, t: number, options: { recul?: boolean } = {}): Scene {
  const sc: Scene = new Map()
  for (const track of ordre(clip, t)) {
    const { a, b, u } = segment(track.keys, t)
    let pose = u === 0 ? resoudre(a, track, sc) : mixPoseAnatomique(resoudre(a, track, sc), resoudre(b, track, sc), u)
    if (options.recul !== false) pose = avecRecul(pose, track, clip, t)
    const local = solvePose(pose)
    sc.set(track.id, { track, pose, local, monde: jointsMonde(track, local) })
  }
  return sc
}

/** Accès rapide pour la boucle de rendu : la scène n'est recalculée que si l'instant change. */
export function lecteurScene(clip: Clip): (t: number) => Scene {
  let dernier: { t: number; sc: Scene } | undefined
  return (t) => {
    if (!dernier || dernier.t !== t) dernier = { t, sc: scene(clip, t) }
    return dernier.sc
  }
}

// ---------------------------------------------------------------------------
// Contacts prévus : où et dans quelle direction ils ont lieu
// ---------------------------------------------------------------------------

export interface InfoContact {
  contact: Contact
  /** Point de contact (surface qui touche), repère de la scène. */
  point: Vector3
  /** Point visé (repère ou patte). */
  cible: Vector3
  /** Écart entre la surface et la cible au moment prévu (m). */
  ecart: number
  /** Direction du mouvement de la surface juste avant le contact (unitaire). */
  direction: Vector3
  /** Vitesse de la surface juste avant le contact (m/s). */
  vitesse: number
  /** Normale de la surface qui touche. */
  normale: Vector3
}

const cacheContacts = new WeakMap<Clip, Map<string, InfoContact>>()

export function analyseContacts(clip: Clip): Map<string, InfoContact> {
  const deja = cacheContacts.get(clip)
  if (deja) return deja
  const out = new Map<string, InfoContact>()
  // posé avant le calcul : la scène sans recul n'a pas besoin de ces infos
  cacheContacts.set(clip, out)
  for (const c of clip.contacts ?? []) {
    const ici = scene(clip, c.t, { recul: false })
    const avant = scene(clip, Math.max(0, c.t - 0.03), { recul: false })
    const de = ici.get(c.de.acteur)
    const sur = ici.get(c.sur.acteur)
    if (!de || !sur) continue
    const s = surface(de.monde, c.de.surface)
    const s0 = surface(avant.get(c.de.acteur)!.monde, c.de.surface)
    const mouvement = s.point.clone().sub(s0.point)
    const vitesse = mouvement.length() / Math.max(1e-6, c.t - Math.max(0, c.t - 0.03))
    const cible = repere(sur.monde, c.sur.repere)
    out.set(c.id, {
      contact: c,
      point: s.point,
      cible,
      // jour entre les deux surfaces (un repère pris sur l'axe d'un membre est à son rayon de la peau)
      ecart: Math.max(0, s.point.distanceTo(cible) - rayonRepere(c.sur.repere)),
      direction: mouvement.lengthSq() > 1e-10 ? mouvement.normalize() : s.normale.clone(),
      vitesse,
      normale: s.normale,
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// Trajectoires
// ---------------------------------------------------------------------------

/** Point suivi par une trajectoire (poignet, cheville, bout d'un objet), repère de la scène. */
export function pointTrace(clip: Clip, sc: Scene, t: number, tr: Trace): Vector3 | undefined {
  if (tr.membre === 'objet') {
    const o = clip.objets?.find((x) => x.id === tr.objet)
    return o ? etatObjet(o, sc, t)?.pointe : undefined
  }
  const j = sc.get(tr.acteur)?.monde
  if (!j) return undefined
  switch (tr.membre) {
    case 'handL':
      return j.wristL
    case 'handR':
      return j.wristR
    case 'footL':
      return j.ankleL
    case 'footR':
      return j.ankleR
  }
  return undefined
}

/** Échantillonne une trajectoire sur toute la durée du clip. */
export function tracePoints(clip: Clip, tr: Trace, n = 90): Vector3[] {
  const pts: Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const t = (clip.duree * i) / n
    const p = pointTrace(clip, scene(clip, t), t, tr)
    if (p) pts.push(p)
  }
  return pts
}
