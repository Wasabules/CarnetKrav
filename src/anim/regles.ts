import { Vector3 } from 'three'
import { bilanAppui } from './bilan'
import { ecart } from './collisions'
import { capsules, faceAvantBras, RAYON, repere, type FaceAvantBras } from './corps'
import type { Scene } from './scene'
import { analyseContacts } from './scene'
import { solvePose, type Joints } from './skeleton'
import type { Clip, Contact, Pose } from './types'

/*
 * Points clés vérifiés par le moteur. Chaque règle dit ce qu'on enseigne (« menton rentré »,
 * « pied arrière pivoté », « bloquer avec la face musculaire de l'avant-bras ») et le contrôle
 * géométrique correspondant. Elles s'affichent pendant la lecture (vert = respectée) et
 * tournent dans les tests : une animation qui contredit un point clé ne passe pas.
 */

export interface ResultatRegle {
  ok: boolean
  detail?: string
}

export interface ContexteRegle {
  clip: Clip
  t: number
  scene: (t: number) => Scene
}

export interface Regle {
  id: string
  texte: string
  /** Fenêtre de temps (s) pendant laquelle la règle doit être respectée. */
  de: number
  a: number
  verifier: (c: ContexteRegle) => ResultatRegle
  /**
   * Règle liée à un contact : dans un enchaînement, le contact est décalé et renommé,
   * et la règle est reconstruite pour le nouveau contact.
   */
  contact?: { contact: Contact; refaire: (c: Contact) => Regle }
}

type Cote = 'L' | 'R'

/** Écart admis pour un contact déclaré sans tolérance (m). */
export const TOLERANCE_CONTACT = 0.012

const acteur = (c: ContexteRegle, id: string, t = c.t) => {
  const a = c.scene(t).get(id)
  if (!a) throw new Error(`Acteur inconnu : ${id}`)
  return a
}

const fmt = (n: number, unite = '°') => `${Math.round(n)}${unite}`

export function regle(id: string, texte: string, de: number, a: number, verifier: Regle['verifier']): Regle {
  return { id, texte, de, a, verifier }
}

export const mentonRentre = (qui: string, de: number, a: number): Regle =>
  regle(`menton-${qui}`, 'Menton rentré', de, a, (c) => {
    const p = acteur(c, qui).pose.head?.pitch ?? 0
    return { ok: p >= 4, detail: `tête inclinée de ${fmt(p)}` }
  })

/** Position du poignet par rapport à la tête, dans le repère du buste (ne dépend pas de la rotation du corps). */
function mainParRapportALaTete(j: Joints, cote: Cote): Vector3 {
  return (cote === 'L' ? j.wristL : j.wristR).clone().sub(j.head).applyQuaternion(j.qChest.clone().invert())
}

/**
 * La main reste à sa place de garde (celle réglée par l'élève : poitrine, épaules ou visage),
 * à `tolerance` près, pendant que l'autre main frappe.
 */
export const mainEnGarde = (qui: string, cote: Cote, garde: Pose, de: number, a: number, texte: string, tolerance = 0.15): Regle => {
  const ref = mainParRapportALaTete(solvePose(garde), cote)
  return regle(`garde-${qui}-${cote}`, texte, de, a, (c) => {
    const d = mainParRapportALaTete(acteur(c, qui).local, cote).distanceTo(ref)
    return { ok: d <= tolerance, detail: `poing à ${fmt(d * 100, ' cm')} de sa place en garde` }
  })
}

/** Jour (m) entre la main et la tête : 0 quand elle est collée au visage. */
function jourMainTete(j: Joints, cote: Cote): number {
  const caps = capsules(j)
  const tete = caps.find((x) => x.id === 'tete')!
  return Math.min(...caps.filter((x) => x.id === `main${cote}`).map((x) => ecart(x, tete)))
}

/**
 * La main qui ne frappe pas protège la tête : collée au visage, coude bas ; ou « coiffée », glissée
 * derrière l'oreille, avant-bras contre la joue et coude vers l'avant.
 */
export const mainProtege = (qui: string, cote: Cote, coiffee: boolean, de: number, a: number): Regle =>
  regle(
    `protection-${qui}-${cote}`,
    coiffee ? 'Main opposée coiffée : l’avant-bras couvre l’oreille et la joue' : 'Main opposée collée au visage, coude bas',
    de,
    a,
    (c) => {
      const j = acteur(c, qui).local
      const [coude, poignet] = cote === 'L' ? [j.elbowL, j.wristL] : [j.elbowR, j.wristR]
      const versTete = (p: Vector3) => p.clone().sub(j.head).applyQuaternion(j.qHead.clone().invert())
      const e = versTete(coude)
      if (coiffee) {
        const o = distancePointSegment(repere(j, `oreille${cote}`), coude, poignet)
        return { ok: o <= 0.075 && e.z > 0.03 && e.y > -0.2, detail: `avant-bras à ${fmt(Math.max(0, o - RAYON.avantBras[1]) * 100, ' cm')} de l’oreille` }
      }
      const jour = jourMainTete(j, cote)
      return { ok: jour <= 0.035 && versTete(poignet).y > -0.16 && e.y < -0.12, detail: `à ${fmt(Math.max(0, jour) * 100, ' cm')} du visage` }
    },
  )

