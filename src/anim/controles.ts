import { Vector3 } from 'three'
import { pivotDuPied } from './bassin'
import { bilanAppui } from './bilan'
import { collisions } from './collisions'
import { finContact } from './contacts'
import { basDuPied, cote, HAUTEUR_APPUI, horsLimites } from './corps'
import { PAS } from './courbes'
import { etatsObjets } from './objets'
import { TOLERANCE_CONTACT } from './regles'
import { mesurerContact, scene, type Scene } from './scene'
import { TALON_PIED, v, type Joints } from './skeleton'
import type { Clip, Contact } from './types'

/*
 * Contrôle complet d'un clip, utilisé par les tests et par l'atelier. Il ne regarde pas les poses
 * clés mais le mouvement joué, sur toute sa durée : articulations dans leurs plages, pieds plantés
 * qui ne glissent pas, corps que ses appuis peuvent porter, aucun volume qui en traverse un autre,
 * contacts qui portent vraiment, vitesses humaines, points clés respectés.
 */

export type TypeProbleme = 'limite' | 'sol' | 'glissement' | 'appui' | 'equilibre' | 'collision' | 'contact' | 'portee' | 'regle' | 'vitesse'

/**
 * Vitesses maximales plausibles (m/s). Un direct de boxeur dépasse rarement 10 m/s au poing, un
 * coup de pied 15 m/s au pied ; au-delà, c'est une articulation qui saute (coude qui bascule…).
 */
export const VITESSE_MAX: Record<string, number> = {
  wristL: 12,
  wristR: 12,
  elbowL: 11,
  elbowR: 11,
  ankleL: 12,
  ankleR: 12,
  kneeL: 9,
  kneeR: 9,
  hips: 2.5,
  head: 4,
}
/**
 * Extension du coude la plus rapide admise (degrés/s) : au-delà, le bras claque au lieu de se tendre.
 * Mesuré sur des directs de boxeurs professionnels : 33 rad/s, et jusqu'à 41 rad/s dans les autres
 * études citées (repositorio.comillas.edu, « Peak joint angular velocities of the straight punch »).
 */
export const EXTENSION_COUDE_MAX = 2360
/** Bout d'un bâton ou d'une lame : un coup de bâton à une main reste sous ~30 m/s. */
export const VITESSE_MAX_OBJET = 30
/** Un objet rapide est suivi sur tout son trajet : on intercale des instants dès qu'il bouge de plus de 4 cm. */
const BALAYAGE = 0.04

/** Pied posé : glissement admis entre la pose et le lever (m), et vitesse admise du talon qui frotte (m/s). */
export const GLISSEMENT_MAX = 0.005
const FROTTEMENT_TALON = 0.25
/** Le point de poussée du sol peut sortir des pieds de cette distance (m) avant qu'on parle de déséquilibre. */
export const DESEQUILIBRE_MAX = 0.03
/** Adhérence d'une semelle sur un tapis : au-delà, le pied partirait. */
export const ADHERENCE = 0.9

function flexionCoude(j: Joints, c: 'L' | 'R'): number {
  const s = cote(j, c)
  return (s.coude.clone().sub(s.epaule).angleTo(s.poignet.clone().sub(s.coude)) * 180) / Math.PI
}

export interface Probleme {
  type: TypeProbleme
  /** Identifie le problème (un même problème sur plusieurs instants est regroupé). */
  cle: string
  detail: string
  de: number
  a: number
  /** Valeur la plus mauvaise rencontrée (dans l'unité du contrôle). */
  pire: number
}

const cm = (x: number) => (x * 100).toFixed(1)

