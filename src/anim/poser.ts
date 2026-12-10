import { Vector3 } from 'three'
import { RAYON, rayonRepere, repere, surface, type FaceAvantBras } from './corps'
import { orienterObjet } from './objets'
import { directionVersLocal, scene, versLocal } from './scene'
import { DIM, solvePose } from './skeleton'
import type { Clip, Contact, Pose, Vec3 } from './types'

/*
 * Aides d'écriture « par intention » : on dit ce qu'on veut (cette face de l'avant-bras contre
 * ce bras), le calcul trouve la rotation de l'avant-bras et la place du poignet.
 */

const R2D = 180 / Math.PI
type Cote = 'L' | 'R'

/** Angle de chaque face autour de l'avant-bras, depuis la face musculaire (sens de la rotation de l'avant-bras). */
const DECALAGE_FACE: Record<FaceAvantBras, number> = { musculaire: 0, radius: 90, dos: 180, cubitus: -90 }

/**
 * Rotation de l'avant-bras (roll, degrés) qui tourne la face voulue vers `direction` (repère de
 * l'acteur), bornée à ce que permet l'avant-bras (pronation, supination).
 */
export function rollPourFace(p: Pose, cote: Cote, direction: Vector3, face: FaceAvantBras = 'musculaire'): number {
  const main = cote === 'L' ? 'handL' : 'handR'
  const side = cote === 'L' ? 1 : -1
  const j = solvePose({ ...p, [main]: { ...p[main], roll: 0 } })
  const q = cote === 'L' ? j.qForeArmL : j.qForeArmR
  const z = new Vector3(0, 0, 1).applyQuaternion(q)
  const n0 = new Vector3(-side, 0, 0).applyQuaternion(q)
  const d = direction.clone().sub(z.clone().multiplyScalar(direction.dot(z)))
  if (d.lengthSq() < 1e-10) return p[main].roll ?? 0
  d.normalize()
  const angle = Math.atan2(n0.clone().cross(d).dot(z), n0.dot(d)) * R2D
  let roll = angle * side + DECALAGE_FACE[face]
  roll = ((((roll + 180) % 360) + 360) % 360) - 180
  return Math.max(-95, Math.min(100, roll))
}

/**
 * Décalage du poignet (repère de l'acteur) pour qu'un avant-bras orienté selon `axe` (du coude
 * vers le poignet) touche un repère avec sa face tournée vers `normale` : à utiliser avec `sur`.
 * `rayonCible` : rayon du membre touché (le repère est sur son axe).
 */
export function decalageAvantBras(axe: Vec3, normale: Vec3, rayonCible: number = RAYON.avantBras): Vec3 {
  const u = new Vector3(...axe).normalize()
  const n = new Vector3(...normale)
  n.sub(u.clone().multiplyScalar(n.dot(u))).normalize()
  // la face qui touche est prise aux 55 % de l'avant-bras depuis le coude (voir corps.ts) ; le
  // repère visé est sur l'axe du membre touché : les deux surfaces se touchent, sans se traverser
  const off = u.multiplyScalar(0.45 * DIM.foreArm).addScaledVector(n, -(RAYON.avantBras + rayonCible))
  return [off.x, off.y, off.z]
}

/**
 * Pour chaque blocage déclaré, tourne l'avant-bras qui bloque pour présenter la face voulue au
 * membre bloqué. Calcul en deux temps : scène à l'instant du contact, puis la rotation trouvée
 * est écrite dans les clés données (celles qui tiennent le blocage).
 */
export function presenterFaces(clip: Clip, demandes: { contact: Contact; face: FaceAvantBras; cles: number[] }[]): Clip {
  let out = clip
  for (const { contact, face, cles } of demandes) {
    const sc = scene(out, contact.t, { recul: false })
    const de = sc.get(contact.de.acteur)
    const sur = sc.get(contact.sur.acteur)
    if (!de || !sur) continue
    const cote = contact.de.surface.slice(-1) as Cote
    const j = de.local
    const milieu = (cote === 'L' ? j.elbowL : j.elbowR).clone().lerp(cote === 'L' ? j.wristL : j.wristR, 0.55)
    const cible = versLocal(de.track, repere(sur.monde, contact.sur.repere))
    const roll = rollPourFace(de.pose, cote, cible.sub(milieu), face)
    const main = cote === 'L' ? 'handL' : 'handR'
    out = {
      ...out,
      acteurs: out.acteurs.map((a) =>
        a.id !== contact.de.acteur
          ? a
          : { ...a, keys: a.keys.map((k) => (cles.includes(k.t) ? { ...k, pose: { ...k.pose, [main]: { ...k.pose[main], roll } } } : k)) },
      ),
    }
  }
  return out
}

/**
 * Oriente un objet tenu (bâton, couteau) aux instants `cles` d'un clip, une fois les cibles
 * résolues : utile quand la main suit un autre acteur (bras pris, enroulé), où la pose clé seule
 * ne dit pas où est la main. La rotation trouvée est écrite dans les clés.
 */
export function orienterObjetAuxCles(clip: Clip, acteur: string, main: 'handL' | 'handR', direction: Vec3, cles: number[]): Clip {
  let out = clip
  for (const t of cles) {
    const a = scene(out, t, { recul: false }).get(acteur)
    if (!a) continue
    const o = orienterObjet(a.pose, main, direction)[main]
    out = {
      ...out,
      acteurs: out.acteurs.map((x) =>
        x.id !== acteur
          ? x
          : {
              ...x,
              keys: x.keys.map((k) =>
                k.t === t ? { ...k, pose: { ...k.pose, [main]: { ...k.pose[main], roll: o.roll, poignet: o.poignet, inclinaison: o.inclinaison } } } : k,
              ),
            },
      ),
    }
  }
  return out
}

