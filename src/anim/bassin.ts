import { Vector3 } from 'three'
import { enveloppe, HAUTEUR_APPUI, masses, pointsDuPied, type MembreEntier } from './corps'
import { anticiper, borner, couvrir, doux, lisser, PAS, projeter } from './courbes'
import { COTES, type Cote, type EtatPied } from './pieds'
import { BALLE_PIED, chevilleDepuisBalle, DIM, extensionOrteils, pointBalle, quatYXZ, solveLeg, solvePose, v, type Joints } from './skeleton'
import type { FootPose, Pose, Vec3 } from './types'

/*
 * Le bassin est porté par les jambes : il ne va que là où les appuis peuvent l'emmener.
 *
 * La technique dit où le bassin devrait être. Pour s'y rendre, le corps doit pousser dans le sol ;
 * le point du sol où cette poussée s'applique (« zero moment point ») se calcule à partir des masses
 * et de leurs accélérations. S'il sort de la surface d'appui, le mouvement est impossible : le corps
 * basculerait. On cherche alors la trajectoire du bassin la plus proche de la technique qui garde
 * toujours la poussée dans les pieds : le corps bascule avant un pas, se rattrape sur le pied posé,
 * et passe au-dessus du pied d'appui avant de lever l'autre.
 */

const G = 9.81
/** Jambe la plus tendue en mouvement (genou à ~13° de flexion) : on ne marche pas jambes verrouillées. */
const JAMBE_MAX = 0.8945
/** Au-delà de cette flexion de la cheville (degrés), le talon décolle. */
const CHEVILLE_TALON = 30
const TALON_MAX = 50
/** Marge gardée entre la poussée et le bord des pieds (m). */
const MARGE = 0.02

type Masses = ReturnType<typeof masses>

/** Membres arrêtés par une cible, et dans quelle mesure (0 à 1). */
export type Arrets = Partial<Record<MembreEntier, number>>

export interface Poussee {
  /** Point du sol où s'applique la poussée des pieds. */
  x: number
  z: number
  /** Force verticale, en fraction du poids (0 : le corps est en l'air). */
  charge: number
  /** Frottement demandé au sol (force horizontale / force verticale). */
  frottement: number
}

/**
 * Poussée du sol à un instant, à partir des masses juste avant, pendant et juste après (`dt`
 * d'écart). `arretes` : membres dont l'arrêt est encaissé par la cible (impact), pas par les pieds.
 */
export function poussee(avant: Masses, ici: Masses, apres: Masses, dt: number, arretes?: Arrets, chargeMin = 0.05): Poussee {
  let sx = 0
  let sz = 0
  let sf = 0
  let hx = 0
  let hz = 0
  const k = 1 / (dt * dt)
  for (let i = 0; i < ici.length; i++) {
    const { m, p, membre } = ici[i]
    const libre = 1 - ((membre && arretes?.[membre]) ?? 0)
    const ax = libre * (avant[i].p.x - 2 * p.x + apres[i].p.x) * k
    const ay = libre * (avant[i].p.y - 2 * p.y + apres[i].p.y) * k
    const az = libre * (avant[i].p.z - 2 * p.z + apres[i].p.z) * k
    const f = m * (ay + G)
    sx += f * p.x - m * ax * p.y
    sz += f * p.z - m * az * p.y
    sf += f
    hx += m * ax
    hz += m * az
  }
  // presque en l'air, le point de poussée ne veut plus rien dire : `chargeMin` le garde fini
  const f = Math.max(sf, chargeMin * G)
  return { x: sx / f, z: sz / f, charge: sf / G, frottement: Math.hypot(hx, hz) / f }
}

/** Points du pied qui portent au sol, pour un pied planté. */
function pointsAppui(pied: FootPose): [number, number][] {
  const qPied = quatYXZ(pied.yaw, pied.pitch, 0)
  const balle = v(pointBalle(pied))
  const qOrteils = quatYXZ(pied.yaw, (pied.pitch ?? 0) - extensionOrteils(pied.pitch ?? 0, balle.y), 0)
  return pointsDuPied({ cheville: v(pied.pos), qPied, balle, qOrteils })
    .filter((p) => p.y < HAUTEUR_APPUI)
    .map((p) => [p.x, p.z])
}

/** Surface d'appui rentrée de `MARGE` (moins quand elle est petite : appui sur l'avant d'un seul pied). */
function surfaceRentree(points: [number, number][]): [number, number][] {
  const poly = enveloppe(points)
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length
  const cz = poly.reduce((s, p) => s + p[1], 0) / poly.length
  return poly.map(([x, z]) => {
    const d = Math.hypot(x - cx, z - cz)
    const k = d > 1e-6 ? Math.min(MARGE, 0.4 * d) / d : 0
    return [x + (cx - x) * k, z + (cz - z) * k]
  })
}

