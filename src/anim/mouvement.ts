import { Vector3 } from 'three'
import { bassinVoulu, decaler, lisserTronc, porterBassin, type Arrets, type BassinVoulu } from './bassin'
import { contactsActifs, ecarter, finContact, porterContacts, references, type Piste } from './contacts'
import type { MembreEntier } from './corps'
import { borner, CADENCE, courbe, doux, lisser, lisserEntreChocs } from './courbes'
import { appuisDe, mouvementPied, type Cote, type EtatPied } from './pieds'
import { coudesResolus, mirrorPose, mixPose, originalDe, tourner } from './sample'
import { FERMETURE, quatYXZ, solvePose, v } from './skeleton'
import type { ActorTrack, Clip, Contact, HandPose, Pose, Vec3 } from './types'

/*
 * Le mouvement joué, calculé à partir des poses clés :
 *
 *   1. courbes : le geste passe par les clés sans s'y arrêter ;
 *   2. appuis : pieds plantés, pivots et vrais pas (pieds.ts) ;
 *   3. bassin : porté par les jambes, là où la poussée du sol peut l'emmener (bassin.ts) ;
 *   4. contacts : frappes, blocages et saisies portent, et les membres se repoussent (contacts.ts).
 *
 * Tout est calculé une fois par clip, image par image (100 par seconde), puis relu à la demande.
 */

export interface Mouvement {
  /** Nombre d'images (100 par seconde). */
  n: number
  /** Poses jouées par chaque acteur, image par image. */
  poses: Map<string, Pose[]>
  /** Membres arrêtés par une cible (impact, blocage) : leur choc n'est pas encaissé par les pieds. */
  arretes: (acteur: string, i: number) => Arrets
}

// ---------------------------------------------------------------------------
// 1. Courbes à travers les clés
// ---------------------------------------------------------------------------

const DE_LA_MAIN = ['phalanges', 'paume', 'main', 'coude', 'avantBras', 'avantBrasMusculaire', 'avantBrasDos', 'cubitus', 'radius', 'bras', 'avantBrasPoignet', 'poignet']
const DU_PIED = ['genou', 'tibia', 'pied', 'cheville']
const partie = (nom: string) => nom.slice(0, -1)

/** Instants où un membre d'un acteur est arrêté net par ce qu'il touche. */
function chocsDe(clip: Clip, acteur: string, c: Cote, membres: string[]): number[] {
  const out: number[] = []
  for (const k of clip.contacts ?? []) {
    if (k.type === 'saisie') continue
    if (k.de.acteur === acteur && k.de.surface.endsWith(c) && membres.includes(partie(k.de.surface))) out.push(k.t)
    if (k.type === 'blocage' && k.sur.acteur === acteur && k.sur.repere.endsWith(c) && membres.includes(partie(k.sur.repere))) out.push(k.t)
  }
  return out
}

function mainsVoulues(clip: Clip, track: ActorTrack, c: Cote, n: number): HandPose[] {
  const keys = track.keys
  const h = keys.map((k) => (c === 'L' ? k.pose.handL : k.pose.handR))
  const ts = keys.map((k) => k.t)
  const chocs = chocsDe(clip, track.id, c, DE_LA_MAIN)
  const canal = (f: (x: HandPose) => number, avecChoc = true) => courbe(ts, h.map(f), avecChoc ? chocs : [])
  const pos = [0, 1, 2].map((k) => canal((x) => x.pos[k]))
  const roll = canal((x) => x.roll ?? 0)
  const poignet = canal((x) => x.poignet ?? 0, false)
  const inclinaison = canal((x) => x.inclinaison ?? 0, false)
  const hausse = canal((x) => x.epaule?.hausse ?? 0, false)
  const avance = canal((x) => x.epaule?.avance ?? 0, false)
  const fermeture = canal((x) => x.fermeture ?? FERMETURE[x.main ?? 'poing'], false)
  const coudes = keys.map((k) => coudesResolus(k.pose)[c])
  const elbow: Vec3[] = []
  const pads = h.some((x) => x.pad)
  const out: HandPose[] = []
  let i = 0
  for (let f = 0; f < n; f++) {
    const t = borner(f / CADENCE, ts[0], ts[ts.length - 1])
    while (i < keys.length - 2 && ts[i + 1] <= t) i++
    const j = Math.min(i + 1, keys.length - 1)
    const u = j === i ? 0 : borner((t - ts[i]) / (ts[j] - ts[i]), 0, 1)
    elbow.push(tourner(coudes[i], coudes[j], u))
    const m: HandPose = {
      pos: pos.map((p) => p(t)) as Vec3,
      roll: roll(t),
      poignet: poignet(t),
      inclinaison: inclinaison(t),
      epaule: { hausse: hausse(t), avance: avance(t) },
      main: u < 0.5 ? h[i].main : h[j].main,
      fermeture: fermeture(t),
    }
    if (pads) {
      const a = h[i].pad ?? h[j].pad
      const b = h[j].pad ?? h[i].pad
      if (a && b) m.pad = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u) as Vec3
    }
    out.push(m)
  }
  // le coude passe d'une place à l'autre sans changer de vitesse d'un coup
  const l = [0, 1, 2].map((k) => lisser(elbow.map((e) => e[k]), 3))
  out.forEach((m, f) => (m.elbow = [l[0][f], l[1][f], l[2][f]]))
  // la main non plus : elle accélère progressivement (sauf quand sa cible l'arrête)
  for (const k of [0, 1, 2]) {
    const p = lisserEntreChocs(out.map((m) => m.pos[k]), 2.2, chocs)
    out.forEach((m, f) => (m.pos[k] = p[f]))
  }
  return out
}

