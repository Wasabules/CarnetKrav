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

/** Flexion maximale du coude (degrés) : au-delà, l'avant-bras bute contre le bras. */
export const FLEXION_COUDE_MAX = 150
/** Bras le plus tendu (degrés) : on ne verrouille pas le coude, ni en frappant ni en bloquant. */
export const FLEXION_COUDE_MIN = 6
/** Pas de recherche d'une place permise pour le coude (degrés, autour du bras). */
const PAS = 4

/**
 * Rotation et dépassement du cône pour une place du coude, en nombres (cette fonction est appelée
 * des centaines de milliers de fois par clip). `d` : direction du bras, `f` : de l'avant-bras,
 * `p` : direction où sort le coude ; repère miroir du buste, vecteurs unitaires.
 */
function mesurerCoude(dx: number, dy: number, dz: number, fx: number, fy: number, fz: number, px: number, py: number, pz: number) {
  // où part l'avant-bras, perpendiculairement au bras
  let k = fx * dx + fy * dy + fz * dz
  let ax = fx - k * dx
  let ay = fy - k * dy
  let az = fz - k * dz
  if (ax * ax + ay * ay + az * az < 0.0025) {
    // bras presque tendu : l'avant-bras « plierait » du côté opposé au coude
    k = -(px * dx + py * dy + pz * dz)
    ax = -px - k * dx
    ay = -py - k * dy
    az = -pz - k * dz
  }
  // avant-bras à rotation nulle : AVANT_REPOS amené par le plus court chemin de REPOS à d
  const wx = REPOS.y * dz - REPOS.z * dy
  const wy = REPOS.z * dx - REPOS.x * dz
  const wz = REPOS.x * dy - REPOS.y * dx
  const c = 1 / Math.max(1e-6, 1 + REPOS.x * dx + REPOS.y * dy + REPOS.z * dz)
  const { x: vx, y: vy, z: vz } = AVANT_REPOS
  const ux = wy * vz - wz * vy
  const uy = wz * vx - wx * vz
  const uz = wx * vy - wy * vx
  const nx = vx + ux + (wy * uz - wz * uy) * c
  const ny = vy + uy + (wz * ux - wx * uz) * c
  const nz = vz + uz + (wx * uy - wy * ux) * c
  const s = (ny * az - nz * ay) * dx + (nz * ax - nx * az) * dy + (nx * ay - ny * ax) * dz
  const rotation = -Math.atan2(s, nx * ax + ny * ay + nz * az) * R2D

  const derriere = Math.asin(borne(-dz)) * R2D - (45 - 30 * dy)
  const h = Math.hypot(dx, dz)
  // près de la verticale, la direction horizontale ne veut plus rien dire : on l'estompe
  const travers = dz >= 0 ? (Math.atan2(dz, dx) * R2D - AMPLITUDE_EPAULE.travers) * Math.max(0, Math.min(1, (h - 0.2) / 0.3)) : 0
  const dosOppose = dz < -0.1 && dx < -0.2 ? (Math.asin(borne(-dx)) - Math.asin(0.2)) * R2D : 0
  return { rotation, cone: Math.max(0, derriere, travers, dosOppose) }
}

/**
 * Bras à deux segments avec une vraie épaule. Le coude peut tourner autour de l'axe
 * épaule-poignet ; on prend la direction indiquée (`indice`) si l'épaule la permet, sinon la place
 * permise la plus proche (le coude ne plie jamais à l'envers).
 * `versBuste` convertit une direction du monde dans le repère miroir du buste.
 */
export function resoudreBras(
  epaule: Vector3,
  cible: Vector3,
  a: number,
  b: number,
  indice: Vector3,
  versBuste: (w: Vector3) => Vector3,
): BrasResolu {
  const toT = cible.clone().sub(epaule)
  const len = toT.length()
  const dir = len > 1e-6 ? toT.divideScalar(len) : new Vector3(0, -1, 0)
  const allonge = (flexion: number) => Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(flexion * D2R))
  const dd = Math.min(Math.max(len, allonge(FLEXION_COUDE_MAX)), allonge(FLEXION_COUDE_MIN))
  const poignet = epaule.clone().addScaledVector(dir, dd)
  const x = (a * a - b * b + dd * dd) / (2 * dd)
  const h = Math.sqrt(Math.max(0, a * a - x * x))

  // e1 : direction indiquée par l'auteur, e2 complète la base du cercle du coude
  const e1 = indice.clone().sub(dir.clone().multiplyScalar(indice.dot(dir)))
  if (e1.lengthSq() < 1e-8) e1.set(0, 1, 0).sub(dir.clone().multiplyScalar(dir.y))
  if (e1.lengthSq() < 1e-8) e1.set(1, 0, 0).sub(dir.clone().multiplyScalar(dir.x))
  e1.normalize()
  const e2 = new Vector3().crossVectors(dir, e1)

  const D = versBuste(dir)
  const E1 = versBuste(e1)
  const E2 = versBuste(e2)
  const mesurer = (phi: number) => {
    const c = Math.cos(phi)
    const s = Math.sin(phi)
    const px = E1.x * c + E2.x * s
    const py = E1.y * c + E2.y * s
    const pz = E1.z * c + E2.z * s
    const [u, w, g] = [x / a, h / a, (dd - x) / b]
    const q = h / b
    return mesurerCoude(D.x * u + px * w, D.y * u + py * w, D.z * u + pz * w, D.x * g - px * q, D.y * g - py * q, D.z * g - pz * q, px, py, pz)
  }
  const [rmin, rmax] = AMPLITUDE_EPAULE.rotation
  const depasse = (m: { rotation: number; cone: number }) => m.cone + Math.max(0, rmin - m.rotation, m.rotation - rmax)

  const finir = (phi: number): BrasResolu => {
    const m = mesurer(phi)
    const perp = e1.clone().multiplyScalar(Math.cos(phi)).addScaledVector(e2, Math.sin(phi))
    const coude = epaule.clone().addScaledVector(dir, x).addScaledVector(perp, h)
    return { coude, poignet, perp, rotation: m.rotation, horsCone: m.cone }
  }

  let pire = depasse(mesurer(0))
  if (pire <= 0) return finir(0)
  // sinon on s'écarte pas à pas de l'indication, des deux côtés, jusqu'à une place permise
  let meilleur = 0
  for (let k = 1; k <= 180 / PAS; k++) {
    for (const sens of [1, -1]) {
      const phi = sens * k * PAS * D2R
      const e = depasse(mesurer(phi))
      if (e <= 0) {
        // affinée jusqu'à la limite
        let lo = phi
        let hi = sens * (k - 1) * PAS * D2R
        for (let i = 0; i < 9; i++) {
          const mid = (lo + hi) / 2
          if (depasse(mesurer(mid)) <= 0) lo = mid
          else hi = mid
        }
        return finir(lo)
      }
      if (e < pire) {
        pire = e
        meilleur = phi
      }
    }
  }
  // aucune place parfaitement permise (bras au bord de l'épaule) : la moins mauvaise, jamais un coude à l'envers
  return finir(meilleur)
}
