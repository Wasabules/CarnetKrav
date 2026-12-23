import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { ecart, ecartPropre, mainSurBaton, prochesSegments, relies, SOUPLESSE, toleranceEntre } from './collisions'
import { capsules, capsulesBras, pointeArticulation, PRISE, PRISE_BATON, RAYON, rayonAvantBras, rayonRepere, repere, surface, type Capsule, type Surface } from './corps'
import { borner, doux, lisser } from './courbes'
import { DIMENSIONS, porteurA } from './objets'
import { DIM, solveArm, solveLeg, v, type BrasPose, type Joints } from './skeleton'
import type { ActorTrack, Clip, Contact, HandPose, Pose, Vec3 } from './types'

/*
 * Contacts entre les corps.
 *
 * - Un contact prévu (frappe, blocage, saisie) est une vraie contrainte : la surface arrive sur la
 *   peau visée, y reste le temps voulu, même si l'autre bouge. Une main qui saisit prend la bonne
 *   orientation autour du membre, dans les limites du poignet et de l'avant-bras.
 * - Tout le reste se repousse : un bras qui en rencontre un autre s'écarte (coude puis main).
 */

type Cote = 'L' | 'R'
const SIGNE = { L: 1, R: -1 } as const

// ---------------------------------------------------------------------------
// Géométrie d'un contact
// ---------------------------------------------------------------------------

const FACES_AVANT_BRAS = ['avantBras', 'avantBrasMusculaire', 'avantBrasDos', 'cubitus', 'radius']
const estAvantBras = (nom: string) => FACES_AVANT_BRAS.includes(nom.slice(0, -1))

export interface EcartContact {
  /** Point de la surface qui touche, et point de peau visé. */
  point: Vector3
  cible: Vector3
  /** Ce qui manque pour toucher (vecteur ; vers la cible). Il s'inverse si la surface est entrée dedans. */
  ecart: Vector3
  /** Distance signée : positive si les surfaces ne se touchent pas. */
  jour: number
  normale: Vector3
}

/**
 * Ce qui sépare la surface de sa cible (articulations dans un même repère). Un avant-bras touche
 * n'importe où sur sa longueur ; une main, un coude ou un genou touchent en un point.
 */
export function ecartContact(c: Contact, de: Joints, sur: Joints): EcartContact {
  return ecartPoints(c, pointsDuContact(c, de, sur))
}

/** Ce dont dépend l'écart d'un contact : la surface qui touche, le repère visé, et les os concernés. */
interface PointsContact {
  s: Surface
  repere: Vector3
  /** Avant-bras qui touche, avant-bras touché (coude, poignet). */
  osDe?: [Vector3, Vector3]
  osSur?: [Vector3, Vector3]
  /** Coude ou genou qui frappe. */
  pointe?: { centre: Vector3; rayon: number }
}

const osAvantBras = (j: Joints, nom: string): [Vector3, Vector3] | undefined =>
  estAvantBras(nom) ? (nom.endsWith('L') ? [j.elbowL, j.wristL] : [j.elbowR, j.wristR]) : undefined

const pointsDuContact = (c: Contact, de: Joints, sur: Joints): PointsContact => ({
  s: surface(de, c.de.surface),
  repere: repere(sur, c.sur.repere),
  osDe: osAvantBras(de, c.de.surface),
  osSur: osAvantBras(sur, c.sur.repere),
  pointe: pointeArticulation(de, c.de.surface),
})

function ecartPoints(c: Contact, { s, repere: vise, osDe, osSur, pointe }: PointsContact): EcartContact {
  const cible = vise.clone()
  let r = rayonRepere(c.sur.repere)
  if (osDe) {
    const [a, b] = osDe
    const ab = b.clone().sub(a)
    let u: number
    if (osSur) {
      // deux avant-bras se croisent n'importe où sur leur longueur
      const p = prochesSegments(a, b, osSur[0], osSur[1])
      u = borner(p.s, 0.12, 0.93)
      const w = borner(p.t, 0.1, 0.95)
      cible.copy(osSur[0]).lerp(osSur[1], w)
      r = rayonAvantBras(w)
    } else u = borner(cible.clone().sub(a).dot(ab) / ab.lengthSq(), 0.12, 0.93)
    const axe = a.clone().addScaledVector(ab, u)
    const n = cible.clone().sub(axe)
    const d = n.length()
    if (d > 1e-6) n.divideScalar(d)
    else n.copy(s.normale)
    const jour = d - rayonAvantBras(u) - r
    return { point: axe.clone().addScaledVector(n, rayonAvantBras(u)), cible: cible.clone().addScaledVector(n, -r), ecart: n.clone().multiplyScalar(jour), jour, normale: s.normale }
  }
  if (pointe) {
    const n = cible.clone().sub(pointe.centre)
    const d = n.length()
    if (d > 1e-6) n.divideScalar(d)
    else n.copy(s.normale)
    const jour = d - pointe.rayon - r
    return { point: pointe.centre.clone().addScaledVector(n, pointe.rayon), cible: cible.addScaledVector(n, -r), ecart: n.clone().multiplyScalar(jour), jour, normale: n }
  }
  if (r > 0) {
    // repère sur l'axe d'un membre : on vise sa peau, du côté de la surface qui arrive
    const n = s.point.clone().sub(cible)
    const d = n.length()
    if (d > 1e-6) n.divideScalar(d)
    else n.copy(s.normale).negate()
    cible.addScaledVector(n, r)
    return { point: s.point, cible, ecart: cible.clone().sub(s.point), jour: d - r, normale: s.normale }
  }
  const e = cible.clone().sub(s.point)
  return { point: s.point, cible, ecart: e, jour: e.length(), normale: s.normale }
}

// ---------------------------------------------------------------------------
// Pistes : le mouvement de chaque acteur, image par image
// ---------------------------------------------------------------------------

export interface Piste {
  track: ActorTrack
  poses: Pose[]
  /** Articulations de chaque image, repère de l'acteur. */
  corps: Joints[]
  /** Passage du repère de l'acteur à celui de la scène. */
  q: Quaternion
  o: Vector3
}

