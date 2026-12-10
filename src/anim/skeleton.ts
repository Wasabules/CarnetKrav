import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { resoudreBras } from './epaule'
import type { FormeMain, HandPose, Pose, Vec3 } from './types'

/** Proportions du mannequin (mètres), pour un adulte d'environ 1,75 m. */
export const DIM = {
  hipHalf: 0.09,
  hipDrop: 0.04,
  waist: 0.12,
  /** Colonne au-dessus de la taille, en deux parties égales (lombaires, thorax). */
  spine: 0.4,
  shoulderHalf: 0.19,
  shoulderDrop: 0.02,
  neck: 0.05,
  head: 0.13,
  upperArm: 0.3,
  foreArm: 0.27,
  thigh: 0.45,
  shin: 0.45,
} as const

const D2R = Math.PI / 180

export function v(a: Vec3): Vector3 {
  return new Vector3(a[0], a[1], a[2])
}

/** Rotation yaw → pitch → roll (matrice Ry·Rx·Rz). */
export function quatYXZ(yaw = 0, pitch = 0, roll = 0): Quaternion {
  return new Quaternion().setFromEuler(new Euler(pitch * D2R, yaw * D2R, roll * D2R, 'YXZ'))
}

/**
 * Cinématique inverse à deux segments, résolue analytiquement.
 * Le segment intermédiaire (coude, genou) se place du côté du point `pole`.
 * Si la cible est hors de portée, le membre se tend vers elle.
 * `perp` : direction (unitaire, perpendiculaire à l'axe racine-cible) vers laquelle plie le membre ;
 * elle reste définie quand le membre est tendu.
 */
export function twoBone(root: Vector3, target: Vector3, a: number, b: number, pole: Vector3) {
  const toT = target.clone().sub(root)
  const len = toT.length()
  const dir = len > 1e-6 ? toT.divideScalar(len) : new Vector3(0, -1, 0)
  const d = Math.min(Math.max(len, Math.abs(a - b) + 1e-4), a + b - 1e-4)
  const end = root.clone().addScaledVector(dir, d)
  const x = (a * a - b * b + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, a * a - x * x))
  const toP = pole.clone().sub(root)
  const perp = toP.sub(dir.clone().multiplyScalar(toP.dot(dir)))
  if (perp.lengthSq() < 1e-10) {
    // Pôle aligné avec le membre : on choisit une direction perpendiculaire quelconque.
    perp.set(0, 0, 1).sub(dir.clone().multiplyScalar(dir.z))
    if (perp.lengthSq() < 1e-10) perp.set(1, 0, 0)
  }
  perp.normalize()
  const mid = root.clone().addScaledVector(dir, x).addScaledVector(perp, h)
  return { mid, end, perp }
}

export interface Pad {
  pos: Vector3
  normal: Vector3
}

export interface Joints {
  hips: Vector3
  qHips: Quaternion
  waist: Vector3
  /** Milieu de la colonne (lombaires) : orientation à mi-chemin entre bassin et buste. */
  spineMid: Vector3
  qSpineMid: Quaternion
  chest: Vector3
  qChest: Quaternion
  neck: Vector3
  head: Vector3
  qHead: Quaternion
  shoulderL: Vector3
  elbowL: Vector3
  wristL: Vector3
  /** Repère anatomique de l'avant-bras : Z le long de l'avant-bras, Y côté pouce (radius). */
  qForeArmL: Quaternion
  /** Repère de la main (avant-bras + flexion et inclinaison du poignet). */
  qFistL: Quaternion
  mainL: FormeMain
  /** Rotation du bras dans l'épaule (degrés, + = externe) et dépassement du cône de l'épaule (degrés). */
  rotationBrasL: number
  horsConeL: number
  /** Place réelle du coude : direction [extérieur, haut, avant] dans le repère du buste (même repère que `elbow`). */
  directionCoudeL: Vec3
  shoulderR: Vector3
  elbowR: Vector3
  wristR: Vector3
  qForeArmR: Quaternion
  qFistR: Quaternion
  mainR: FormeMain
  rotationBrasR: number
  horsConeR: number
  directionCoudeR: Vec3
  hipL: Vector3
  kneeL: Vector3
  ankleL: Vector3
  qFootL: Quaternion
  hipR: Vector3
  kneeR: Vector3
  ankleR: Vector3
  qFootR: Quaternion
  padL?: Pad
  padR?: Pad
}