function posesVoulues(clip: Clip, track: ActorTrack, n: number): Pose[] {
  const keys = track.keys
  const ts = keys.map((k) => k.t)
  const canal = (f: (p: Pose) => number) => courbe(ts, keys.map((k) => f(k.pose)))
  const hips = [0, 1, 2].map((k) => canal((p) => p.hips.pos[k]))
  const angles = (part: 'hips' | 'chest' | 'head') => (['yaw', 'pitch', 'roll'] as const).map((a) => canal((p) => p[part]?.[a] ?? 0))
  const [ah, ac, at] = [angles('hips'), angles('chest'), angles('head')]
  const handL = mainsVoulues(clip, track, 'L', n)
  const handR = mainsVoulues(clip, track, 'R', n)
  const p0 = keys[0].pose
  return Array.from({ length: n }, (_, f) => {
    const t = f / CADENCE
    const a3 = (c: ((t: number) => number)[]) => ({ yaw: c[0](t), pitch: c[1](t), roll: c[2](t) })
    return { hips: { pos: hips.map((c) => c(t)) as Vec3, ...a3(ah) }, chest: a3(ac), head: a3(at), handL: handL[f], handR: handR[f], footL: p0.footL, footR: p0.footR }
  })
}

// ---------------------------------------------------------------------------
// Vie : on respire, et on ne tient jamais une garde figée
// ---------------------------------------------------------------------------

function vivre(poses: Pose[], phase: number) {
  poses.forEach((p, f) => {
    const t = f / CADENCE
    const souffle = Math.sin(2 * Math.PI * (0.3 * t + phase))
    const poids = Math.sin(2 * Math.PI * (0.55 * t + phase * 1.7))
    // debout et détendu, on bouge moins qu'en garde, genoux souples
    const garde = borner((0.99 - p.hips.pos[1]) / 0.09, 0.25, 1)
    decaler(p, 0.006 * poids * garde, 0.003 * souffle - 0.004 * garde * (1 + Math.sin(2 * Math.PI * (1.1 * t + phase))), 0.004 * souffle * garde)
    p.chest.pitch = (p.chest.pitch ?? 0) - 0.5 * souffle
    p.handL.pos[1] += 0.003 * souffle
    p.handR.pos[1] += 0.003 * souffle
  })
}

// ---------------------------------------------------------------------------
// Main qui passe près de son épaule
// ---------------------------------------------------------------------------

/** Le coude ne se plie pas davantage : le poignet reste à cette distance de l'épaule (m), avec une transition douce. */
const POIGNET_EPAULE = 0.163
const TRANSITION = 0.012

/** Une main qui monte au visage contourne l'épaule par l'avant, au lieu de couper à travers. */
function contournerEpaule(poses: Pose[]) {
  poses.forEach((p) => {
    const j = solvePose(p)
    const avant = new Vector3(0, 0, 1).applyQuaternion(j.qChest)
    for (const [cle, epaule] of [['handL', j.shoulderL], ['handR', j.shoulderR]] as const) {
      const o = v(p[cle].pos).sub(epaule)
      const d = o.length()
      if (d > POIGNET_EPAULE + 6 * TRANSITION) continue
      const voulu = POIGNET_EPAULE + TRANSITION * Math.log(1 + Math.exp((d - POIGNET_EPAULE) / TRANSITION))
      const b = o.dot(avant)
      const k = -b + Math.sqrt(Math.max(0, b * b + voulu * voulu - d * d))
      const { pos } = p[cle]
      p[cle] = { ...p[cle], pos: [pos[0] + avant.x * k, pos[1] + avant.y * k, pos[2] + avant.z * k] }
    }
  })
}