const versMonde = (p: Piste, x: Vector3) => x.clone().applyQuaternion(p.q).add(p.o)
const directionLocale = (p: Piste, d: Vector3) => d.clone().applyQuaternion(p.q.clone().invert())
const pointLocal = (p: Piste, x: Vector3) => x.clone().sub(p.o).applyQuaternion(p.q.clone().invert())

function avecBras(j: Joints, c: Cote, b: BrasPose): Joints {
  return c === 'L'
    ? { ...j, shoulderL: b.shoulder, elbowL: b.elbow, wristL: b.wrist, qForeArmL: b.qForeArm, qFistL: b.qFist, mainL: b.main, fermetureL: b.fermeture, rotationBrasL: b.rotation, horsConeL: b.horsCone, directionCoudeL: b.directionCoude, padL: b.pad }
    : { ...j, shoulderR: b.shoulder, elbowR: b.elbow, wristR: b.wrist, qForeArmR: b.qForeArm, qFistR: b.qFist, mainR: b.main, fermetureR: b.fermeture, rotationBrasR: b.rotation, horsConeR: b.horsCone, directionCoudeR: b.directionCoude, padR: b.pad }
}

const main = (p: Pose, c: Cote) => (c === 'L' ? p.handL : p.handR)
const bras = (j: Joints, c: Cote, h: HandPose) => solveArm(SIGNE[c], j.chest, j.qChest, h)

function ecrireMain(p: Piste, i: number, c: Cote, h: HandPose) {
  if (c === 'L') p.poses[i].handL = h
  else p.poses[i].handR = h
  p.corps[i] = avecBras(p.corps[i], c, bras(p.corps[i], c, h))
}

function ecrirePied(p: Piste, i: number, c: Cote, pos: Vec3, genou?: Vec3) {
  const pose = p.poses[i]
  const f = { ...(c === 'L' ? pose.footL : pose.footR), pos, genou }
  if (c === 'L') pose.footL = f
  else pose.footR = f
  const j = p.corps[i]
  const l = solveLeg(SIGNE[c], j.hips, j.qHips, f)
  p.corps[i] =
    c === 'L'
      ? { ...j, hipL: l.hip, kneeL: l.knee, ankleL: l.ankle, qFootL: l.qFoot, balleL: l.balle, qOrteilsL: l.qOrteils }
      : { ...j, hipR: l.hip, kneeR: l.knee, ankleR: l.ankle, qFootR: l.qFoot, balleR: l.balle, qOrteilsR: l.qOrteils }
}

/** Ramène la cible de la main à portée du bras : au-delà, elle ne voudrait plus rien dire. */
function atteignable(j: Joints, c: Cote, h: HandPose): HandPose {
  const w = bras(j, c, h).wrist
  return w.distanceTo(v(h.pos)) > 5e-4 ? { ...h, pos: [w.x, w.y, w.z] } : h
}

/** Fait tourner le coude de `phi` (radians) autour de l'axe épaule-main. */
function tournerCoude(j: Joints, c: Cote, h: HandPose, phi: number): Vec3 {
  const e = v(h.elbow ?? [0.25, -1, 0.2]).normalize()
  if (!phi) return [e.x, e.y, e.z]
  const [s, w] = c === 'L' ? [j.shoulderL, j.wristL] : [j.shoulderR, j.wristR]
  const axe = w.clone().sub(s).applyQuaternion(j.qChest.clone().invert())
  axe.x *= SIGNE[c]
  axe.normalize()
  // seule la composante perpendiculaire à l'axe compte : on la tourne
  e.sub(axe.clone().multiplyScalar(e.dot(axe)))
  if (e.lengthSq() < 1e-8) return h.elbow ?? [0.25, -1, 0.2]
  e.normalize().applyAxisAngle(axe, phi)
  return [e.x, e.y, e.z]
}

const plus = (a: Vec3, d: Vector3): Vec3 => [a[0] + d.x, a[1] + d.y, a[2] + d.z]

/**
 * Plus petit déplacement (main et coude) qui comble l'écart `r` : moindres carrés amortis sur une
 * dérivée numérique. `essai(x)` renvoie l'écart restant pour les paramètres x.
 */
function pasDeNewton(essai: (x: number[]) => Vector3, r: Vector3, poids: number[]): number[] {
  const h = [1e-3, 1e-3, 1e-3, 6e-3]
  const J = poids.map((w, k) => {
    if (!w) return new Vector3()
    const x = poids.map((_, i) => (i === k ? h[k] : 0))
    return essai(x).sub(r).divideScalar(-h[k])
  })
  // (J W Jᵀ + λ) y = r, puis x = W Jᵀ y
  const A = new Matrix4()
  const m = [0, 1, 2].map((a) => [0, 1, 2].map((b) => J.reduce((s, col, k) => s + poids[k] * col.getComponent(a) * col.getComponent(b), a === b ? 0.01 : 0)))
  A.set(m[0][0], m[0][1], m[0][2], 0, m[1][0], m[1][1], m[1][2], 0, m[2][0], m[2][1], m[2][2], 0, 0, 0, 0, 1)
  const y = r.clone().applyMatrix4(A.invert())
  return poids.map((w, k) => w * J[k].dot(y))
}

// ---------------------------------------------------------------------------
// Saisie : place et orientation de la main autour du membre tenu
// ---------------------------------------------------------------------------

interface Prise {
  sens: 1 | -1
  /** Place de la paume autour du membre (radians), depuis le côté du pouce de l'autre. */
  phi: number
  /** Coude tourné par rapport à l'indication de l'auteur (radians). */
  coude: number
}

