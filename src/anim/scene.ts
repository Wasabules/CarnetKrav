import { Quaternion, Vector3 } from 'three'
import { ecartContact } from './contacts'
import { mouvement, poseJouee } from './mouvement'
import { etatObjet } from './objets'
import { samplePose } from './sample'
import { quatYXZ, solvePose, v, type Joints } from './skeleton'
import type { ActorTrack, Clip, Contact, Pose, Trace } from './types'

/*
 * Scène : tous les acteurs d'un clip à un instant donné, dans un repère commun.
 */

export interface ActeurEnScene {
  track: ActorTrack
  /** Pose jouée (repère de l'acteur). */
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
 * Scène à l'instant `t`. Avec `voulu`, on obtient les poses clés telles qu'elles sont écrites (pour
 * régler une pose dans l'atelier), sans le calcul du mouvement.
 */
export function scene(clip: Clip, t: number, options: { voulu?: boolean } = {}): Scene {
  const sc: Scene = new Map()
  for (const track of clip.acteurs) {
    const pose = options.voulu ? samplePose(track.keys, t) : poseJouee(clip, track.id, t)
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

/** Écart entre les deux surfaces d'un contact dans une scène (m, positif : elles ne se touchent pas). */
export function mesurerContact(c: Contact, sc: Scene) {
  const de = sc.get(c.de.acteur)
  const sur = sc.get(c.sur.acteur)
  return de && sur ? ecartContact(c, de.monde, sur.monde) : undefined
}

export function analyseContacts(clip: Clip): Map<string, InfoContact> {
  const deja = cacheContacts.get(clip)
  if (deja) return deja
  const out = new Map<string, InfoContact>()
  cacheContacts.set(clip, out)
  mouvement(clip)
  for (const c of clip.contacts ?? []) {
    const t0 = Math.max(0, c.t - 0.03)
    const ici = mesurerContact(c, scene(clip, c.t))
    const avant = mesurerContact(c, scene(clip, t0))
    if (!ici || !avant) continue
    const mouv = ici.point.clone().sub(avant.point)
    out.set(c.id, {
      contact: c,
      point: ici.point,
      cible: ici.cible,
      ecart: Math.abs(ici.jour),
      direction: mouv.lengthSq() > 1e-8 ? mouv.clone().normalize() : ici.normale.clone(),
      vitesse: mouv.length() / Math.max(1e-6, c.t - t0),
      normale: ici.normale,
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
export function tracePoints(clip: Clip, tr: Trace, n = Math.ceil(clip.duree * 60)): Vector3[] {
  const pts: Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const t = (clip.duree * i) / n
    const p = pointTrace(clip, scene(clip, t), t, tr)
    if (p) pts.push(p)
  }
  return pts
}
