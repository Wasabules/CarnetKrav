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
  /** Pied (repère du pied, origine à la cheville) : dessous du talon, articulation des orteils, bout des orteils. */
  hautCheville: 0.08,
  talon: 0.06,
  balle: 0.13,
  pointe: 0.19,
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
  /** Fermeture de la main : 0 = doigts tendus, 1 = poing. */
  fermetureL: number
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
  fermetureR: number
  rotationBrasR: number
  horsConeR: number
  directionCoudeR: Vec3
  hipL: Vector3
  kneeL: Vector3
  ankleL: Vector3
  qFootL: Quaternion
  /** Articulation des orteils (avant du pied, au ras du sol) et orientation des orteils. */
  balleL: Vector3
  qOrteilsL: Quaternion
  hipR: Vector3
  kneeR: Vector3
  ankleR: Vector3
  qFootR: Quaternion
  balleR: Vector3
  qOrteilsR: Quaternion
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

const lisse = (x: number, a: number, b: number) => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return u * u * (3 - 2 * u)
}

/**
 * Clavicule et omoplate : l'épaule n'est pas un point fixe. Elle monte quand le bras se lève
 * au-dessus de l'horizontale et se rapproche du cou ; elle avance quand le bras se tend devant
 * (c'est ce qui allonge un direct) et recule quand il part en arrière.
 * `d` : direction épaule-main (unitaire, repère miroir du buste) ; `e` : allonge utilisée (1 = bras tendu).
 */
export function clavicule(d: Vector3, e: number): { hausse: number; avance: number; rentre: number } {
  const leve = lisse(d.y, 0.1, 0.95)
  const tendu = lisse(e, 0.72, 1)
  return {
    hausse: 0.06 * leve,
    avance: 0.05 * Math.max(0, d.z) * tendu * (1 - 0.5 * leve) - 0.03 * Math.max(0, -d.z),
    rentre: 0.025 * leve + 0.02 * Math.max(0, -d.x) * tendu,
  }
}

/** Fermeture de la main associée à chaque forme. */
export const FERMETURE: Record<FormeMain, number> = { ouverte: 0, saisie: 0.6, poing: 1 }

export interface BrasPose {
  shoulder: Vector3
  elbow: Vector3
  wrist: Vector3
  qForeArm: Quaternion
  qFist: Quaternion
  pad?: Pad
  main: FormeMain
  fermeture: number
  rotation: number
  horsCone: number
  directionCoude: Vec3
}

/** Un bras entier (épaule comprise) pour un buste donné. Tout est dans le repère de l'acteur. */
export function solveArm(side: 1 | -1, chest: Vector3, qChest: Quaternion, hand: HandPose): BrasPose {
  const qi = qChest.clone().invert()
  const versBuste = (w: Vector3) => {
    const l = w.clone().applyQuaternion(qi)
    l.x *= side
    return l
  }
  const cible = v(hand.pos)
  // épaule : place de repos, puis ce que le bras entraîne (clavicule), puis ce que demande l'auteur
  const local = new Vector3(DIM.shoulderHalf * side, -DIM.shoulderDrop, 0)
  const d = versBuste(cible.clone().sub(chest)).sub(new Vector3(DIM.shoulderHalf, -DIM.shoulderDrop, 0))
  const l = d.length()
  const c = clavicule(l > 1e-6 ? d.divideScalar(l) : new Vector3(0, -1, 0), l / (DIM.upperArm + DIM.foreArm))
  local.x -= c.rentre * side
  local.y += c.hausse + (hand.epaule?.hausse ?? 0)
  local.z += c.avance + (hand.epaule?.avance ?? 0)
  const shoulder = chest.clone().add(local.applyQuaternion(qChest))

  const hint = hand.elbow ?? [0.25, -1, 0.2]
  const indice = new Vector3(hint[0] * side, hint[1], hint[2]).normalize().applyQuaternion(qChest)
  const r = resoudreBras(shoulder, cible, DIM.upperArm, DIM.foreArm, indice, versBuste)
  const qForeArm = foreArmQuat(r.coude, r.poignet, r.perp, qChest, hand.roll ?? 0, side)
  const qFist = handQuat(qForeArm, hand.poignet ?? 0, hand.inclinaison ?? 0, side)
  const dc = versBuste(r.perp)
  const main = hand.main ?? 'poing'
  return {
    shoulder,
    elbow: r.coude,
    wrist: r.poignet,
    qForeArm,
    qFist,
    pad: hand.pad ? { pos: r.poignet.clone(), normal: v(hand.pad).normalize() } : undefined,
    main,
    fermeture: hand.fermeture ?? FERMETURE[main],
    rotation: r.rotation,
    horsCone: r.horsCone,
    directionCoude: [dc.x, dc.y, dc.z],
  }
}

/**
 * Avant du pied (« balle » du pied, point de pivot), dans le repère du pied : sous et devant la cheville.
 * Les pivots de boxe tournent autour de ce point : le talon part vers l'extérieur, la plante reste au sol.
 */
export const BALLE_PIED: Vec3 = [0, -DIM.hautCheville, DIM.balle]
/** Dessous du talon, dans le repère du pied. */
export const TALON_PIED: Vec3 = [0, -DIM.hautCheville, -DIM.talon]
/** Bout des orteils, pied à plat. */
export const POINTE_PIED: Vec3 = [0, -DIM.hautCheville, DIM.pointe]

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