/** Axe et repère du membre tenu (repère de la scène). */
function membreTenu(j: Joints, nom: string, versScene: (d: Vector3) => Vector3) {
  const c = nom.slice(-1) as Cote
  const n = nom.slice(0, -1)
  const [s, e, w, q] = c === 'L' ? [j.shoulderL, j.elbowL, j.wristL, j.qForeArmL] : [j.shoulderR, j.elbowR, j.wristR, j.qForeArmR]
  if (n === 'baton') {
    const qMain = c === 'L' ? j.qFistL : j.qFistR
    const axe = versScene(new Vector3(0, 1, 0).applyQuaternion(qMain))
    const pouce = versScene(new Vector3(0, 0, 1).applyQuaternion(qMain))
    return { axe, pouce, cote: new Vector3().crossVectors(axe, pouce) }
  }
  const axe = versScene(n === 'bras' ? e.clone().sub(s) : w.clone().sub(e)).normalize()
  const pouce = versScene(new Vector3(0, 1, 0).applyQuaternion(q))
  pouce.sub(axe.clone().multiplyScalar(pouce.dot(axe))).normalize()
  return { axe, pouce, cote: new Vector3().crossVectors(axe, pouce) }
}

const LIBRE = { roll: [-85, 85], poignet: [-60, 60], inclinaison: [-30, 20] } as const
const hors = (x: number, [a, b]: readonly [number, number]) => Math.max(0, a - x, x - b)
const R2D = 180 / Math.PI

/** Main posée en prise : paume contre le membre, doigts en travers. Repère de l'acteur qui saisit. */
function mainEnPrise(p: Piste, i: number, c: Cote, h: HandPose, centre: Vector3, r: number, m: ReturnType<typeof membreTenu>, x: Prise) {
  const side = SIGNE[c]
  const yS = m.axe.clone().multiplyScalar(x.sens)
  // de l'axe du membre vers la paume
  const dehors = m.pouce.clone().multiplyScalar(Math.cos(x.phi)).addScaledVector(m.cote, Math.sin(x.phi))
  const n = directionLocale(p, dehors).negate()
  const y = directionLocale(p, yS)
  const xm = n.clone().multiplyScalar(-side)
  const z = new Vector3().crossVectors(xm, y)
  const qMain = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(xm, y, z))
  // un membre est tenu contre la paume ; un bâton passe au milieu du poing fermé (comme dans objets.ts)
  const [dehorsPaume, avant] = r <= PRISE_BATON.rayon ? [0, 0.055] : [r + RAYON.paume, PRISE.avant]
  const poignet = pointLocal(p, centre).addScaledVector(n, -dehorsPaume).addScaledVector(z, -avant)
  const pos: Vec3 = [poignet.x, poignet.y, poignet.z]
  const j = p.corps[i]
  const elbow = tournerCoude(j, c, h, x.coude)
  const b = bras(j, c, { ...h, pos, elbow, roll: 0, poignet: 0, inclinaison: 0 })
  const e = new Euler().setFromQuaternion(b.qForeArm.clone().invert().multiply(qMain), 'ZYX')
  const angles = { roll: e.z * R2D * side, poignet: e.y * R2D * side, inclinaison: -e.x * R2D }
  const manque = b.wrist.distanceTo(poignet)
  const cout =
    hors(angles.roll, LIBRE.roll) * 0.05 +
    hors(angles.poignet, LIBRE.poignet) * 0.06 +
    hors(angles.inclinaison, LIBRE.inclinaison) * 0.08 +
    manque * 30 +
    (Math.abs(angles.roll) / 90) ** 2 * 0.15 +
    (angles.poignet / 60) ** 2 * 0.25 +
    (angles.inclinaison / 25) ** 2 * 0.15 +
    Math.abs(x.coude) * 0.25
  return { hand: { ...h, pos, elbow, ...angles }, cout }
}

const borneAngles = (h: HandPose): HandPose => ({
  ...h,
  roll: borner(h.roll ?? 0, -89, 89),
  poignet: borner(h.poignet ?? 0, -74, 69),
  inclinaison: borner(h.inclinaison ?? 0, -34, 24),
})

// ---------------------------------------------------------------------------
// Contacts prévus, dans le temps
// ---------------------------------------------------------------------------

type Membre = { piste: Piste; cote: Cote; jambe: boolean }

interface ContactActif {
  c: Contact
  de: Piste
  sur: Piste
  /** Membre ajusté. */
  m: Membre
  i0: number
  i1: number
  /** Images d'approche avant i0, et de retrait après i1. */
  avant: number
  apres: number
  prise?: Prise
}

const JAMBE = ['genou', 'tibia', 'cheville', 'pied']
/**
 * Une frappe ne colle pas à sa cible : le choc dure un centième de seconde, la cible recule, et le
 * membre finit son geste sans être tiré par elle (sinon elle « aspire » le bras jusqu'à le verrouiller).
 */
const SUIVI_FRAPPE = 0

export const finContact = (c: Contact) => c.jusqua ?? (c.type === 'frappe' ? c.t + SUIVI_FRAPPE : c.t)

/** Poids d'un contact à l'image `i` : 1 pendant le contact, progressif avant et après. */
function poidsA(a: ContactActif, i: number): number {
  if (i < a.i0) return a.avant ? doux((i - (a.i0 - a.avant)) / a.avant) : 0
  if (i > a.i1) return a.apres ? 1 - doux((i - a.i1) / a.apres) : 0
  return 1
}

export function contactsActifs(clip: Clip, pistes: Map<string, Piste>, n: number, cadence: number): ContactActif[] {
  const img = (t: number) => borner(Math.round(t * cadence), 0, n - 1)
  const out: ContactActif[] = []
  for (const c of clip.contacts ?? []) {
    const de = pistes.get(c.de.acteur)
    const sur = pistes.get(c.sur.acteur)
    if (!de || !sur) continue
    const nom = c.bouge === 'sur' ? c.sur.repere : c.de.surface
    const cote = nom.slice(-1) as Cote
    const defaut = c.type === 'saisie' ? 0.16 : 0.12
    out.push({
      c,
      de,
      sur,
      m: { piste: c.bouge === 'sur' ? sur : de, cote, jambe: JAMBE.includes(nom.slice(0, -1)) },
      i0: img(c.t),
      i1: img(finContact(c)),
      avant: Math.round((c.approche ?? defaut) * cadence),
      apres: Math.round((c.retrait ?? 0.14) * cadence),
    })
  }
  // deux contacts de suite du même membre : on passe de l'un à l'autre sans repasser par le vide
  for (const a of out) {
    const suivants = out.filter((b) => b !== a && b.m.piste === a.m.piste && b.m.cote === a.m.cote && b.m.jambe === a.m.jambe && b.i0 >= a.i1 && b.i0 > a.i0)
    const b = suivants.sort((x, y) => x.i0 - y.i0)[0]
    if (b && b.i0 - a.i1 <= a.apres + b.avant) a.apres = b.avant = Math.max(1, b.i0 - a.i1)
  }
  return out.sort((a, b) => a.i0 - b.i0)
}

