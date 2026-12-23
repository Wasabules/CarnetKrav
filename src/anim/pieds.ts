import { CADENCE, courbe, doux, geste, melange } from './courbes'
import { chevilleDepuisBalle, pointBalle } from './skeleton'
import type { ActorTrack, Appui, FootPose, Vec3 } from './types'

/*
 * Appuis : un pied est soit planté, soit en l'air. Planté, l'avant du pied ne bouge plus d'un
 * millimètre : le pied peut seulement pivoter dessus et lever le talon. Pour changer de place, il
 * fait un pas : talon qui se lève, pied qui quitte le sol, pose. Les deux pieds ne partent jamais
 * ensemble.
 */

export type Cote = 'L' | 'R'
export const COTES: Cote[] = ['L', 'R']

/** Au-dessous de cet écart entre deux appuis (m), le pied n'a pas changé de place : il reste planté. */
const MEME_PLACE = 0.03
/** Dans un pas : moment où l'avant du pied quitte le sol, et moment où il se repose. */
const DECOLLE = 0.16
const POSE = 0.97
/** Un pied tourne sur l'avant du pied : au-delà de cet angle, le talon se lève pour pivoter. */
const PIVOT_LIBRE = 6
const TALON_PIVOT = 9

export interface EtatPied {
  pied: FootPose
  /** L'avant du pied porte au sol. */
  auSol: boolean
  /** Coup de genou ou de pied : la cheville suit une cible libre. */
  libre: boolean
}

const distanceSol = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2])

interface Etape {
  t: number
  balle: Vec3
  yaw: number
  pitch: number
  cheville: Vec3
  enLair: boolean
  /** Coup de pied : pointe tendue de cet angle, le pied prolonge la jambe. */
  pointe?: number
}

/** Le pied change-t-il de place entre l'étape `i` et la suivante ? */
const faitUnPas = (E: Etape[], i: number) => i >= 0 && i + 1 < E.length && !E[i].enLair && !E[i + 1].enLair && distanceSol(E[i].balle, E[i + 1].balle) > 1e-6

/** Hauteur de talon (degrés) qu'il faut pour pivoter sur place entre l'étape `i` et la suivante. */
function talonDuPivot(E: Etape[], i: number): number {
  if (i < 0 || i + 1 >= E.length || E[i].enLair || E[i + 1].enLair || faitUnPas(E, i)) return 0
  const tourne = Math.abs(E[i + 1].yaw - E[i].yaw)
  return tourne > PIVOT_LIBRE ? TALON_PIVOT * Math.min(1, tourne / 25) : 0
}

/** Appuis d'un acteur : ceux donnés par la technique, sinon ceux de ses poses clés (un pied après l'autre). */
export function appuisDe(track: ActorTrack): Record<Cote, Appui[]> {
  const { footL, footR } = track.appuis ?? {}
  const desCles = (c: Cote): Appui[] => track.keys.map((k) => ({ t: k.t, pied: c === 'L' ? k.pose.footL : k.pose.footR }))
  const out: Record<Cote, Appui[]> = { L: footL ?? desCles('L'), R: footR ?? desCles('R') }
  if (footL || footR) return out
  // poses clés : si les deux pieds changent de place entre deux clés, celui qui est devant (dans le
  // sens du déplacement) part le premier, l'autre suit quand il est posé
  const L: Appui[] = [out.L[0]]
  const R: Appui[] = [out.R[0]]
  for (let i = 1; i < track.keys.length; i++) {
    const [l0, l1, r0, r1] = [out.L[i - 1], out.L[i], out.R[i - 1], out.R[i]]
    const bl = [pointBalle(l0.pied), pointBalle(l1.pied)]
    const br = [pointBalle(r0.pied), pointBalle(r1.pied)]
    if (distanceSol(bl[0], bl[1]) > MEME_PLACE && distanceSol(br[0], br[1]) > MEME_PLACE) {
      const dx = bl[1][0] - bl[0][0] + br[1][0] - br[0][0]
      const dz = bl[1][2] - bl[0][2] + br[1][2] - br[0][2]
      const avance = (bl[0][0] - br[0][0]) * dx + (bl[0][2] - br[0][2]) * dz
      const mi = (l0.t + l1.t) / 2
      if (avance >= 0) {
        L.push({ ...l1, t: mi })
        R.push({ ...r0, t: mi })
      } else {
        R.push({ ...r1, t: mi })
        L.push({ ...l0, t: mi })
      }
    }
    L.push(l1)
    R.push(r1)
  }
  return { L, R }
}