const hancheDe = (p: Pose, c: Cote) =>
  v(p.hips.pos).add(new Vector3(DIM.hipHalf * (c === 'L' ? 1 : -1), -DIM.hipDrop, 0).applyQuaternion(quatYXZ(p.hips.yaw, p.hips.pitch, p.hips.roll)))

/** Flexion de la cheville (degrés) : angle entre le pied et le tibia, au-delà de l'angle droit. */
function flexionCheville(p: Pose, c: Cote, pied: FootPose): number {
  const { knee, ankle } = solveLeg(c === 'L' ? 1 : -1, v(p.hips.pos), quatYXZ(p.hips.yaw, p.hips.pitch, p.hips.roll), pied)
  return new Vector3(0, 0, 1).applyQuaternion(quatYXZ(pied.yaw, pied.pitch)).angleTo(ankle.sub(knee)) * (180 / Math.PI) - 90
}

/**
 * Talon : il se lève quand la jambe est trop loin derrière ou quand la cheville arrive au bout de sa
 * flexion. Renvoie l'inclinaison du pied qu'il faut, l'avant du pied restant à sa place.
 */
function talonNecessaire(p: Pose, c: Cote, pied: FootPose): number {
  const base = pied.pitch ?? 0
  const balle = pointBalle(pied)
  const yaw = pied.yaw ?? 0
  const hanche = hancheDe(p, c)
  // lever le talon n'allonge la jambe que si le pied est derrière la hanche ; devant, il reste à plat
  const dir = new Vector3(0, 0, 1).applyQuaternion(quatYXZ(pied.yaw))
  const derriere = (hanche.x - pied.pos[0]) * dir.x + (hanche.z - pied.pos[2]) * dir.z > 0.02
  for (let a = base; a <= TALON_MAX; a += 2) {
    const pos = chevilleDepuisBalle(balle, yaw, a)
    if (derriere && hanche.distanceTo(v(pos)) > JAMBE_MAX) continue
    if (flexionCheville(p, c, { pos, yaw, pitch: a }) <= CHEVILLE_TALON) return a
  }
  return Math.max(base, TALON_MAX)
}

/** Lève le talon d'un pied en l'air, l'avant du pied restant où il est. */
const pencher = (f: FootPose, a: number): FootPose => {
  const pitch = (f.pitch ?? 0) + a
  return { ...f, pos: chevilleDepuisBalle(pointBalle(f), f.yaw ?? 0, pitch), pitch }
}

/** Écrit les pieds dans les poses, talon levé de ce qu'il faut. */
function poserPieds(poses: Pose[], pieds: Record<Cote, EtatPied[]>) {
  for (const c of COTES) {
    const besoin = poses.map((p, i) => {
      const e = pieds[c][i]
      return e.libre ? 0 : Math.max(0, talonNecessaire(p, c, e.pied) - (e.pied.pitch ?? 0))
    })
    // pied libre (coup de genou, de pied) : la cheville reste où elle est, la pointe tombe s'il le faut
    const pointe = couvrir(
      poses.map((p, i) => (pieds[c][i].libre ? (1 - (pieds[c][i].pied.suit ?? 0)) * Math.max(0, flexionCheville(p, c, pieds[c][i].pied) - CHEVILLE_TALON) : 0)),
      2.5,
    )
    const leve = couvrir(besoin, 2.5)
    poses.forEach((p, i) => {
      const e = pieds[c][i]
      const pied = e.pied
      const pitch = (pied.pitch ?? 0) + (e.libre ? 0 : leve[i])
      const f: FootPose = e.libre ? pencher(pied, pointe[i]) : { pos: chevilleDepuisBalle(pointBalle(pied), pied.yaw ?? 0, pitch), yaw: pied.yaw, pitch }
      if (c === 'L') p.footL = f
      else p.footR = f
    })
    // au décollage et à la pose, le pied libre part de là où est vraiment le pied planté (talon levé)
    const pied = (i: number) => (c === 'L' ? poses[i].footL : poses[i].footR)
    poses.forEach((_, i) => {
      for (const sens of [1, -1]) {
        if (!pieds[c][i].libre || !pieds[c][i - sens] || pieds[c][i - sens].libre) continue
        const plante = pied(i - sens)
        const debut = pied(i)
        const [b0, b1] = [pointBalle(plante), pointBalle(debut)]
        const d = [0, 1, 2].map((k) => b0[k] - b1[k])
        const dp = (plante.pitch ?? 0) - (debut.pitch ?? 0)
        for (let n = 0; n < RACCORD && pieds[c][i + sens * n]?.libre; n++) {
          const f = pied(i + sens * n)
          const w = 1 - doux(n / RACCORD)
          const b = pointBalle(f)
          const pitch = (f.pitch ?? 0) + w * dp
          const balle: Vec3 = [b[0] + w * d[0], Math.max(0, b[1] + w * d[1]), b[2] + w * d[2]]
          const g = { ...f, pos: chevilleDepuisBalle(balle, f.yaw ?? 0, pitch), pitch }
          if (c === 'L') poses[i + sens * n].footL = g
          else poses[i + sens * n].footR = g
        }
      }
    })
  }
}