/** Écart à combler (repère de la scène) à l'image `i`, pour un déplacement d'essai du membre ajusté. */
function ecartScene(a: ContactActif, i: number, jBouge: Joints): EcartContact {
  const de = a.m.piste === a.de ? jBouge : a.de.corps[i]
  const sur = a.m.piste === a.sur ? jBouge : a.sur.corps[i]
  const p = pointsDuContact(a.c, de, sur)
  const os = (x: [Vector3, Vector3] | undefined, q: Piste): [Vector3, Vector3] | undefined => x && [versMonde(q, x[0]), versMonde(q, x[1])]
  return ecartPoints(a.c, {
    s: { point: versMonde(a.de, p.s.point), normale: p.s.normale.applyQuaternion(a.de.q) },
    repere: versMonde(a.sur, p.repere),
    osDe: os(p.osDe, a.de),
    osSur: os(p.osSur, a.sur),
    pointe: p.pointe && { centre: versMonde(a.de, p.pointe.centre), rayon: p.pointe.rayon },
  })
}

/**
 * Place d'un coude ou d'un genou qui touche `cible` : à `r` de la cible (sa pointe est arrondie), à
 * la longueur `L` de l'épaule ou de la hanche, et le plus près possible de sa place actuelle.
 */
function placeArticulation(racine: Vector3, actuelle: Vector3, cible: Vector3, r: number, L: number): Vector3 {
  const k = actuelle.clone()
  for (let n = 0; n < 14; n++) {
    k.sub(cible).normalize().multiplyScalar(r).add(cible)
    k.sub(racine).normalize().multiplyScalar(L).add(racine)
  }
  return k
}

/** Plus grande correction d'une main par un contact (m) : au-delà, c'est la technique qui est à revoir. */
const AJUSTEMENT_MAX = 0.16

/** Comble l'écart à l'image `i` : renvoie le nouvel état du membre, sans l'écrire. */
function resoudreImage(a: ContactActif, i: number, avant?: { d: Vector3; coude: Vec3 }): { hand?: HandPose; pied?: Vec3; genou?: Vec3; tenue?: HandPose } {
  const { piste, cote: c, jambe } = a.m
  const j = piste.corps[i]
  if (a.c.type === 'saisie' && a.c.de.surface.startsWith('paume') && rayonRepere(a.c.sur.repere) > 0) return saisir(a, i)

  const cible = pointeArticulation(j, a.c.de.surface) && a.c.bouge !== 'sur' ? pointLocal(piste, versMonde(a.sur, repere(a.sur.corps[i], a.c.sur.repere))) : undefined

  if (jambe) {
    // coup de genou : la cuisse va à la cible, le tibia pend sous le genou comme prévu
    const pied = c === 'L' ? piste.poses[i].footL : piste.poses[i].footR
    if (!cible) {
      // coup de pied : la cheville se déplace jusqu'à ce que le tibia touche
      let pos = pied.pos
      const avecJambe = (x: number[]): Joints => {
        const l = solveLeg(SIGNE[c], j.hips, j.qHips, { ...pied, pos: [pos[0] + x[0], pos[1] + x[1], pos[2] + x[2]] })
        return c === 'L' ? { ...j, kneeL: l.knee, ankleL: l.ankle, qFootL: l.qFoot } : { ...j, kneeR: l.knee, ankleR: l.ankle, qFootR: l.qFoot }
      }
      const f = (x: number[]) => ecartScene(a, i, avecJambe(x)).ecart
      for (let k = 0; k < 8; k++) {
        const r = f([0, 0, 0])
        if (r.length() < 0.0015) break
        const d = v(pasDeNewton(f, r, [1, 1, 1, 0]).slice(0, 3) as Vec3).clampLength(0, 0.08)
        pos = plus(pos, d)
      }
      return { pied: plus(pied.pos, v(pos).sub(v(pied.pos)).clampLength(0, AJUSTEMENT_MAX)) }
    }
    const l = solveLeg(SIGNE[c], j.hips, j.qHips, pied)
    const k = placeArticulation(l.hip, l.knee, cible, RAYON.cuisse[1], DIM.thigh)
    const cheville = l.ankle.clone().sub(k).normalize().multiplyScalar(DIM.shin).add(k)
    const g = k.sub(l.hip.add(cheville).multiplyScalar(0.5)).normalize()
    return { pied: [cheville.x, cheville.y, cheville.z], genou: [g.x, g.y, g.z] }
  }

  if (cible) {
    // coup de coude : le bras va à la cible, l'avant-bras reste replié comme prévu
    let h = main(piste.poses[i], c)
    for (let n = 0; n < 5; n++) {
      const b = bras(j, c, h)
      const k = placeArticulation(b.shoulder, b.elbow, cible, RAYON.avantBras[0], DIM.upperArm)
      const w = b.wrist.clone().sub(k).normalize().multiplyScalar(DIM.foreArm).add(k)
      const e = k.clone().sub(b.shoulder.clone().add(w).multiplyScalar(0.5)).applyQuaternion(j.qChest.clone().invert()).normalize()
      h = { ...h, pos: [w.x, w.y, w.z], elbow: [e.x * SIGNE[c], e.y, e.z] }
    }
    return { hand: h }
  }

  // bras : la main se déplace ; pour un coude ou un avant-bras, le coude tourne aussi
  // on part de la solution de l'image précédente : le bras garde la même, il n'en change pas d'un coup
  const voulue = main(piste.poses[i], c)
  let h: HandPose = avant ? { ...voulue, pos: plus(voulue.pos, avant.d), elbow: avant.coude } : voulue
  const nom = (a.m.piste === a.de && a.c.bouge !== 'sur' ? a.c.de.surface : a.c.sur.repere).slice(0, -1)
  const poids = [1, 1, 1, nom === 'coude' || nom === 'bras' ? 30 : estAvantBras(`${nom}L`) ? 8 : 0]
  const base = j
  for (let k = 0; k < 8; k++) {
    const f = (x: number[]) => {
      const jb = avecBras(base, c, bras(base, c, h))
      const hx: HandPose = { ...h, pos: [h.pos[0] + x[0], h.pos[1] + x[1], h.pos[2] + x[2]], elbow: x[3] ? tournerCoude(jb, c, h, x[3]) : h.elbow }
      return ecartScene(a, i, avecBras(base, c, bras(base, c, hx))).ecart
    }
    const r = f([0, 0, 0])
    if (r.length() < 0.0015) break
    const d = pasDeNewton(f, r, poids)
    const l = Math.hypot(d[0], d[1], d[2], d[3] * 0.2)
    const s = Math.min(1, 0.08 / Math.max(l, 1e-9))
    const jb = avecBras(base, c, bras(base, c, h))
    h = { ...h, pos: [h.pos[0] + d[0] * s, h.pos[1] + d[1] * s, h.pos[2] + d[2] * s], elbow: d[3] ? tournerCoude(jb, c, h, d[3] * s) : h.elbow }
  }
  // un contact ajuste le geste, il ne le remplace pas : hors de portée, on reste près du geste voulu
  h = { ...h, pos: plus(voulue.pos, v(h.pos).sub(v(voulue.pos)).clampLength(0, AJUSTEMENT_MAX)) }
  h = atteignable(j, c, h)
  // un blocage présente la face voulue de l'avant-bras au membre qui arrive
  if (a.c.type === 'blocage' && a.c.bouge !== 'sur' && nom in DECALAGE_FACE) {
    const jb = avecBras(base, c, bras(base, c, { ...h, roll: 0 }))
    const milieu = versMonde(piste, (c === 'L' ? jb.elbowL : jb.elbowR).clone().lerp(c === 'L' ? jb.wristL : jb.wristR, 0.55))
    const vers = directionLocale(piste, versMonde(a.sur, repere(a.sur.corps[i], a.c.sur.repere)).sub(milieu))
    h = { ...h, roll: rotationVers(jb, c, vers, nom) }
  }
  return { hand: h }
}

