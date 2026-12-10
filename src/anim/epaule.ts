import { Quaternion, Vector3 } from 'three'

/*
 * Épaule : ce qu'un bras humain peut réellement faire.
 *
 * Tout est exprimé dans le repère du buste, côté « miroir » : +X vers l'extérieur (le côté du
 * bras), +Y vers le haut, +Z vers l'avant. Le bras (humérus) a une direction `d`, de l'épaule
 * vers le coude, et tourne sur lui-même : la rotation externe ouvre l'avant-bras vers
 * l'extérieur (armé d'un lancer), la rotation interne le ramène vers le ventre (main dans le dos).
 *
 * Un coude « cassé » (qui plie à l'envers) est un bras tourné d'environ 180° : c'est ce que ce
 * module détecte, et ce que le calcul du bras évite.
 */

const D2R = Math.PI / 180
const R2D = 180 / Math.PI
const borne = (x: number) => Math.max(-1, Math.min(1, x))

/**
 * Repos : bras le long du corps, un peu en avant. La rotation est mesurée par rapport au chemin
 * le plus court depuis cette position : la seule direction où elle n'est pas définie, l'opposée
 * (bras levé 25° derrière la verticale), est hors de portée de l'épaule.
 */
const INCLINAISON_REPOS = 25 * D2R
const REPOS = new Vector3(0, -Math.cos(INCLINAISON_REPOS), Math.sin(INCLINAISON_REPOS))
/** Avant-bras à rotation nulle, bras au repos et coude plié : devant soi. */
const AVANT_REPOS = new Vector3(0, Math.sin(INCLINAISON_REPOS), Math.cos(INCLINAISON_REPOS))

/**
 * Amplitudes (degrés), d'après les normes cliniques (épaule : rotation externe ~90°, jusqu'à
 * ~110° à l'armé d'un lancer ; interne ~70° bras levé, ~90° main dans le dos ; extension ~60°).
 */
export const AMPLITUDE_EPAULE = {
  rotation: [-100, 100] as [number, number],
  /** Bras derrière le plan du corps : 60° bras le long du corps, 45° à l'horizontale, 15° au-dessus de la tête. */
  derriere: (d: Vector3) => 45 - 30 * d.y,
  /** Bras en travers devant la poitrine (adduction horizontale), depuis le côté. */
  travers: 140,
}

/** Direction de l'avant-bras pour une rotation nulle, le bras pointant vers `d` (unitaire). */
export function avantBrasNeutre(d: Vector3): Vector3 {
  return AVANT_REPOS.clone().applyQuaternion(new Quaternion().setFromUnitVectors(REPOS, d))
}

/**
 * Rotation du bras (degrés, + = externe). `d` : direction du bras ; `pli` : direction vers
 * laquelle part l'avant-bras, perpendiculaire à `d` (unitaire).
 */
export function rotationBras(d: Vector3, pli: Vector3): number {
  const n = avantBrasNeutre(d)
  return -Math.atan2(n.clone().cross(pli).dot(d), n.dot(pli)) * R2D
}

/**
 * De combien (degrés) la direction du bras sort de ce que permet l'épaule : trop loin derrière
 * le corps, trop en travers devant la poitrine, ou derrière le dos vers l'autre côté. 0 si elle
 * est atteignable.
 */
export function horsCone(d: Vector3): number {
  const derriere = Math.asin(borne(-d.z)) * R2D - AMPLITUDE_EPAULE.derriere(d)
  const h = Math.hypot(d.x, d.z)
  const plan = Math.atan2(d.z, d.x) * R2D
  // près de la verticale, la direction horizontale ne veut plus rien dire : on l'estompe
  const poids = Math.max(0, Math.min(1, (h - 0.2) / 0.3))
  const travers = d.z >= 0 ? (plan - AMPLITUDE_EPAULE.travers) * poids : 0
  const dosOppose = d.z < -0.1 && d.x < -0.2 ? (Math.asin(borne(-d.x)) - Math.asin(0.2)) * R2D : 0
  return Math.max(0, derriere, travers, dosOppose)
}

export interface BrasResolu {
  coude: Vector3
  poignet: Vector3
  /** Direction (unitaire, perpendiculaire à l'axe épaule-poignet) vers laquelle sort le coude. */
  perp: Vector3
  /** Rotation du bras (degrés, + = externe). */
  rotation: number
  /** Dépassement du cône de l'épaule (degrés, 0 si atteignable). */
  horsCone: number
}

const PAS = 90 // échantillons sur le tour du coude

/**
 * Bras à deux segments avec une vraie épaule. Le coude peut tourner autour de l'axe
 * épaule-poignet ; on choisit sa place :
 * - `rotation` donnée : la place qui donne cette rotation du bras (interpolation sans à-coup) ;
 * - sinon `indice` : la direction indiquée, si l'épaule la permet ; sinon la place permise la
 *   plus proche (le coude ne plie jamais à l'envers).
 * `versBuste` convertit une direction du monde dans le repère miroir du buste.
 */