/** Images pour passer du pied planté au pied libre. */
const RACCORD = 14

/** Ce que demande la technique pour le bassin, et à quel point il compte d'y être à chaque image. */
export interface BassinVoulu {
  x: Float64Array
  y: Float64Array
  z: Float64Array
  poids: Float64Array
}

export function bassinVoulu(poses: Pose[], poids: (i: number) => number): BassinVoulu {
  const lire = (k: number) => Float64Array.from(poses, (p) => p.hips.pos[k])
  return { x: lire(0), y: lire(1), z: lire(2), poids: Float64Array.from(poses, (_, i) => poids(i)) }
}

/** Hauteur du bassin : celle de la technique, ou moins quand une jambe, même talon levé, ne suffit pas. */
function poserHauteur(poses: Pose[], voulu: BassinVoulu) {
  const besoin = poses.map((p, i) => {
    let b = 0
    for (const c of COTES) {
      const h = hancheDe(p, c)
      const a = v((c === 'L' ? p.footL : p.footR).pos)
      const r2 = (h.x - a.x) ** 2 + (h.z - a.z) ** 2
      const max = a.y + Math.sqrt(Math.max(0, JAMBE_MAX * JAMBE_MAX - r2)) - h.y + p.hips.pos[1]
      b = Math.max(b, voulu.y[i] - max)
    }
    return Math.min(b, 0.35)
  })
  // descendre et remonter prend du temps : pas plus d'un tiers de l'accélération de la pesanteur
  const d = couvrir(besoin, borner(43 * Math.sqrt(Math.max(...besoin)), 6, 20))
  poses.forEach((p, i) => decaler(p, 0, voulu.y[i] - d[i] - p.hips.pos[1], 0))
}

/** Déplace le bassin ; le haut du corps et les mains suivent, les pieds restent plantés. */
export function decaler(p: Pose, dx: number, dy: number, dz: number) {
  const plus = (a: Vec3): Vec3 => [a[0] + dx, a[1] + dy, a[2] + dz]
  p.hips = { ...p.hips, pos: plus(p.hips.pos) }
  p.handL = { ...p.handL, pos: plus(p.handL.pos) }
  p.handR = { ...p.handR, pos: plus(p.handR.pos) }
}

/**
 * Écart entre deux images utilisé pour mesurer les accélérations (en images). 30 ms : on suit les
 * efforts jusqu'à environ 10 Hz, comme en analyse du mouvement ; au-delà, un tremblement d'un
 * dixième de millimètre passerait pour un déséquilibre.
 */
export const ECART_ACCELERATION = 3

/**
 * Porte le bassin par les appuis. `poses` (modifiées sur place) : le mouvement image par image ;
 * `voulu` : la trajectoire que demande la technique ; `arretes` : membres arrêtés par une cible.
 */