/** Angle de chaque face autour de l'avant-bras, depuis la face musculaire. */
const DECALAGE_FACE: Record<string, number> = { avantBrasMusculaire: 0, radius: 90, avantBrasDos: 180, cubitus: -90 }

/** Rotation de l'avant-bras qui tourne la face voulue vers `direction`. `j` : articulations à rotation nulle. */
function rotationVers(j: Joints, c: Cote, direction: Vector3, face: string): number {
  const side = SIGNE[c]
  const q = c === 'L' ? j.qForeArmL : j.qForeArmR
  const z = new Vector3(0, 0, 1).applyQuaternion(q)
  const n0 = new Vector3(-side, 0, 0).applyQuaternion(q)
  const d = direction.clone().sub(z.clone().multiplyScalar(direction.dot(z)))
  if (d.lengthSq() < 1e-10) return 0
  d.normalize()
  let roll = Math.atan2(n0.clone().cross(d).dot(z), n0.dot(d)) * R2D * side + DECALAGE_FACE[face]
  roll = ((((roll + 180) % 360) + 360) % 360) - 180
  return borner(roll, -88, 88)
}

/** Saisie : la main se place autour du membre tenu (ou le membre vient dans la main). */
function saisir(a: ContactActif, i: number): { hand?: HandPose; tenue?: HandPose } {
  const c = a.c.de.surface.slice(-1) as Cote
  const p = a.de
  const h = main(p.poses[i], c)
  const r = rayonRepere(a.c.sur.repere)
  const scene = (j: Joints) => ({
    centre: versMonde(a.sur, repere(j, a.c.sur.repere)),
    m: membreTenu(j, a.c.sur.repere, (d) => d.applyQuaternion(a.sur.q)),
  })
  const s = scene(a.sur.corps[i])
  const evaluer = (x: Prise) => mainEnPrise(p, i, c, h, s.centre, r, s.m, x)
  if (!a.prise) {
    // première image : la prise la plus naturelle, parmi toutes les places autour du membre
    let best: { x: Prise; cout: number } | undefined
    const sens = a.c.prise?.sens ? [a.c.prise.sens] : ([1, -1] as const)
    const angles = a.c.prise?.angle !== undefined ? [a.c.prise.angle / R2D] : Array.from({ length: 24 }, (_, k) => (k * Math.PI) / 12)
    for (const se of sens)
      for (const phi of angles)
        for (const coude of [-0.7, -0.35, 0, 0.35, 0.7]) {
          const x: Prise = { sens: se, phi, coude }
          const { cout } = evaluer(x)
          if (!best || cout < best.cout) best = { x, cout }
        }
    a.prise = best!.x
  }
  // ensuite la main tient : elle suit la peau, et ne tourne autour que si le poignet arrive en butée
  let x = a.prise
  let e = evaluer(x)
  for (const pas of [0.06, 0.02])
    for (let k = 0; k < 6; k++) {
      let mieux = false
      for (const [dp, dc] of [[pas, 0], [-pas, 0], [0, pas], [0, -pas]]) {
        const y = { ...x, phi: x.phi + dp, coude: borner(x.coude + dc, -0.9, 0.9) }
        const f = evaluer(y)
        if (f.cout < e.cout - 0.004) {
          x = y
          e = f
          mieux = true
        }
      }
      if (!mieux) break
    }
  a.prise = x
  if (a.c.bouge !== 'sur') return { hand: borneAngles(e.hand) }

  // le membre tenu vient dans la main : la main garde sa place, le poignet de l'autre s'y met
  const cs = a.c.sur.repere.slice(-1) as Cote
  let hs = main(a.sur.poses[i], cs)
  let main0 = h
  for (let k = 0; k < 6; k++) {
    const js = avecBras(a.sur.corps[i], cs, bras(a.sur.corps[i], cs, hs))
    const t = scene(js)
    const en = mainEnPrise(p, i, c, h, t.centre, r, t.m, x)
    // la main voudrait être en en.hand.pos ; elle est en h.pos : c'est le membre tenu qui se déplace
    const d = v(h.pos).sub(v(en.hand.pos))
    main0 = { ...en.hand, pos: h.pos }
    if (d.length() < 0.002) break
    const dl = directionLocale(a.sur, d.applyQuaternion(p.q)).clampLength(0, 0.1)
    hs = { ...hs, pos: plus(hs.pos, dl) }
  }
  return { hand: borneAngles(main0), tenue: hs }
}