export function resoudreBras(
  epaule: Vector3,
  cible: Vector3,
  a: number,
  b: number,
  indice: Vector3,
  versBuste: (w: Vector3) => Vector3,
  rotation?: number,
): BrasResolu {
  const toT = cible.clone().sub(epaule)
  const len = toT.length()
  const dir = len > 1e-6 ? toT.divideScalar(len) : new Vector3(0, -1, 0)
  const dd = Math.min(Math.max(len, Math.abs(a - b) + 1e-4), a + b - 1e-4)
  const poignet = epaule.clone().addScaledVector(dir, dd)
  const x = (a * a - b * b + dd * dd) / (2 * dd)
  const h = Math.sqrt(Math.max(0, a * a - x * x))
  // base du cercle du coude (quelconque : seule la place finale compte)
  const e1 = Math.abs(dir.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)
  e1.sub(dir.clone().multiplyScalar(e1.dot(dir))).normalize()
  const e2 = new Vector3().crossVectors(dir, e1)

  const evaluer = (phi: number): BrasResolu => {
    const perp = e1.clone().multiplyScalar(Math.cos(phi)).addScaledVector(e2, Math.sin(phi))
    const coude = epaule.clone().addScaledVector(dir, x).addScaledVector(perp, h)
    const d = versBuste(coude.clone().sub(epaule)).normalize()
    const f = versBuste(poignet.clone().sub(coude)).normalize()
    let pli = f.clone().sub(d.clone().multiplyScalar(f.dot(d)))
    // bras presque tendu : l'avant-bras « plierait » du côté opposé au coude
    if (pli.lengthSq() < 0.0025) pli = versBuste(perp.clone().negate())
    pli.sub(d.clone().multiplyScalar(pli.dot(d))).normalize()
    return { coude, poignet, perp, rotation: rotationBras(d, pli), horsCone: horsCone(d) }
  }
  const [rmin, rmax] = AMPLITUDE_EPAULE.rotation
  const valide = (r: BrasResolu) => r.horsCone <= 0 && r.rotation >= rmin && r.rotation <= rmax
  const angle = (i: number) => (i / PAS) * 2 * Math.PI
  // tour complet du coude, calculé seulement si besoin (l'indication de l'auteur suffit le plus souvent)
  let tourCalcule: BrasResolu[] | undefined
  const tour = () => (tourCalcule ??= Array.from({ length: PAS }, (_, i) => evaluer(angle(i))))

  // place indiquée par l'auteur
  let p = indice.clone().sub(dir.clone().multiplyScalar(indice.dot(dir)))
  if (p.lengthSq() < 1e-8) p = e1.clone()
  const phiIndice = Math.atan2(p.dot(e2), p.dot(e1))
  const ecart = (phi: number) => Math.abs(Math.atan2(Math.sin(phi - phiIndice), Math.cos(phi - phiIndice)))

  if (rotation !== undefined) {
    // la rotation varie continûment avec la place du coude : on cherche où elle vaut `rotation`.
    // Bras très plié, plusieurs places peuvent convenir : on garde la plus proche de l'indice.
    let meilleur: { r: BrasResolu; phi: number } | undefined
    for (let i = 0; i < PAS; i++) {
      const a0 = tour()[i]
      const a1 = tour()[(i + 1) % PAS]
      if (Math.abs(a0.rotation - a1.rotation) > 90) continue // passage par ±180°
      if ((a0.rotation - rotation) * (a1.rotation - rotation) > 0) continue
      const w = a1.rotation === a0.rotation ? 0 : (rotation - a0.rotation) / (a1.rotation - a0.rotation)
      const phi = angle(i) + w * (angle(1) - angle(0))
      const r = evaluer(phi)
      const mieux =
        !meilleur ||
        r.horsCone < meilleur.r.horsCone - 1e-6 ||
        (r.horsCone <= meilleur.r.horsCone + 1e-6 && ecart(phi) < ecart(meilleur.phi))
      if (mieux) meilleur = { r, phi }
    }
    if (meilleur) return meilleur.r
    return tour().reduce((m, r) => (Math.abs(r.rotation - rotation) < Math.abs(m.rotation - rotation) ? r : m))
  }

  const voulu = evaluer(phiIndice)
  if (valide(voulu)) return voulu
  // sinon la place permise la plus proche, affinée jusqu'à la limite
  let iBest = -1
  for (let i = 0; i < PAS; i++) if (valide(tour()[i]) && (iBest < 0 || ecart(angle(i)) < ecart(angle(iBest)))) iBest = i
  if (iBest < 0) {
    // aucune place parfaitement permise (bras au bord de l'épaule) : la moins mauvaise, jamais un coude à l'envers
    const depasse = (r: BrasResolu) => r.horsCone + Math.max(0, rmin - r.rotation, r.rotation - rmax)
    return tour().reduce((m, r) => (depasse(r) < depasse(m) ? r : m))
  }
  // dichotomie entre la place permise et l'indice
  let lo = angle(iBest)
  let hi = lo + Math.atan2(Math.sin(phiIndice - lo), Math.cos(phiIndice - lo))
  for (let k = 0; k < 12; k++) {
    const mid = (lo + hi) / 2
    if (valide(evaluer(mid))) lo = mid
    else hi = mid
  }
  return evaluer(lo)
}