const UP = new Vector3(0, 1, 0)
const X = new Vector3(1, 0, 0)

/**
 * Repère anatomique de l'avant-bras. En position neutre (roll = 0), le pouce est du côté
 * opposé au coude, dans le plan du bras : coude plié devant soi, c'est le pouce en haut
 * (« tenir une pinte »). La pronation (roll > 0) tourne le pouce vers l'intérieur du corps.
 * Le repère ne dépend que du bras : le même roll veut dire la même torsion partout.
 */
function foreArmQuat(elbow: Vector3, wrist: Vector3, perp: Vector3, qChest: Quaternion, roll: number, side: 1 | -1) {
  const z = wrist.clone().sub(elbow).normalize()
  const y = perp.clone().negate()
  y.sub(z.clone().multiplyScalar(y.dot(z)))
  if (y.lengthSq() < 1e-8) y.copy(UP).applyQuaternion(qChest).sub(z.clone().multiplyScalar(z.dot(UP)))
  y.normalize()
  y.applyAxisAngle(z, roll * D2R * side)
  const x = new Vector3().crossVectors(y, z)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
}

/** Main = avant-bras + extension du poignet (autour de l'axe du pouce) + inclinaison (autour de la normale à la paume). */
function handQuat(qForeArm: Quaternion, poignet: number, inclinaison: number, side: 1 | -1) {
  const q = qForeArm.clone()
  if (poignet) q.multiply(new Quaternion().setFromAxisAngle(UP, poignet * D2R * side))
  if (inclinaison) q.multiply(new Quaternion().setFromAxisAngle(X, -inclinaison * D2R))
  return q
}

function solveArm(side: 1 | -1, shoulder: Vector3, hand: HandPose, qChest: Quaternion) {
  const hint = hand.elbow ?? [0.25, -1, 0.2]
  const indice = new Vector3(hint[0] * side, hint[1], hint[2]).normalize().applyQuaternion(qChest)
  const qi = qChest.clone().invert()
  const versBuste = (w: Vector3) => {
    const l = w.clone().applyQuaternion(qi)
    l.x *= side
    return l
  }
  const r = resoudreBras(shoulder, v(hand.pos), DIM.upperArm, DIM.foreArm, indice, versBuste, hand.rotation)
  const mid = r.coude
  const end = r.poignet
  const qForeArm = foreArmQuat(mid, end, r.perp, qChest, hand.roll ?? 0, side)
  const qFist = handQuat(qForeArm, hand.poignet ?? 0, hand.inclinaison ?? 0, side)
  const pad = hand.pad ? { pos: end.clone(), normal: v(hand.pad).normalize() } : undefined
  const dc = versBuste(r.perp)
  const directionCoude: Vec3 = [dc.x, dc.y, dc.z]
  return { elbow: mid, wrist: end, qForeArm, qFist, pad, main: hand.main ?? 'poing', rotation: r.rotation, horsCone: r.horsCone, directionCoude }
}

/**
 * Avant du pied (« balle » du pied, point de pivot), dans le repère du pied : sous et devant la cheville.
 * Les pivots de boxe tournent autour de ce point : le talon part vers l'extérieur, la plante reste au sol.
 */
export const BALLE_PIED: Vec3 = [0, -0.08, 0.13]
/** Dessous du talon, dans le repère du pied. */
export const TALON_PIED: Vec3 = [0, -0.08, -0.05]

/** Position au sol de l'avant du pied. */
export function pointBalle(foot: { pos: Vec3; yaw?: number; pitch?: number }): Vec3 {
  const b = v(BALLE_PIED).applyQuaternion(quatYXZ(foot.yaw ?? 0, foot.pitch ?? 0, 0))
  return [foot.pos[0] + b.x, foot.pos[1] + b.y, foot.pos[2] + b.z]
}

/** Position de cheville qui place l'avant du pied sur `balle`, pour une orientation donnée. */
export function chevilleDepuisBalle(balle: Vec3, yaw: number, pitch: number): Vec3 {
  const b = v(BALLE_PIED).applyQuaternion(quatYXZ(yaw, pitch, 0))
  return [balle[0] - b.x, balle[1] - b.y, balle[2] - b.z]
}