/** Canaux de la main qu'un contact ajuste, avec leur valeur d'avant contact. */
interface Reference {
  roll: number
  poignet: number
  inclinaison: number
}

export function references(pistes: Map<string, Piste>): Map<string, Record<Cote, Reference[]>> {
  const lire = (h: HandPose): Reference => ({ roll: h.roll ?? 0, poignet: h.poignet ?? 0, inclinaison: h.inclinaison ?? 0 })
  return new Map([...pistes].map(([id, p]) => [id, { L: p.poses.map((x) => lire(x.handL)), R: p.poses.map((x) => lire(x.handR)) }]))
}

/** Fait porter tous les contacts prévus, dans l'ordre du temps. */
export function porterContacts(actifs: ContactActif[], refs: ReturnType<typeof references>) {
  for (const a of actifs) {
    const { piste, cote: c, jambe } = a.m
    const n = piste.poses.length
    const d: Vector3[] = []
    const coude: Vec3[] = []
    const angles: Reference[] = []
    const dTenue: Vector3[] = []
    const genoux: (Vec3 | undefined)[] = []
    const saisie = a.c.type === 'saisie' && a.c.de.surface.startsWith('paume')
    const avantTenue = (i: number) => v(main(a.sur.poses[i], a.c.sur.repere.slice(-1) as Cote).pos)
    if (a.prise) a.prise = { ...a.prise, coude: 0 }
    for (let i = a.i0; i <= a.i1; i++) {
      const k = i - a.i0 - 1
      const r = resoudreImage(a, i, k >= 0 ? { d: d[k], coude: coude[k] ?? [0.25, -1, 0.2] } : undefined)
      if (r.pied) {
        d.push(v(r.pied).sub(v((c === 'L' ? piste.poses[i].footL : piste.poses[i].footR).pos)))
        genoux.push(r.genou)
        continue
      }
      const h = r.hand!
      const co = saisie ? (a.c.de.surface.slice(-1) as Cote) : c
      const p = saisie ? a.de : piste
      d.push(v(h.pos).sub(v(main(p.poses[i], co).pos)))
      coude.push(h.elbow ?? [0.25, -1, 0.2])
      angles.push({ roll: h.roll ?? 0, poignet: h.poignet ?? 0, inclinaison: h.inclinaison ?? 0 })
      if (r.tenue) dTenue.push(v(r.tenue.pos).sub(avantTenue(i)))
    }
    const de = saisie ? a.de : piste
    const co = saisie ? (a.c.de.surface.slice(-1) as Cote) : c
    const oriente = saisie || (a.c.type === 'blocage' && a.c.bouge !== 'sur')
    for (let i = Math.max(0, a.i0 - a.avant); i <= Math.min(n - 1, a.i1 + a.apres); i++) {
      const w = poidsA(a, i)
      if (w <= 0) continue
      const k = borner(i, a.i0, a.i1) - a.i0
      if (jambe) {
        const f = c === 'L' ? piste.poses[i].footL : piste.poses[i].footR
        const l = solveLeg(SIGNE[c], piste.corps[i].hips, piste.corps[i].qHips, f)
        const g0 = l.knee.clone().sub(l.hip.add(l.ankle).multiplyScalar(0.5)).normalize()
        const g = genoux[k] ? g0.lerp(v(genoux[k]!), w).normalize() : undefined
        ecrirePied(piste, i, c, plus(f.pos, d[k].clone().multiplyScalar(w)), g && [g.x, g.y, g.z])
        continue
      }
      const h = { ...main(de.poses[i], co) }
      h.pos = plus(h.pos, d[k].clone().multiplyScalar(w))
      const e0 = v(h.elbow ?? [0.25, -1, 0.2]).normalize()
      const e = e0.lerp(v(coude[k]).normalize(), w)
      if (e.lengthSq() > 1e-4) h.elbow = [e.x, e.y, e.z]
      if (oriente) {
        const ref = refs.get(de.track.id)![co][i]
        for (const x of ['roll', 'poignet', 'inclinaison'] as const) {
          // valeur sans contact, ou celle d'un autre contact qui se termine
          const autre = w < 1 ? (h[x] ?? 0) : ref[x]
          h[x] = autre + (angles[k][x] - autre) * w
        }
      }
      if (saisie) {
        // la main s'ouvre à l'approche, se referme sur le membre, et reste fermée
        const t = i - a.i0
        const ferme = a.c.sur.repere.startsWith('baton') ? 1 : 0.62
        h.fermeture = t < 0 ? ferme - 0.45 * doux(w * 1.6) * (1 - doux((t + 3) / 3)) : ferme
        if (t >= -2 && i <= a.i1 + 1) h.main = 'saisie'
        else if (h.main !== 'poing' || t < 0) h.main = 'ouverte'
      }
      ecrireMain(de, i, co, h)
      if (dTenue.length) {
        const cs = a.c.sur.repere.slice(-1) as Cote
        const hs = main(a.sur.poses[i], cs)
        ecrireMain(a.sur, i, cs, { ...hs, pos: plus(hs.pos, dTenue[k].clone().multiplyScalar(w)) })
      }
    }
  }
}