// ---------------------------------------------------------------------------
// Réaction de la cible après un impact
// ---------------------------------------------------------------------------

/** Profil du recul après un impact : monte en 60 ms puis s'amortit. */
export function profilRecul(dt: number): number {
  if (dt <= 0 || dt > 0.6) return 0
  const x = dt / 0.06
  return x * Math.exp(1 - x)
}

/** Sens du coup au moment de l'impact (repère de la scène). */
function sensDuCoup(p: Piste, c: Contact): Vector3 {
  const i = Math.round(c.t * CADENCE)
  const cote = c.de.surface.slice(-1) as Cote
  const nom = partie(c.de.surface)
  const point = (k: number) => {
    const j = p.corps[borner(k, 0, p.corps.length - 1)]
    if (DU_PIED.includes(nom)) return cote === 'L' ? j.kneeL : j.kneeR
    if (nom === 'coude') return cote === 'L' ? j.elbowL : j.elbowR
    return cote === 'L' ? j.wristL : j.wristR
  }
  const d = point(i).clone().sub(point(i - 3))
  return (d.lengthSq() > 1e-9 ? d.normalize() : new Vector3(0, 0, 1)).applyQuaternion(p.q)
}

function reagir(clip: Clip, pistes: Map<string, Piste>) {
  for (const c of clip.contacts ?? []) {
    const p = c.recul && pistes.get(c.recul.acteur)
    const de = pistes.get(c.de.acteur)
    if (!c.recul || !p || !de) continue
    const d = sensDuCoup(de, c).applyQuaternion(p.q.clone().invert())
    const { membre, amplitude } = c.recul
    p.poses.forEach((pose, i) => {
      const k = profilRecul(i / CADENCE - c.t) * amplitude
      if (!k) return
      if (membre === 'handL' || membre === 'handR') {
        const h = pose[membre]
        pose[membre] = { ...h, pos: [h.pos[0] + d.x * k, h.pos[1] + d.y * k, h.pos[2] + d.z * k] }
      } else {
        // la tête (ou le buste) part dans le sens du coup : en arrière, et de côté
        const part = membre === 'tete' ? pose.head! : pose.chest
        const local = d.clone().applyQuaternion(quatYXZ(pose.chest.yaw, 0, 0).invert())
        const plus = { yaw: (part.yaw ?? 0) + k * 0.7 * local.x, pitch: (part.pitch ?? 0) + k * (local.z - 0.5 * Math.max(0, local.y)), roll: (part.roll ?? 0) - k * 0.6 * local.x }
        if (membre === 'tete') pose.head = plus
        else pose.chest = plus
      }
      p.corps[i] = solvePose(pose)
    })
  }
}

// ---------------------------------------------------------------------------
// Compilation
// ---------------------------------------------------------------------------

/** Membres arrêtés par une cible (impact, blocage) ou tenus, image par image. */
function arretsDe(clip: Clip): Mouvement['arretes'] {
  // un membre arrêté par sa cible (ou tenu) : ce choc est encaissé par la cible, pas par les pieds
  const fenetres = (clip.contacts ?? []).flatMap((c) => {
    const w = { de: c.t - 0.03, a: finContact(c) + 0.03 }
    const membre = (nom: string): MembreEntier | undefined => {
      const n = partie(nom)
      const cote = nom.slice(-1) as Cote
      return DU_PIED.includes(n) ? `jambe${cote}` : DE_LA_MAIN.includes(n) || n === 'patte' ? `bras${cote}` : undefined
    }
    return [
      { acteur: c.de.acteur, membre: membre(c.de.surface), ...w },
      { acteur: c.sur.acteur, membre: membre(c.sur.repere), ...w },
    ].filter((x): x is typeof x & { membre: MembreEntier } => !!x.membre)
  })
  return (acteur, i) => {
    const t = i / CADENCE
    const out: Arrets = {}
    for (const w of fenetres) {
      if (w.acteur !== acteur) continue
      const part = 1 - doux(Math.max(w.de - t, t - w.a) / 0.05)
      if (part > 0) out[w.membre] = Math.max(out[w.membre] ?? 0, part)
    }
    return out
  }
}

const nombreImages = (clip: Clip) => Math.max(2, Math.round(clip.duree * CADENCE) + 1)