/** Mouvement d'un pied, image par image. `chocs` : instants où un coup de pied ou de genou porte. */
export function mouvementPied(appuis: Appui[], n: number, chocs: number[] = []): EtatPied[] {
  const E: Etape[] = []
  for (const a of appuis) {
    const e: Etape = { t: a.t, balle: pointBalle(a.pied), yaw: a.pied.yaw ?? 0, pitch: a.pied.pitch ?? 0, cheville: a.pied.pos, enLair: !!a.enLair, pointe: a.enLair ? a.pied.pointe : undefined }
    // même appui que le précédent, à quelques millimètres près : exactement la même place
    const p = E[E.length - 1]
    if (p && !p.enLair && !e.enLair && distanceSol(p.balle, e.balle) < MEME_PLACE) e.balle = p.balle
    if (!e.enLair) e.balle = [e.balle[0], 0, e.balle[2]]
    if (p && e.t - p.t < 1e-6) E.pop()
    else if (p && !p.enLair && e.enLair) {
      // avant de quitter le sol, on pousse : le talon monte, l'avant du pied reste planté
      const d = Math.min(0.12, 0.4 * (e.t - p.t))
      const pitch = Math.max(p.pitch, 28)
      const pos = chevilleDepuisBalle(p.balle, p.yaw, pitch)
      E.push({ ...p, t: p.t + d, pitch })
      // puis il monte avant d'avancer
      E.push({ ...p, t: p.t + 1.6 * d, pitch, enLair: true, cheville: [pos[0], pos[1] + 0.05, pos[2]] })
    } else if (p && p.enLair && !e.enLair) {
      // il redescend à la verticale : il se pose, il ne racle pas
      const d = Math.min(0.07, 0.3 * (e.t - p.t))
      const pos = chevilleDepuisBalle(e.balle, e.yaw, e.pitch)
      E.push({ ...e, t: e.t - d, enLair: true, pointe: undefined, cheville: [pos[0], pos[1] + 0.03, pos[2]] })
    }
    E.push(e)
  }
  const ts = E.map((e) => e.t)
  const yaw = courbe(ts, E.map((e) => e.yaw))
  const pitch = courbe(ts, E.map((e) => e.pitch))

  // parties en l'air (genou, pied) : l'avant du pied passe par ses cibles, d'un appui à l'autre
  const vols: { de: number; a: number; pos: ((t: number) => number)[]; coup?: (t: number) => { pointe: number; suit: number } }[] = []
  for (let i = 0; i < E.length; i++) {
    if (!E[i].enLair || (i > 0 && E[i - 1].enLair)) continue
    let j = i
    while (j + 1 < E.length && E[j].enLair) j++
    const de = Math.max(0, i - 1)
    const suite = E.slice(de, j + 1)
    if (suite.some((e) => e.pointe !== undefined)) {
      // coup de pied : la cheville passe par ses cibles ; le pied prend peu à peu la suite de la jambe
      const pos = suite.map((e) => (e.enLair ? e.cheville : chevilleDepuisBalle(e.balle, e.yaw, e.pitch)))
      const temps = suite.map((e) => e.t)
      const pointe = suite.find((e) => e.pointe !== undefined)!.pointe!
      const suit = courbe(temps, suite.map((e) => (e.pointe === undefined ? 0 : 1)))
      const angle = courbe(temps, suite.map((e) => e.pointe ?? pointe))
      vols.push({
        de: E[de].t,
        a: E[j].t,
        pos: [0, 1, 2].map((k) => courbe(temps, pos.map((p) => p[k]), chocs)),
        coup: (t) => ({ pointe: angle(t), suit: Math.min(1, Math.max(0, suit(t))) }),
      })
      continue
    }
    const pos = suite.map((e) => (e.enLair ? pointBalle({ pos: e.cheville, yaw: e.yaw, pitch: e.pitch }) : e.balle))
    vols.push({ de: E[de].t, a: E[j].t, pos: [0, 1, 2].map((k) => courbe(suite.map((e) => e.t), pos.map((p) => p[k]), chocs)) })
  }

  const out: EtatPied[] = []
  for (let f = 0; f < n; f++) {
    const t = f / CADENCE
    const vol = vols.find((v) => t > v.de + 1e-9 && t < v.a - 1e-9)
    if (vol) {
      const y = yaw(t)
      const p = pitch(t)
      if (vol.coup) {
        const pos = vol.pos.map((c) => c(t)) as Vec3
        // l'avant du pied ne racle pas le sol
        pos[1] += Math.max(0, -pointBalle({ pos, yaw: y, pitch: p })[1])
        out.push({ pied: { pos, yaw: y, pitch: p, ...vol.coup(t) }, auSol: false, libre: true })
        continue
      }
      // l'avant du pied ne passe pas sous le sol au décollage ni à la pose
      const b = vol.pos.map((c, k) => (k === 1 ? Math.max(0, c(t)) : c(t))) as Vec3
      out.push({ pied: { pos: chevilleDepuisBalle(b, y, p), yaw: y, pitch: p }, auSol: false, libre: true })
      continue
    }
    let i = 0
    while (i < E.length - 1 && E[i + 1].t <= t) i++
    const a = E[i]
    const b = E[Math.min(i + 1, E.length - 1)]
    const L = distanceSol(a.balle, b.balle)
    if (a === b || L < 1e-6) {
      // planté : il pivote sur l'avant du pied ; le talon se lève pour tourner
      const u = a === b ? 0 : (t - a.t) / (b.t - a.t)
      // (il est déjà levé si un pas vient de poser l'avant du pied, et le reste si un pas suit)
      const h = talonDuPivot(E, i)
      const leve = h * Math.min(faitUnPas(E, i - 1) ? 1 : doux(u / 0.25), faitUnPas(E, i + 1) ? 1 : doux((1 - u) / 0.25))
      const y = yaw(t)
      const p = Math.max(pitch(t), leve)
      out.push({ pied: { pos: chevilleDepuisBalle(a.balle, y, p), yaw: y, pitch: p }, auSol: true, libre: false })
      continue
    }
    // pas : le talon se lève, le pied quitte le sol, avance et se repose
    const u = (t - a.t) / (b.t - a.t)
    const w = (u - DECOLLE) / (POSE - DECOLLE)
    const s = geste(w)
    const x = w <= 0 || w >= 1 ? 0 : 16 * w * w * (1 - w) * (1 - w)
    const h = Math.min(0.09, 0.025 + 0.11 * L) * x
    const balle: Vec3 = [melange(a.balle[0], b.balle[0], s), h, melange(a.balle[2], b.balle[2], s)]
    const y = melange(a.yaw, b.yaw, geste((u - 0.05) / 0.9))
    // talon : il se lève pour pousser, puis redescend avant la pose
    const pousse = Math.min(24, 8 + 45 * L) * (u < 0.3 ? doux(u / 0.3) : doux((0.9 - u) / 0.6))
    const p = Math.max(melange(a.pitch, b.pitch, doux(u)), pousse, talonDuPivot(E, i + 1) * doux((u - 0.5) / 0.4), talonDuPivot(E, i - 1) * doux((0.5 - u) / 0.4))
    out.push({ pied: { pos: chevilleDepuisBalle(balle, y, p), yaw: y, pitch: p }, auSol: w <= 0 || w >= 1, libre: false })
  }
  return out
}