export const talonLeve = (qui: string, cote: Cote, min: number, de: number, a: number, texte: string): Regle =>
  regle(`talon-${qui}-${cote}`, texte, de, a, (c) => {
    const p = acteur(c, qui).pose[cote === 'L' ? 'footL' : 'footR'].pitch ?? 0
    return { ok: p >= min, detail: `talon levé de ${fmt(p)}` }
  })

/**
 * Le pied a pivoté d'au moins `min` degrés par rapport à son orientation en garde (`yawGarde`) :
 * pivot sur l'avant du pied, quelle que soit la position de départ.
 */
export const pivotPied = (qui: string, cote: Cote, min: number, yawGarde: number, de: number, a: number, texte: string): Regle =>
  regle(`pivot-${qui}-${cote}`, texte, de, a, (c) => {
    const d = Math.abs((acteur(c, qui).pose[cote === 'L' ? 'footL' : 'footR'].yaw ?? 0) - yawGarde)
    return { ok: d >= min, detail: `pivot de ${fmt(d)} par rapport à la garde` }
  })

/** Les hanches ont tourné d'au moins `min` degrés par rapport à la garde (`yawGarde`). */
export const rotationHanches = (qui: string, min: number, yawGarde: number, de: number, a: number, texte: string): Regle =>
  regle(`hanches-${qui}`, texte, de, a, (c) => {
    const d = Math.abs((acteur(c, qui).pose.hips.yaw ?? 0) - yawGarde)
    return { ok: d >= min, detail: `rotation de ${fmt(d)} par rapport à la garde` }
  })

export const coudeAHauteurDuPoing = (qui: string, cote: Cote, de: number, a: number): Regle =>
  regle(`coude-hauteur-${qui}-${cote}`, 'Coude à hauteur du poing', de, a, (c) => {
    const j = acteur(c, qui).local
    const d = Math.abs((cote === 'L' ? j.elbowL.y - j.wristL.y : j.elbowR.y - j.wristR.y))
    return { ok: d <= 0.09, detail: `écart de ${fmt(d * 100, ' cm')}` }
  })

export const coudeSousLePoing = (qui: string, cote: Cote, de: number, a: number): Regle =>
  regle(`coude-sous-${qui}-${cote}`, 'Coude sous le poing', de, a, (c) => {
    const j = acteur(c, qui).local
    const [e, w] = cote === 'L' ? [j.elbowL, j.wristL] : [j.elbowR, j.wristR]
    const ecart = Math.hypot(e.x - w.x, e.z - w.z)
    return { ok: e.y < w.y - 0.1 && ecart < 0.15, detail: `coude ${fmt((w.y - e.y) * 100, ' cm')} sous le poing` }
  })

/** Les côtés sont dits par rapport aux pieds : les textes restent justes en garde inversée. */
export type Direction = 'avant' | 'arriere' | 'coteAvant' | 'coteArriere'

const PREMIER_PIED: Record<Direction, string> = {
  avant: 'Pour avancer, le pied avant part le premier',
  arriere: 'Pour reculer, le pied arrière part le premier',
  coteAvant: 'Pas de côté vers le pied avant : c’est lui qui part le premier',
  coteArriere: 'Pas de côté vers le pied arrière : c’est lui qui part le premier',
}

/**
 * Déplacement : le pied du côté où l'on va part le premier (avancer = pied avant, reculer = pied
 * arrière), l'autre suit sans croiser ni toucher. Mesuré sur tout le mouvement déjà joué depuis `depuis`.
 */