function solveLeg(side: 1 | -1, hip: Vector3, foot: Pose['footL'], qHips: Quaternion) {
  const qFoot = quatYXZ(foot.yaw ?? 0, foot.pitch ?? 0, 0)
  const ankleTarget = v(foot.pos)
  const toes = new Vector3(0, 0, 1).applyQuaternion(quatYXZ(foot.yaw ?? 0))
  const out = new Vector3(side, 0, 0).applyQuaternion(qHips)
  const pole = hip
    .clone()
    .add(ankleTarget)
    .multiplyScalar(0.5)
    .addScaledVector(toes, 0.8)
    .addScaledVector(out, 0.1)
  const { mid, end } = twoBone(hip, ankleTarget, DIM.thigh, DIM.shin, pole)
  return { knee: mid, ankle: end, qFoot }
}

/** Calcule la position de toutes les articulations pour une pose (repère acteur). */
export function solvePose(p: Pose): Joints {
  const hips = v(p.hips.pos)
  const qHips = quatYXZ(p.hips.yaw, p.hips.pitch, p.hips.roll)
  const waist = hips.clone().add(new Vector3(0, DIM.waist, 0).applyQuaternion(qHips))
  const qChest = quatYXZ(p.chest.yaw, p.chest.pitch, p.chest.roll)
  // la flexion et la torsion du buste se répartissent sur les deux parties de la colonne
  const qSpineMid = qHips.clone().slerp(qChest, 0.5)
  const spineMid = waist.clone().add(new Vector3(0, DIM.spine / 2, 0).applyQuaternion(qSpineMid))
  const chest = spineMid.clone().add(new Vector3(0, DIM.spine / 2, 0).applyQuaternion(qChest))
  const neck = chest.clone().add(new Vector3(0, DIM.neck, 0).applyQuaternion(qChest))
  const qHead = qChest.clone().multiply(quatYXZ(p.head?.yaw, p.head?.pitch, p.head?.roll))
  const head = neck.clone().add(new Vector3(0, DIM.head, 0.01).applyQuaternion(qHead))

  const shoulder = (side: 1 | -1, hand: HandPose) =>
    chest
      .clone()
      .add(
        new Vector3(
          DIM.shoulderHalf * side,
          -DIM.shoulderDrop + (hand.epaule?.hausse ?? 0),
          hand.epaule?.avance ?? 0,
        ).applyQuaternion(qChest),
      )
  const shoulderL = shoulder(1, p.handL)
  const shoulderR = shoulder(-1, p.handR)
  const armL = solveArm(1, shoulderL, p.handL, qChest)
  const armR = solveArm(-1, shoulderR, p.handR, qChest)

  const hipJoint = (side: 1 | -1) =>
    hips.clone().add(new Vector3(DIM.hipHalf * side, -DIM.hipDrop, 0).applyQuaternion(qHips))
  const hipL = hipJoint(1)
  const hipR = hipJoint(-1)
  const legL = solveLeg(1, hipL, p.footL, qHips)
  const legR = solveLeg(-1, hipR, p.footR, qHips)

  return {
    hips,
    qHips,
    waist,
    spineMid,
    qSpineMid,
    chest,
    qChest,
    neck,
    head,
    qHead,
    shoulderL,
    elbowL: armL.elbow,
    wristL: armL.wrist,
    qForeArmL: armL.qForeArm,
    qFistL: armL.qFist,
    mainL: armL.main,
    rotationBrasL: armL.rotation,
    horsConeL: armL.horsCone,
    directionCoudeL: armL.directionCoude,
    shoulderR,
    elbowR: armR.elbow,
    wristR: armR.wrist,
    qForeArmR: armR.qForeArm,
    qFistR: armR.qFist,
    mainR: armR.main,
    rotationBrasR: armR.rotation,
    horsConeR: armR.horsCone,
    directionCoudeR: armR.directionCoude,
    hipL,
    kneeL: legL.knee,
    ankleL: legL.ankle,
    qFootL: legL.qFoot,
    hipR,
    kneeR: legR.knee,
    ankleR: legR.ankle,
    qFootR: legR.qFoot,
    padL: armL.pad,
    padR: armR.pad,
  }
}