export function porterBassin(poses: Pose[], pieds: Record<Cote, EtatPied[]>, voulu: BassinVoulu, arretes: (i: number) => Arrets, tours = 8): void {
  const n = poses.length
  // déplacer le bassin déplace le tronc et les bras, et les jambes en partie : part du poids qui
  // suit, et hauteur moyenne de cette part (tables de Dempster, corps en garde)
  const PART = 0.81
  const e = ECART_ACCELERATION
  // le bassin bouge lentement : une image sur deux suffit pour chercher sa trajectoire
  const m = Math.ceil(n / 2)
  const a = 0.88 / (G * (2 * PAS) ** 2)
  const poids = Float64Array.from({ length: m }, (_, i) => voulu.poids[2 * i])
  for (let tour = 0; tour < tours; tour++) {
    poserPieds(poses, pieds)
    poserHauteur(poses, voulu)
    const corps = poses.map((p) => masses(solvePose(p)))
    const px = new Float64Array(m)
    const pz = new Float64Array(m)
    let pire = 0
    const poly = Array.from({ length: m }, (_, h) => {
      const i = 2 * h
      const p = poussee(corps[Math.max(0, i - e)], corps[i], corps[Math.min(n - 1, i + e)], e * PAS, arretes(i), 0.6)
      px[h] = p.x
      pz[h] = p.z
      // le poids quitte un pied un peu avant qu'il ne décolle, et n'arrive sur l'autre qu'une fois posé
      const surs = COTES.filter((c) => tenu(pieds[c], i, e))
      const points = (surs.length ? surs : COTES.filter((c) => pieds[c][i].auSol)).flatMap((c) => pointsAppui(talonLeve(poses, c, i, e)))
      if (points.length < 3) return null
      const s = Float64Array.from(surfaceRentree(points).flat())
      projeter(s, p.x, p.z, ici)
      pire = Math.max(pire, Math.hypot(ici.x - p.x, ici.z - p.z))
      return s
    })
    if (tour > 0 && pire < 0.004) break
    const cx = Float64Array.from(poids, (_, h) => poses[2 * h].hips.pos[0] - voulu.x[2 * h])
    const cz = Float64Array.from(poids, (_, h) => poses[2 * h].hips.pos[2] - voulu.z[2 * h])
    const [dx, dz] = anticiper([px, pz], poly, [cx, cz], poids, PART, a, 80)
    // le modèle est linéaire, le corps ne l'est pas : on avance par pas raisonnables
    let grand = 0
    for (let i = 0; i < m; i++) grand = Math.max(grand, Math.hypot(dx[i], dz[i]))
    const part = Math.min(1, PAS_MAX / Math.max(grand, 1e-9))
    const entre = (d: Float64Array, i: number) => (i % 2 ? entreDeux(d, (i - 1) / 2) : d[i / 2])
    poses.forEach((p, i) => decaler(p, part * entre(dx, i), 0, part * entre(dz, i)))
  }
  poserPieds(poses, pieds)
  poserHauteur(poses, voulu)
}

/** Le pied tel qu'il porte le moins, talon le plus haut, de `i - e` à `i + e` : le poids quitte le talon avant qu'il ne monte. */
const talonLeve = (poses: Pose[], c: Cote, i: number, e: number): FootPose => {
  let f = c === 'L' ? poses[i].footL : poses[i].footR
  for (const k of [i - e, i + e]) {
    const p = poses[k]
    if (!p) continue
    const g = c === 'L' ? p.footL : p.footR
    if ((g.pitch ?? 0) > (f.pitch ?? 0)) f = g
  }
  return f
}

/** Le pied est-il au sol de `i - e` à `i + e` ? */
const tenu = (pied: EtatPied[], i: number, e: number) => {
  for (let k = Math.max(0, i - e); k <= Math.min(pied.length - 1, i + e); k++) if (!pied[k].auSol) return false
  return true
}

const ici = { x: 0, z: 0 }
/** Valeur à mi-chemin entre `i` et `i + 1`, sur une courbe lisse (cubique). */
const entreDeux = (d: Float64Array, i: number) => {
  const n = d.length - 1
  return (9 * (d[i] + d[Math.min(n, i + 1)]) - d[Math.max(0, i - 1)] - d[Math.min(n, i + 2)]) / 16
}
/** Plus grand déplacement du bassin par tour de calcul (m). */
const PAS_MAX = 0.12

/** Point de pivot du pied (avant du pied) dans le repère de l'acteur. */
export const pivotDuPied = (j: Joints, c: Cote) => {
  const [a, q] = c === 'L' ? [j.ankleL, j.qFootL] : [j.ankleR, j.qFootR]
  return a.clone().add(v(BALLE_PIED).applyQuaternion(q))
}

/** Lisse le bassin, le buste et la tête : un corps de 75 kg ne change pas de vitesse d'un coup. */
export function lisserTronc(poses: Pose[]) {
  const canal = (lire: (p: Pose) => number, ecrire: (p: Pose, x: number) => void, sigma: number) => {
    const l = lisser(poses.map(lire), sigma)
    poses.forEach((p, i) => ecrire(p, l[i]))
  }
  for (const k of [0, 1, 2] as const) canal((p) => p.hips.pos[k], (p, x) => (p.hips.pos[k] = x), k === 1 ? 6 : 4)
  for (const k of ['yaw', 'pitch', 'roll'] as const) {
    canal((p) => p.hips[k] ?? 0, (p, x) => (p.hips[k] = x), 3)
    canal((p) => p.chest[k] ?? 0, (p, x) => (p.chest[k] = x), 2.5)
    canal((p) => p.head?.[k] ?? 0, (p, x) => (p.head = { ...p.head, [k]: x }), 3)
  }
}