export const premierPied = (qui: string, cote: Cote, de: number, a: number, depuis = 0, vers: Direction = cote === 'L' ? 'avant' : 'arriere'): Regle => {
  return regle(`premier-pied-${vers}-${qui}`, PREMIER_PIED[vers], de, a, (c) => {
    const debut: Partial<Record<Cote, number>> = {}
    let ecartMin = Infinity
    const ref = acteur(c, qui, depuis).monde
    for (let t = depuis; t <= de + 1e-9; t += 0.02) {
      const j = acteur(c, qui, t).monde
      for (const [k, p, p0] of [['L', j.balleL, ref.balleL], ['R', j.balleR, ref.balleR]] as const)
        if (debut[k] === undefined && Math.hypot(p.x - p0.x, p.z - p0.z) > 0.02) debut[k] = t
      ecartMin = Math.min(ecartMin, Math.hypot(j.balleL.x - j.balleR.x, j.balleL.z - j.balleR.z))
    }
    const autre: Cote = cote === 'L' ? 'R' : 'L'
    const mien = debut[cote] ?? Infinity
    const sien = debut[autre] ?? Infinity
    return { ok: mien < sien && ecartMin > 0.18, detail: Number.isFinite(sien) ? `${fmt((sien - mien) * 1000, ' ms')} avant l’autre` : 'l’autre est déjà en place' }
  })
}

/** Le corps est porté par ses pieds : la poussée du sol tombe dans les appuis, même en mouvement. */
export const enEquilibre = (qui: string, de: number, a: number, marge = 0.03): Regle =>
  regle(`equilibre-${qui}`, 'En équilibre : le poids reste porté par les pieds', de, a, (c) => {
    const b = bilanAppui(c.clip, qui, c.t, c.scene)
    return { ok: b.dehors <= marge, detail: `poussée à ${fmt(b.dehors * 100, ' cm')} des pieds` }
  })

/** Pendant le contact, le volume `volume` de l'acteur reste à distance d'un repère (ex. bâton loin de la tête). */
export const resteLoin = (id: string, texte: string, de: number, a: number, mesure: (c: ContexteRegle) => number, min: number): Regle =>
  regle(id, texte, de, a, (c) => {
    const d = mesure(c)
    return { ok: d >= min, detail: `à ${fmt(d * 100, ' cm')}` }
  })

const NOMS_FACES: Record<FaceAvantBras, string> = {
  musculaire: 'face musculaire (côté paume)',
  dos: 'dos de l’avant-bras',
  cubitus: 'arête du cubitus (os)',
  radius: 'arête du radius (os)',
}

/**
 * Blocage : la face de l'avant-bras tournée vers le bras (ou l'objet) qui arrive est bien celle
 * attendue. Avec « musculaire », ce sont les muscles qui encaissent, pas l'arête de l'os.
 */
export const faceDeBlocage = (contact: Contact, attendue: FaceAvantBras, texte: string): Regle => ({
  // vérifiée au moment du choc, pas pendant l'éventuel maintien qui suit
  ...regle(`face-${contact.id}`, texte, contact.t - 0.02, contact.t + 0.02, (c) => {
    const def = acteur(c, contact.de.acteur)
    const att = acteur(c, contact.sur.acteur)
    const cote = contact.de.surface.slice(-1) as Cote
    const milieu = (cote === 'L' ? def.monde.elbowL : def.monde.elbowR).clone().lerp(cote === 'L' ? def.monde.wristL : def.monde.wristR, 0.55)
    const versAttaque = repere(att.monde, contact.sur.repere).sub(milieu)
    const face = faceAvantBras(def.monde, cote, versAttaque)
    return { ok: face === attendue, detail: NOMS_FACES[face] }
  }),
  contact: { contact, refaire: (n) => faceDeBlocage(n, attendue, texte) },
})

/** Le contact prévu a bien lieu : la surface touche la cible (à la tolérance près). */
export const contactAtteint = (contact: Contact, texte: string): Regle => ({
  ...regle(`contact-${contact.id}`, texte, contact.t, contact.t + 0.01, (c) => {
    const info = analyseContacts(c.clip).get(contact.id)
    if (!info) return { ok: false, detail: 'contact introuvable' }
    return { ok: info.ecart <= (contact.tolerance ?? TOLERANCE_CONTACT), detail: `écart ${fmt(info.ecart * 100, ' cm')}` }
  }),
  contact: { contact, refaire: (n) => contactAtteint(n, texte) },
})

/** Distance minimale entre un point et un segment, utile pour les trajectoires d'armes. */
export function distancePointSegment(p: Vector3, a: Vector3, b: Vector3): number {
  const ab = b.clone().sub(a)
  const u = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / Math.max(1e-12, ab.lengthSq())))
  return a.clone().addScaledVector(ab, u).distanceTo(p)
}

/** État d'une règle à l'instant `t` : hors de sa fenêtre, elle n'est pas évaluée. */
export function etatRegle(r: Regle, clip: Clip, scene: (t: number) => Scene, t: number): ResultatRegle | undefined {
  if (t < r.de - 1e-6 || t > r.a + 1e-6) return undefined
  return r.verifier({ clip, t, scene })
}
