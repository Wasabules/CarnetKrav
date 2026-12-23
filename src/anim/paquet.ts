import type { FootPose, FormeMain, HandPose, Pose, Vec3 } from './types'

/*
 * Mouvement calculé, rangé dans un petit paquet de nombres entiers : pour l'envoyer d'un fil
 * d'exécution à l'autre, ou le préparer à la construction du site.
 *
 * Chaque canal (une coordonnée, un angle) est arrondi, puis on ne garde que ce qui change dans sa
 * vitesse d'une image à l'autre : presque toujours de tout petits nombres.
 */

/** Finesse : 1/50 mm et 1/100 degré (les accélérations se mesurent sur ces positions). */
const LONGUEUR = 50000
const ANGLE = 100
const FORMES: FormeMain[] = ['ouverte', 'saisie', 'poing']

export interface Paquet {
  /** Version du format. */
  v: 2
  /** Par acteur : les canaux, chacun en différences secondes. */
  acteurs: Record<string, number[][]>
}

type Lire = () => number

// Une même description sert dans les deux sens : `ecrire*` ajoute des nombres, `lire*` les reprend
// dans le même ordre.
const ecrireV3 = (o: number[], p: Vec3 | undefined, k: number) => o.push(...(p ?? [0, 0, 0]).map((x) => x * k))
const lireV3 = (l: Lire, k: number): Vec3 => [l() / k, l() / k, l() / k]
/** Direction facultative : tout à zéro quand elle est absente. */
const lireDirection = (l: Lire): Vec3 | undefined => {
  const d = lireV3(l, ANGLE * 100)
  return d.some((x) => x !== 0) ? d : undefined
}

function ecrireMain(o: number[], h: HandPose) {
  ecrireV3(o, h.pos, LONGUEUR)
  o.push((h.roll ?? 0) * ANGLE, (h.poignet ?? 0) * ANGLE, (h.inclinaison ?? 0) * ANGLE)
  ecrireV3(o, h.elbow, ANGLE * 100)
  o.push((h.epaule?.hausse ?? 0) * LONGUEUR, (h.epaule?.avance ?? 0) * LONGUEUR)
  o.push((h.fermeture ?? 0) * 1000, FORMES.indexOf(h.main ?? 'poing'))
  ecrireV3(o, h.pad, ANGLE * 100)
}

function lireMain(l: Lire): HandPose {
  const h: HandPose = { pos: lireV3(l, LONGUEUR), roll: l() / ANGLE, poignet: l() / ANGLE, inclinaison: l() / ANGLE }
  h.elbow = lireDirection(l)
  h.epaule = { hausse: l() / LONGUEUR, avance: l() / LONGUEUR }
  h.fermeture = l() / 1000
  h.main = FORMES[l()]
  const pad = lireDirection(l)
  if (pad) h.pad = pad
  return h
}

function ecrirePied(o: number[], f: FootPose) {
  ecrireV3(o, f.pos, LONGUEUR)
  o.push((f.yaw ?? 0) * ANGLE, (f.pitch ?? 0) * ANGLE)
  ecrireV3(o, f.genou, ANGLE * 100)
  o.push((f.pointe ?? 0) * ANGLE, (f.suit ?? 0) * 1000)
}

function lirePied(l: Lire): FootPose {
  const f: FootPose = { pos: lireV3(l, LONGUEUR), yaw: l() / ANGLE, pitch: l() / ANGLE }
  const genou = lireDirection(l)
  if (genou) f.genou = genou
  const [pointe, suit] = [l() / ANGLE, l() / 1000]
  if (suit) Object.assign(f, { pointe, suit })
  return f
}

const ecrireAngles = (o: number[], a: { yaw?: number; pitch?: number; roll?: number } | undefined) => o.push((a?.yaw ?? 0) * ANGLE, (a?.pitch ?? 0) * ANGLE, (a?.roll ?? 0) * ANGLE)
const lireAngles = (l: Lire) => ({ yaw: l() / ANGLE, pitch: l() / ANGLE, roll: l() / ANGLE })

function nombres(p: Pose): number[] {
  const o: number[] = []
  ecrireV3(o, p.hips.pos, LONGUEUR)
  for (const a of [p.hips, p.chest, p.head]) ecrireAngles(o, a)
  for (const h of [p.handL, p.handR]) ecrireMain(o, h)
  for (const f of [p.footL, p.footR]) ecrirePied(o, f)
  return o.map(Math.round)
}

function pose(n: number[]): Pose {
  let i = 0
  const l = () => n[i++]
  return {
    hips: { pos: lireV3(l, LONGUEUR), ...lireAngles(l) },
    chest: lireAngles(l),
    head: lireAngles(l),
    handL: lireMain(l),
    handR: lireMain(l),
    footL: lirePied(l),
    footR: lirePied(l),
  }
}

export function emballer(poses: Map<string, Pose[]>): Paquet {
  const acteurs: Paquet['acteurs'] = {}
  for (const [id, liste] of poses) {
    const images = liste.map(nombres)
    acteurs[id] = images[0].map((_, k) => {
      let x = 0
      let dx = 0
      return images.map((im) => {
        const d = im[k] - x
        const dd = d - dx
        x = im[k]
        dx = d
        return dd
      })
    })
  }
  return { v: 2, acteurs }
}

export function deballer(q: Paquet): Map<string, Pose[]> {
  if (q.v !== 2) throw new Error('paquet de mouvement inconnu')
  return new Map(
    Object.entries(q.acteurs).map(([id, canaux]) => {
      const valeurs = canaux.map((c) => {
        let x = 0
        let dx = 0
        return c.map((dd) => (x += dx += dd))
      })
      return [id, canaux[0].map((_, i) => pose(valeurs.map((c) => c[i])))]
    }),
  )
}