/**
 * Extension des orteils (degrés) : talon levé, l'avant du pied au sol, les orteils restent à plat ;
 * pied en l'air, ils suivent le pied, à peine relevés.
 */
export function extensionOrteils(pitch: number, hauteurBalle: number): number {
  const enAppui = 1 - lisse(hauteurBalle, 0.004, 0.05)
  return Math.max(-5, Math.min(65, pitch * enAppui + 5 * (1 - enAppui)))
}

export interface JambePose {
  hip: Vector3
  knee: Vector3
  ankle: Vector3
  qFoot: Quaternion
  balle: Vector3
  qOrteils: Quaternion
}

/** Une jambe entière pour un bassin donné. Le genou plie au-dessus des orteils. */
export function solveLeg(side: 1 | -1, hips: Vector3, qHips: Quaternion, foot: Pose['footL']): JambePose {
  const hip = hips.clone().add(new Vector3(DIM.hipHalf * side, -DIM.hipDrop, 0).applyQuaternion(qHips))
  const yaw = foot.yaw ?? 0
  const pitch = foot.pitch ?? 0
  const qFoot = quatYXZ(yaw, pitch, 0)
  const ankleTarget = v(foot.pos)
  const toes = new Vector3(0, 0, 1).applyQuaternion(quatYXZ(yaw))
  const out = new Vector3(side, 0, 0).applyQuaternion(qHips)
  const pole = hip.clone().add(ankleTarget).multiplyScalar(0.5)
  if (foot.genou) pole.add(v(foot.genou))
  else pole.addScaledVector(toes, 0.8).addScaledVector(out, 0.1)
  const { mid, end, perp } = twoBone(hip, ankleTarget, DIM.thigh, DIM.shin, pole)
  const suit = foot.suit ?? 0
  if (suit > 0) {
    // coup de pied : le pied prolonge le tibia, dessus du pied du côté où regarde le genou
    const axe = end.clone().sub(mid).normalize()
    const devant = perp.clone().sub(axe.clone().multiplyScalar(perp.dot(axe))).normalize()
    const a = (foot.pointe ?? 0) * D2R
    const z = devant.clone().multiplyScalar(Math.cos(a)).addScaledVector(axe, Math.sin(a))
    const y = axe.clone().multiplyScalar(-Math.cos(a)).addScaledVector(devant, Math.sin(a))
    qFoot.slerp(new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z), y, z)), suit)
    const bout = end.clone().add(v(BALLE_PIED).applyQuaternion(qFoot))
    const orteils = quatYXZ(yaw, pitch - extensionOrteils(pitch, bout.y), 0).slerp(qFoot, suit)
    return { hip, knee: mid, ankle: end, qFoot, balle: bout, qOrteils: orteils }
  }
  const balle = end.clone().add(v(BALLE_PIED).applyQuaternion(qFoot))
  const qOrteils = quatYXZ(yaw, pitch - extensionOrteils(pitch, balle.y), 0)
  return { hip, knee: mid, ankle: end, qFoot, balle, qOrteils }
}

export interface TroncPose {
  hips: Vector3
  qHips: Quaternion
  waist: Vector3
  spineMid: Vector3
  qSpineMid: Quaternion
  chest: Vector3
  qChest: Quaternion
  neck: Vector3
  head: Vector3
  qHead: Quaternion
}

/** Bassin, colonne, buste, cou et tête. */
export function solveTrunk(p: Pick<Pose, 'hips' | 'chest' | 'head'>): TroncPose {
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
  return { hips, qHips, waist, spineMid, qSpineMid, chest, qChest, neck, head, qHead }
}

/** Assemble tronc, bras et jambes. */
export function assembler(t: TroncPose, armL: BrasPose, armR: BrasPose, legL: JambePose, legR: JambePose): Joints {
  return {
    ...t,
    shoulderL: armL.shoulder,
    elbowL: armL.elbow,
    wristL: armL.wrist,
    qForeArmL: armL.qForeArm,
    qFistL: armL.qFist,
    mainL: armL.main,
    fermetureL: armL.fermeture,
    rotationBrasL: armL.rotation,
    horsConeL: armL.horsCone,
    directionCoudeL: armL.directionCoude,
    shoulderR: armR.shoulder,
    elbowR: armR.elbow,
    wristR: armR.wrist,
    qForeArmR: armR.qForeArm,
    qFistR: armR.qFist,
    mainR: armR.main,
    fermetureR: armR.fermeture,
    rotationBrasR: armR.rotation,
    horsConeR: armR.horsCone,
    directionCoudeR: armR.directionCoude,
    hipL: legL.hip,
    kneeL: legL.knee,
    ankleL: legL.ankle,
    qFootL: legL.qFoot,
    balleL: legL.balle,
    qOrteilsL: legL.qOrteils,
    hipR: legR.hip,
    kneeR: legR.knee,
    ankleR: legR.ankle,
    qFootR: legR.qFoot,
    balleR: legR.balle,
    qOrteilsR: legR.qOrteils,
    padL: armL.pad,
    padR: armR.pad,
  }
}

/** Calcule la position de toutes les articulations pour une pose (repère acteur). */
export function solvePose(p: Pose): Joints {
  const t = solveTrunk(p)
  return assembler(
    t,
    solveArm(1, t.chest, t.qChest, p.handL),
    solveArm(-1, t.chest, t.qChest, p.handR),
    solveLeg(1, t.hips, t.qHips, p.footL),
    solveLeg(-1, t.hips, t.qHips, p.footR),
  )
}