export function controlerClip(clip: Clip, options: { pas?: number; regles?: boolean } = {}): Probleme[] {
  const pas = options.pas ?? PAS
  const trouves = new Map<string, Probleme>()
  const noter = (type: TypeProbleme, cle: string, t: number, pire: number, detail: () => string) => {
    const k = `${type}:${cle}`
    const p = trouves.get(k)
    if (!p) trouves.set(k, { type, cle, detail: detail(), de: t, a: t, pire })
    else {
      p.a = t
      if (Math.abs(pire) > Math.abs(p.pire)) {
        p.pire = pire
        p.detail = detail()
      }
    }
  }
  const cache = new Map<number, Scene>()
  const sceneA = (t: number) => {
    const k = Math.round(t * 1e4) / 1e4
    let sc = cache.get(k)
    if (!sc) cache.set(k, (sc = scene(clip, k)))
    return sc
  }

  const collisionsA = (t: number) => {
    const sc = sceneA(t)
    for (const c of collisions(clip, sc, t))
      noter('collision', `${c.a.acteur}:${c.a.volume}|${c.b.acteur}:${c.b.volume}`, t, c.enfoncement, () => `${c.a.acteur}.${c.a.volume} dans ${c.b.acteur}.${c.b.volume} (${cm(c.enfoncement)} cm)`)
  }
  const pointes = (t: number) => etatsObjets(clip.objets, sceneA(t), t).map((o) => ({ id: o.objet.id, p: o.pointe as Vector3 }))

  // pied posé : où il l'a été, pour mesurer tout glissement jusqu'à ce qu'il se lève
  const poses = new Map<string, Vector3>()

  const n = Math.max(1, Math.round(clip.duree / pas))
  let prec: { t: number; sc: Scene } | undefined
  for (let i = 0; i <= n; i++) {
    const t = Math.round(((clip.duree * i) / n) * 1e4) / 1e4
    const sc = sceneA(t)
    for (const [id, a] of sc) {
      const qui = a.track.label
      for (const h of horsLimites(a.pose, a.local)) noter('limite', `${id}:${h.split(' ')[0]}`, t, 1, () => `${qui} : ${h}`)
      // main ou pied que le bras ou la jambe n'atteint pas
      for (const [m, art] of [['handL', 'wristL'], ['handR', 'wristR'], ['footL', 'ankleL'], ['footR', 'ankleR']] as const) {
        const d = v(a.pose[m].pos).distanceTo(a.local[art])
        if (d > 0.015) noter('portee', `${id}:${m}`, t, d, () => `${qui} : ${m} à ${cm(d)} cm de sa cible (membre trop court)`)
      }
      let leves = 0
      for (const c of ['L', 'R'] as const) {
        const bas = basDuPied(a.local, c)
        if (bas < -0.006) noter('sol', `${id}:${c}`, t, bas, () => `${qui} : pied ${c} ${cm(-bas)} cm sous le sol`)
        const balle = pivotDuPied(a.local, c)
        const cle = `${id}:${c}`
        if (bas > HAUTEUR_APPUI) leves++
        if (balle.y < 0.004) {
          const pose = poses.get(cle)
          if (!pose) poses.set(cle, balle)
          else {
            const g = Math.hypot(balle.x - pose.x, balle.z - pose.z)
            if (g > GLISSEMENT_MAX) noter('glissement', cle, t, g, () => `${qui} : le pied ${c} posé glisse de ${cm(g)} cm`)
          }
        } else poses.delete(cle)
        // le talon ne traîne pas par terre quand le pied pivote
        const avant = prec?.sc.get(id)
        if (avant && prec) {
          const talon = (j: Joints) => {
            const s = cote(j, c)
            return s.cheville.clone().add(v(TALON_PIED).applyQuaternion(s.qPied))
          }
          const h0 = talon(avant.local)
          const h1 = talon(a.local)
          const vit = Math.hypot(h1.x - h0.x, h1.z - h0.z) / (t - prec.t)
          if (h0.y < 0.003 && h1.y < 0.003 && vit > FROTTEMENT_TALON) noter('glissement', `${cle}:talon`, t, vit, () => `${qui} : talon ${c} traîné au sol à ${vit.toFixed(2)} m/s`)
        }
      }
      if (leves === 2) noter('appui', id, t, 1, () => `${qui} : les deux pieds en l’air`)
      const b = bilanAppui(clip, id, t, sceneA)
      if (leves < 2 && b.dehors > DESEQUILIBRE_MAX)
        noter('equilibre', id, t, b.dehors, () => `${qui} : en déséquilibre, le sol devrait pousser ${cm(b.dehors)} cm à côté des pieds`)
      if (b.frottement > ADHERENCE) noter('appui', `${id}:adherence`, t, b.frottement, () => `${qui} : les pieds partiraient (adhérence ${b.frottement.toFixed(2)})`)
      if (b.charge < 0.2) noter('appui', `${id}:charge`, t, 1 - b.charge, () => `${qui} : le corps décolle (${Math.round(b.charge * 100)} % du poids)`)
    }
    collisionsA(t)
    if (prec) {
      const dt = t - prec.t
      // vitesses : une articulation qui saute trahit un coude qui bascule ou une clé mal placée
      for (const [id, a] of sc) {
        const avant = prec.sc.get(id)
        if (!avant) continue
        for (const [art, max] of Object.entries(VITESSE_MAX)) {
          const vit = (a.monde[art as keyof Joints] as Vector3).distanceTo(avant.monde[art as keyof Joints] as Vector3) / dt
          if (vit > max) noter('vitesse', `${id}:${art}`, t, vit, () => `${a.track.label} : ${art} à ${vit.toFixed(1)} m/s (max ${max})`)
        }
        for (const c of ['L', 'R'] as const) {
          const vit = (flexionCoude(avant.monde, c) - flexionCoude(a.monde, c)) / dt
          if (vit > EXTENSION_COUDE_MAX) noter('vitesse', `${id}:extension${c}`, t, vit, () => `${a.track.label} : le coude ${c} claque à ${Math.round(vit)} °/s (max ${EXTENSION_COUDE_MAX})`)
        }
      }
      // objets rapides : vitesse du bout, et collisions sur tout le trajet entre deux instants
      const p0 = pointes(prec.t)
      const p1 = pointes(t)
      let deplacement = 0
      for (const o of p1) {
        const o0 = p0.find((x) => x.id === o.id)
        if (!o0) continue
        const d = o.p.distanceTo(o0.p)
        deplacement = Math.max(deplacement, d)
        if (d / dt > VITESSE_MAX_OBJET) noter('vitesse', `objet:${o.id}`, t, d / dt, () => `bout de l’objet « ${o.id} » à ${(d / dt).toFixed(1)} m/s (max ${VITESSE_MAX_OBJET})`)
      }
      const m = Math.ceil(deplacement / BALAYAGE)
      for (let k = 1; k < m; k++) collisionsA(prec.t + (dt * k) / m)
    }
    prec = { t, sc }
  }

  // contacts : la surface arrive sur la peau visée, et y reste jusqu'à la fin prévue
  for (const c of clip.contacts ?? []) {
    const tol = c.tolerance ?? TOLERANCE_CONTACT
    const fin = c.jusqua === undefined ? c.t : finContact(c)
    const m = Math.max(1, Math.round((fin - c.t) / pas))
    for (let i = 0; i <= m; i++) {
      const t = Math.round((c.t + ((fin - c.t) * i) / m) * 1e4) / 1e4
      const e = mesurerContact(c, sceneA(t))
      if (e && Math.abs(e.jour) > tol) noter('contact', c.id, t, e.jour, () => detailContact(c, e.jour, t))
    }
  }

  if (options.regles !== false)
    for (const r of clip.regles ?? []) {
      const m = Math.max(1, Math.round((r.a - r.de) / pas))
      for (let i = 0; i <= m; i++) {
        const t = r.de + ((r.a - r.de) * i) / m
        const res = r.verifier({ clip, t, scene: sceneA })
        if (!res.ok) noter('regle', r.id, t, 1, () => `« ${r.texte} » non respecté (${res.detail ?? ''})`)
      }
    }

  return [...trouves.values()]
}

const detailContact = (c: Contact, jour: number, t: number) =>
  jour > 0 ? `contact « ${c.id} » manqué de ${cm(jour)} cm à ${t.toFixed(2)} s` : `contact « ${c.id} » enfoncé de ${cm(-jour)} cm à ${t.toFixed(2)} s`
