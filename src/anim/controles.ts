import type { Vector3 } from 'three'
import { appuis, equilibre, horsLimites, rayonRepere, repere, surface } from './corps'
import { collisions } from './collisions'
import { etatsObjets } from './objets'
import { analyseContacts, scene, type Scene } from './scene'
import type { Joints } from './skeleton'
import type { Clip } from './types'

/*
 * Contrôle complet d'un clip, utilisé par les tests et par l'atelier : articulations dans
 * leurs plages, pieds au-dessus du sol, aucun membre qui en traverse un autre, contacts
 * prévus qui ont bien lieu, équilibre au début et à la fin, points clés respectés.
 */

export type TypeProbleme = 'limite' | 'sol' | 'collision' | 'contact' | 'equilibre' | 'regle' | 'vitesse'

/**
 * Vitesses maximales plausibles (m/s). Un direct de boxeur dépasse rarement 10 m/s au poing, un
 * coup de pied 15 m/s au pied ; au-delà, c'est une articulation qui saute (coude qui bascule…).
 */
export const VITESSE_MAX: Record<string, number> = {
  wristL: 15,
  wristR: 15,
  elbowL: 15,
  elbowR: 15,
  ankleL: 18,
  ankleR: 18,
  kneeL: 14,
  kneeR: 14,
  head: 6,
}
/** Bout d'un bâton ou d'une lame : un coup de bâton à une main reste sous ~30 m/s. */
export const VITESSE_MAX_OBJET = 35
/** Un objet rapide est suivi sur tout son trajet : on intercale des instants dès qu'il bouge de plus de 4 cm. */
const BALAYAGE = 0.04

export interface Probleme {
  type: TypeProbleme
  /** Identifie le problème (un même problème sur plusieurs instants est regroupé). */
  cle: string
  detail: string
  de: number
  a: number
}

export function controlerClip(clip: Clip, options: { pas?: number; regles?: boolean } = {}): Probleme[] {
  const pas = options.pas ?? 0.01
  const trouves = new Map<string, Probleme>()
  const noter = (type: TypeProbleme, cle: string, detail: string, t: number) => {
    const k = `${type}:${cle}`
    const p = trouves.get(k)
    if (p) p.a = t
    else trouves.set(k, { type, cle, detail, de: t, a: t })
  }
  const cache = new Map<number, Scene>()
  const sceneA = (t: number) => {
    const k = Math.round(t * 1e4) / 1e4
    let sc = cache.get(k)
    if (!sc) cache.set(k, (sc = scene(clip, k)))
    return sc
  }

  const collisionsA = (t: number) => {
    for (const c of collisions(clip, sceneA(t), t))
      noter(
        'collision',
        `${c.a.acteur}:${c.a.volume}|${c.b.acteur}:${c.b.volume}`,
        `${c.a.acteur}.${c.a.volume} dans ${c.b.acteur}.${c.b.volume} (${(c.enfoncement * 100).toFixed(1)} cm)`,
        t,
      )
  }
  const pointes = (t: number) => etatsObjets(clip.objets, sceneA(t), t).map((o) => ({ id: o.objet.id, p: o.pointe as Vector3 }))

  const n = Math.max(1, Math.round(clip.duree / pas))
  let prec: { t: number; sc: Scene } | undefined
  for (let i = 0; i <= n; i++) {
    const t = (clip.duree * i) / n
    const sc = sceneA(t)
    for (const [id, a] of sc) {
      for (const h of horsLimites(a.pose, a.local)) noter('limite', `${id}:${h.split(' ')[0]}`, `${a.track.label} : ${h}`, t)
      for (const p of appuisSousLeSol(a.local)) noter('sol', `${id}`, `${a.track.label} : pied ${(-p * 100).toFixed(1)} cm sous le sol`, t)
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
          if (vit > max) noter('vitesse', `${id}:${art}`, `${a.track.label} : ${art} à ${vit.toFixed(1)} m/s (max ${max})`, t)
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
        if (d / dt > VITESSE_MAX_OBJET) noter('vitesse', `objet:${o.id}`, `bout de l’objet « ${o.id} » à ${(d / dt).toFixed(1)} m/s (max ${VITESSE_MAX_OBJET})`, t)
      }
      const m = Math.ceil(deplacement / BALAYAGE)
      for (let k = 1; k < m; k++) collisionsA(prec.t + (dt * k) / m)
    }
    prec = { t, sc }
  }

  // saisies et blocages maintenus : les deux surfaces restent en contact jusqu'à la fin prévue
  for (const c of clip.contacts ?? []) {
    if (c.jusqua === undefined) continue
    const tol = (c.tolerance ?? 0.04) * 1.5
    const m = Math.max(1, Math.round((c.jusqua - c.t) / pas))
    for (let i = 0; i <= m; i++) {
      const t = c.t + ((c.jusqua - c.t) * i) / m
      const sc = sceneA(t)
      const de = sc.get(c.de.acteur)
      const sur = sc.get(c.sur.acteur)
      if (!de || !sur) continue
      const ecart = Math.max(0, surface(de.monde, c.de.surface).point.distanceTo(repere(sur.monde, c.sur.repere)) - rayonRepere(c.sur.repere))
      if (ecart > tol) noter('contact', `${c.id}:tenu`, `contact « ${c.id} » lâché avant la fin : ${(ecart * 100).toFixed(1)} cm d’écart (tolérance ${Math.round(tol * 100)} cm)`, t)
    }
  }

  for (const [id, info] of analyseContacts(clip)) {
    const tol = info.contact.tolerance ?? 0.04
    if (info.ecart > tol) noter('contact', id, `contact « ${id} » manqué : ${(info.ecart * 100).toFixed(1)} cm d’écart (tolérance ${Math.round(tol * 100)} cm)`, info.contact.t)
  }

  for (const t of [0, clip.duree])
    for (const [id, a] of sceneA(t)) {
      const e = equilibre(a.local)
      if (e.marge < -0.01) noter('equilibre', `${id}:${t}`, `${a.track.label} hors équilibre (${(-e.marge * 100).toFixed(1)} cm)`, t)
    }

  if (options.regles !== false)
    for (const r of clip.regles ?? []) {
      const m = Math.max(1, Math.round((r.a - r.de) / pas))
      for (let i = 0; i <= m; i++) {
        const t = r.de + ((r.a - r.de) * i) / m
        const res = r.verifier({ clip, t, scene: sceneA })
        if (!res.ok) noter('regle', r.id, `« ${r.texte} » non respecté (${res.detail ?? ''})`, t)
      }
    }

  return [...trouves.values()]
}

/** Profondeur (m, négative) des points d'appui qui passent sous le sol. */
function appuisSousLeSol(j: Parameters<typeof appuis>[0]): number[] {
  return appuis(j)
    .map((p) => p.y)
    .filter((y) => y < -0.012)
}