/** Part (0 à 1) de la main prise par un contact à l'image `i` : elle ne peut plus s'écarter librement. */
function prises(actifs: ContactActif[], p: Piste, c: Cote, i: number): number {
  let w = 0
  for (const a of actifs) {
    // le coup est porté : le membre est libre de repartir
    if (a.c.type === 'frappe' && i > a.i1) continue
    const mainDe = a.de === p && !JAMBE.includes(a.c.de.surface.slice(0, -1)) && a.c.de.surface.slice(-1) === c
    const membreSur = a.c.bouge === 'sur' && a.sur === p && a.c.sur.repere.slice(-1) === c
    // une frappe ou une main qui tient ne lâche pas ; deux avant-bras en contact peuvent rouler l'un sur l'autre
    // (et quand c'est l'autre qui s'adapte, celui qui bloque tient bon)
    const ferme = a.c.type === 'frappe' || a.c.de.surface.startsWith('paume') || (a.c.bouge === 'sur' && mainDe) ? 1 : a.c.bouge === 'sur' ? 0.3 : 0.6
    if (mainDe || membreSur) w = Math.max(w, ferme * poidsA(a, i))
  }
  return w
}

// ---------------------------------------------------------------------------
// Les membres se repoussent
// ---------------------------------------------------------------------------

/** On vise un peu mieux que ce que tolère le contrôle : la peau s'écrase de quelques millimètres. */
const VISE = 0.4 * SOUPLESSE

/** Volume dans le repère de la scène, avec la sphère qui l'entoure (pour écarter vite les paires éloignées). */
interface Volume extends Capsule {
  m: Vector3
  R: number
}

function enScene(p: Piste, k: Capsule): Volume {
  const a = versMonde(p, k.a)
  const b = versMonde(p, k.b)
  return { ...k, a, b, m: a.clone().add(b).multiplyScalar(0.5), R: a.distanceTo(b) / 2 + Math.max(k.r, k.r2) }
}

const eloignes = (x: Volume, y: Volume) => {
  const dx = x.m.x - y.m.x
  const dy = x.m.y - y.m.y
  const dz = x.m.z - y.m.z
  const R = x.R + y.R
  return dx * dx + dy * dy + dz * dz > R * R
}

interface Bras {
  p: Piste
  c: Cote
  caps: Volume[]
}

function capsulesDuBras(clip: Clip, p: Piste, i: number, c: Cote, h: HandPose): Volume[] {
  const j = p.corps[i]
  const b = bras(j, c, h)
  const caps = capsulesBras(c, { epaule: b.shoulder, coude: b.elbow, poignet: b.wrist, qMain: b.qFist, main: b.main })
  // bâton ou lame : il prolonge la main
  for (const o of clip.objets ?? []) {
    const q = porteurA(o, i / 100)
    if (q.acteur !== p.track.id || q.main !== c || o.type !== 'baton') continue
    const d = DIMENSIONS.baton
    const centre = b.wrist.clone().add(new Vector3(0, 0, 0.055).applyQuaternion(b.qFist))
    const y = new Vector3(0, 1, 0).applyQuaternion(b.qFist)
    caps.push({ id: `objet:${o.id}`, a: centre.clone().addScaledVector(y, 0.06), b: centre.clone().addScaledVector(y, d.longueur - (q.prise ?? d.prise)), r: d.rayon, r2: d.rayon })
  }
  return caps.map((k) => enScene(p, k))
}

const estBras = (id: string) => id.startsWith('bras') || id.startsWith('avantBras') || id.startsWith('main') || id.startsWith('objet')

/**
 * Écarte les bras de tout ce qu'ils traversent, image par image, puis lisse la correction dans le
 * temps : un bras s'écarte progressivement avant la rencontre, il ne saute pas.
 */