/**
 * Fait porter un contact : ajuste la cible d'une main ou d'un pied, à la clé de l'instant du
 * contact, jusqu'à ce que la surface touche le repère visé. `bouger` : l'acteur dont on déplace le
 * membre (celui qui frappe, ou celui qui est touché). La clé doit être en position absolue (sans
 * `sur`). Quelques itérations : la cinématique inverse n'est pas linéaire (un genou suit le pied
 * de moitié).
 */
export function atteindre(
  clip: Clip,
  contact: Contact,
  membre: 'handL' | 'handR' | 'footL' | 'footR',
  bouger: 'de' | 'sur' = 'de',
  options: { masque?: Vec3; iterations?: number } = {},
): Clip {
  // masque : axes (repère de l'acteur) le long desquels le membre peut bouger ; par ex. [0, 1, 1]
  // garde un pied dans l'axe de la hanche pour un coup de genou, au lieu de croiser la jambe
  const masque = options.masque ?? [1, 1, 1]
  const iterations = options.iterations ?? 12
  const qui = bouger === 'de' ? contact.de.acteur : contact.sur.acteur
  // écart (repère du monde) entre la surface et la cible, et le repère de l'acteur qu'on bouge
  const mesurer = (c: Clip) => {
    const sc = scene(c, contact.t, { recul: false })
    const de = sc.get(contact.de.acteur)
    const sur = sc.get(contact.sur.acteur)
    if (!de || !sur) return undefined
    const s = surface(de.monde, contact.de.surface)
    const cible = repere(sur.monde, contact.sur.repere)
    // repère sur l'axe d'un membre : on vise sa peau, du côté de la surface qui arrive
    const versSurface = s.point.clone().sub(cible)
    const r = rayonRepere(contact.sur.repere)
    if (r > 0 && versSurface.lengthSq() > 1e-10) cible.addScaledVector(versSurface.clone().normalize(), r)
    return { ecart: cible.sub(s.point), track: sc.get(qui)!.track }
  }
  // contact tenu (saisie, bras serré) : les clés suivantes qui gardent le même membre au même
  // endroit bougent avec lui, sinon le contact serait lâché à la clé d'après
  const acteur = clip.acteurs.find((a) => a.id === qui)
  const depart = acteur?.keys.find((k) => Math.abs(k.t - contact.t) < 1e-6)?.pose[membre].pos
  const fin = contact.jusqua ?? contact.t
  const concernee = (k: { t: number; pose: Pose }) =>
    Math.abs(k.t - contact.t) < 1e-6 ||
    (depart !== undefined && k.t > contact.t && k.t <= fin + 1e-6 && k.pose[membre].pos.every((x, i) => x === depart[i]))
  const deplacer = (c: Clip, d: Vector3): Clip => ({
    ...c,
    acteurs: c.acteurs.map((a) =>
      a.id !== qui
        ? a
        : {
            ...a,
            keys: a.keys.map((k, i) => {
              if (!concernee(acteur!.keys[i] ?? k)) return k
              const m = k.pose[membre]
              const pos: Vec3 = [m.pos[0] + d.x, m.pos[1] + d.y, m.pos[2] + d.z]
              return { ...k, pose: { ...k.pose, [membre]: { ...m, pos } } }
            }),
          },
    ),
  })
  let out = clip
  let m = mesurer(out)
  for (let i = 0; m && i < iterations && m.ecart.length() >= 0.003; i++) {
    const pas = directionVersLocal(m.track, bouger === 'sur' ? m.ecart.clone().negate() : m.ecart).multiply(new Vector3(...masque))
    // la cinématique inverse n'est pas linéaire : on raccourcit le pas tant que l'écart ne diminue pas
    let accepte = false
    for (let k = 1; k >= 1 / 16 && !accepte; k /= 2) {
      const essai = deplacer(out, pas.clone().multiplyScalar(k))
      const n = mesurer(essai)
      if (n && n.ecart.length() < m.ecart.length()) {
        out = essai
        m = n
        accepte = true
      }
    }
    if (!accepte) break
  }
  return out
}

/**
 * La face de l'avant-bras (musculaire, dos, cubitus, radius) la plus proche d'un repère de
 * l'autre acteur à l'instant `t` : pour déclarer le contact d'un bras serré ou enroulé, dont la
 * face qui touche dépend de la rotation de l'avant-bras.
 */
export function faceVers(clip: Clip, t: number, de: { acteur: string; cote: 'L' | 'R' }, sur: { acteur: string; repere: string }): string {
  const sc = scene(clip, t, { recul: false })
  const cible = repere(sc.get(sur.acteur)!.monde, sur.repere)
  const faces = ['avantBrasMusculaire', 'avantBrasDos', 'cubitus', 'radius'].map((f) => f + de.cote)
  const d = (f: string) => surface(sc.get(de.acteur)!.monde, f).point.distanceTo(cible)
  return faces.reduce((m, f) => (d(f) < d(m) ? f : m))
}

/** Position d'un repère d'un acteur, à l'instant `t`, dans le repère d'un autre acteur (pour viser sans `sur`). */
export function repereVu(clip: Clip, acteur: string, nom: string, t: number, depuis: string): Vec3 {
  const sc = scene(clip, t, { recul: false })
  const p = versLocal(sc.get(depuis)!.track, repere(sc.get(acteur)!.monde, nom))
  return [p.x, p.y, p.z]
}