function calculer(clip: Clip): Mouvement {
  const n = nombreImages(clip)
  const arretes = arretsDe(clip)

  // être bien placé compte surtout quand on touche ou qu'on tient
  const importance = (acteur: string) => (i: number) => {
    let w = 1
    for (const c of clip.contacts ?? []) {
      if (c.de.acteur !== acteur && c.sur.acteur !== acteur) continue
      const d = Math.abs(i / CADENCE - c.t)
      if (d < 0.12) w = Math.max(w, 1 + 11 * (1 - d / 0.12))
    }
    return w
  }

  const voulus = new Map<string, BassinVoulu>()
  const acteurs = new Map<string, { track: ActorTrack; poses: Pose[]; pieds: Record<Cote, EtatPied[]> }>()
  clip.acteurs.forEach((track, rang) => {
    const poses = posesVoulues(clip, track, n)
    const appuis = appuisDe(track)
    const pieds = {
      L: mouvementPied(appuis.L, n, chocsDe(clip, track.id, 'L', DU_PIED)),
      R: mouvementPied(appuis.R, n, chocsDe(clip, track.id, 'R', DU_PIED)),
    }
    poses.forEach((p, i) => {
      p.footL = pieds.L[i].pied
      p.footR = pieds.R[i].pied
    })
    vivre(poses, rang * 0.37)
    lisserTronc(poses)
    const voulu = bassinVoulu(poses, importance(track.id))
    voulus.set(track.id, voulu)
    porterBassin(poses, pieds, voulu, (i) => arretes(track.id, i))
    contournerEpaule(poses)
    acteurs.set(track.id, { track, poses, pieds })
  })

  const pistes = new Map<string, Piste>(
    [...acteurs].map(([id, a]) => [id, { track: a.track, poses: a.poses, corps: a.poses.map(solvePose), q: quatYXZ(a.track.placement.yaw), o: v(a.track.placement.pos) }]),
  )
  const refs = references(pistes)
  const actifs = contactsActifs(clip, pistes, n, CADENCE)
  porterContacts(actifs, refs)
  if (clip.contacts?.some((c) => c.recul)) {
    reagir(clip, pistes)
    porterContacts(actifs, refs)
  }
  // les membres s'écartent, ce qui déplace les bras ; le corps se rééquilibre avec eux ; et ainsi de
  // suite, de moins en moins lissé, jusqu'à ce que tout tienne ensemble
  for (const sigma of [3, 2.5, 2, 1.5]) {
    ecarter(clip, pistes, actifs, sigma)
    for (const [id, a] of acteurs) {
      porterBassin(a.poses, a.pieds, voulus.get(id)!, (i) => arretes(id, i), 3)
      pistes.get(id)!.corps = a.poses.map(solvePose)
    }
    porterContacts(actifs, refs)
  }
  ecarter(clip, pistes, actifs, 0, 6)
  return { n, poses: new Map([...acteurs].map(([id, a]) => [id, a.poses])), arretes }
}

const cache = new WeakMap<Clip, Mouvement>()

/** Mouvement d'un clip : déjà calculé, reflété depuis le clip droitier, ou calculé maintenant. */
export function mouvement(clip: Clip): Mouvement {
  let m = cache.get(clip)
  if (m) return m
  const droitier = originalDe(clip)
  if (droitier) {
    const poses = [...mouvement(droitier).poses].map(([id, l]): [string, Pose[]] => [id, l.map(mirrorPose)])
    m = { n: nombreImages(clip), poses: new Map(poses), arretes: arretsDe(clip) }
  } else m = calculer(clip)
  cache.set(clip, m)
  return m
}

/** Le mouvement est-il déjà là (sinon le lire le calcule, ce qui prend du temps) ? */
export const mouvementPret = (clip: Clip): boolean => cache.has(originalDe(clip) ?? clip)

/** Donne à un clip un mouvement calculé ailleurs (fichier préparé, autre fil d'exécution). */
export function fixerMouvement(clip: Clip, poses: Map<string, Pose[]>) {
  const n = nombreImages(clip)
  for (const a of clip.acteurs) if (poses.get(a.id)?.length !== n) throw new Error(`mouvement incomplet : ${clip.id}, ${a.id}`)
  cache.set(clip, { n, poses, arretes: arretsDe(clip) })
}

/** Pose jouée par un acteur à l'instant `t`. */
export function poseJouee(clip: Clip, acteur: string, t: number): Pose {
  const m = mouvement(clip)
  const poses = m.poses.get(acteur)!
  const x = borner(t * CADENCE, 0, m.n - 1)
  const i = Math.min(Math.floor(x + 1e-6), m.n - 1)
  const u = x - i
  return u < 1e-6 || i >= m.n - 1 ? poses[i] : mixPose(poses[i], poses[i + 1], u)
}