export function ecarter(clip: Clip, pistes: Map<string, Piste>, actifs: ContactActif[], sigma: number, tours = 6) {
  const liste = [...pistes.values()]
  const n = liste[0].poses.length
  const depart = new Map(liste.map((p) => [p, { L: p.poses.map((x) => x.handL), R: p.poses.map((x) => x.handR) }]))
  const touche = new Map(liste.map((p) => [p, { L: false, R: false }]))

  // une image sur deux suffit quand la correction est ensuite étalée dans le temps
  const saut = sigma >= 2 ? 2 : 1
  for (let i = 0; i < n; i += saut) {
    const admis = toleranceEntre(clip, i / 100)
    // tronc, tête et jambes ne bougent pas ici : ce sont les bras qui s'écartent
    const fixes = liste.map((p) => ({ p, caps: capsules(p.corps[i]).filter((k) => !estBras(k.id)).map((k) => enScene(p, k)) }))
    const tous: Bras[] = liste.flatMap((p) => (['L', 'R'] as const).map((c) => ({ p, c, caps: capsulesDuBras(clip, p, i, c, main(p.poses[i], c)) })))
    const poids = tous.map((b) => 1 - 0.97 * prises(actifs, b.p, b.c, i))

    /** Écarts négatifs du bras `b` (pour des volumes donnés) avec tout le reste. */
    const conflits = (b: Bras, caps: Volume[], suivi?: { cles: Set<string>; x: Set<string>; y: Set<string> }) => {
      const out: { cle: string; x: string; y: string; e: number; autreBras: boolean }[] = []
      const noter = (x: Volume, qui: Piste, y: Volume, e: number, autreBras: boolean) => {
        if (e >= 0 && !suivi) return
        const cle = `${x.id}/${qui.track.id}:${y.id}`
        if (!suivi || suivi.cles.has(cle)) out.push({ cle, x: x.id, y: y.id, e, autreBras })
      }
      // pour mesurer une dérivée, on suit les mêmes paires même si elles viennent de se séparer
      const loin = (x: Volume, y: Volume) => (suivi ? !suivi.x.has(x.id) || !suivi.y.has(y.id) : eloignes(x, y))
      for (const x of caps) {
        for (const f of fixes)
          for (const y of f.caps) {
            if (loin(x, y)) continue
            if (f.p === b.p) {
              if (x.id.startsWith('objet') ? y.id === 'epaules' : relies(x.id, y.id)) continue
              noter(x, f.p, y, ecartPropre(x, y) + VISE, false)
            } else noter(x, f.p, y, ecart(x, y) + Math.max(VISE, admis(b.p.track.id, x.id, f.p.track.id, y.id) - 0.008), false)
          }
        for (const o of tous) {
          if (o === b) continue
          for (const y of o.caps) {
            if (loin(x, y) || (o.p === b.p && relies(x.id, y.id))) continue
            if (x.id.startsWith('objet') && mainSurBaton(clip, i / 100, { acteur: b.p.track.id, main: b.c }, o.p.track.id, y.id)) continue
            if (y.id.startsWith('objet') && mainSurBaton(clip, i / 100, { acteur: o.p.track.id, main: o.c }, b.p.track.id, x.id)) continue
            const tol = o.p === b.p ? VISE : Math.max(VISE, admis(b.p.track.id, x.id, o.p.track.id, y.id) - 0.008)
            noter(x, o.p, y, ecart(x, y) + tol, true)
          }
        }
      }
      return out
    }

    for (let tour = 0; tour < tours; tour++) {
      let libre = true
      for (let k = 0; k < tous.length; k++) {
        const b = tous[k]
        const c0 = conflits(b, b.caps)
        if (!c0.length) continue
        libre = false
        const suivi = { cles: new Set(c0.map((x) => x.cle)), x: new Set(c0.map((x) => x.x)), y: new Set(c0.map((x) => x.y)) }
        const h = main(b.p.poses[i], b.c)
        const j = b.p.corps[i]
        const eps = [2e-3, 2e-3, 2e-3, 2e-2]
        const essai = (x: number[]): HandPose => ({ ...h, pos: [h.pos[0] + x[0], h.pos[1] + x[1], h.pos[2] + x[2]], elbow: x[3] ? tournerCoude(j, b.c, h, x[3]) : h.elbow })
        const base = new Map(c0.map((x) => [x.cle, x]))
        // plusieurs boudins par main portent le même nom : on garde le plus enfoncé
        for (const x of c0) if (x.e < base.get(x.cle)!.e) base.set(x.cle, x)
        const grad = eps.map((ep, q) => {
          const x = [0, 0, 0, 0]
          x[q] = ep
          const m = new Map<string, number>()
          for (const y of conflits(b, capsulesDuBras(clip, b.p, i, b.c, essai(x)), suivi)) m.set(y.cle, Math.min(m.get(y.cle) ?? Infinity, y.e))
          return m
        })
        const w = [poids[k], poids[k], poids[k], 30]
        const pas = [0, 0, 0, 0]
        let nb = 0
        for (const [cle, x] of base) {
          const g = eps.map((ep, q) => ((grad[q].get(cle) ?? x.e) - x.e) / ep)
          const norme = g.reduce((s, y, q) => s + w[q] * y * y, 0)
          if (norme < 0.02) continue
          const part = x.autreBras ? 0.6 : 1
          const l = (-x.e * part) / norme
          g.forEach((y, q) => (pas[q] += w[q] * y * l))
          nb++
        }
        if (!nb) continue
        const s = Math.min(1, 0.05 / Math.max(1e-9, Math.hypot(pas[0], pas[1], pas[2])), 0.35 / Math.max(1e-9, Math.abs(pas[3])))
        ecrireMain(b.p, i, b.c, atteignable(j, b.c, essai(pas.map((x) => (x * s) / Math.sqrt(nb)))))
        b.caps = capsulesDuBras(clip, b.p, i, b.c, main(b.p.poses[i], b.c))
        touche.get(b.p)![b.c] = true
      }
      if (libre) break
    }
  }
  if (sigma <= 0) return
  // la correction est étalée dans le temps
  for (const p of liste)
    for (const c of ['L', 'R'] as const) {
      if (!touche.get(p)![c]) continue
      const d0 = depart.get(p)![c]
      for (let i = 1; saut === 2 && i < n; i += 2) {
        // image passée : la correction est la moyenne de ses voisines
        const h = d0[i]
        const [x, y] = [i - 1, Math.min(n - 1, i + 1)].map((k) => main(p.poses[k], c))
        const [x0, y0] = [d0[i - 1], d0[Math.min(n - 1, i + 1)]]
        const moyen = (k: number, f: (z: HandPose) => Vector3) => (f(x).getComponent(k) - f(x0).getComponent(k) + f(y).getComponent(k) - f(y0).getComponent(k)) / 2
        const place = (z: HandPose) => v(z.pos)
        const coude = (z: HandPose) => v(z.elbow ?? [0.25, -1, 0.2]).normalize()
        const e = coude(h)
        const suite: HandPose = {
          ...h,
          pos: [0, 1, 2].map((k) => h.pos[k] + moyen(k, place)) as Vec3,
          elbow: [0, 1, 2].map((k) => e.getComponent(k) + moyen(k, coude)) as Vec3,
        }
        if (c === 'L') p.poses[i].handL = suite
        else p.poses[i].handR = suite
      }
      const ds = [0, 1, 2].map((k) => lisser(p.poses.map((x, i) => main(x, c).pos[k] - d0[i].pos[k]), sigma))
      const es = [0, 1, 2].map((k) =>
        lisser(
          p.poses.map((x, i) => {
            const e = v(main(x, c).elbow ?? [0.25, -1, 0.2]).normalize()
            const f = v(d0[i].elbow ?? [0.25, -1, 0.2]).normalize()
            return e.getComponent(k) - f.getComponent(k)
          }),
          sigma,
        ),
      )
      p.poses.forEach((x, i) => {
        const h = d0[i]
        const f = v(h.elbow ?? [0.25, -1, 0.2]).normalize()
        const elbow: Vec3 = [f.x + es[0][i], f.y + es[1][i], f.z + es[2][i]]
        ecrireMain(p, i, c, { ...main(x, c), pos: [h.pos[0] + ds[0][i], h.pos[1] + ds[1][i], h.pos[2] + ds[2][i]], elbow })
      })
    }
}

