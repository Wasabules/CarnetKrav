import { appuis, equilibre, horsLimites } from './corps'
import { collisions } from './collisions'
import { analyseContacts, scene, type Scene } from './scene'
import type { Clip } from './types'

/*
 * Contrôle complet d'un clip, utilisé par les tests et par l'atelier : articulations dans
 * leurs plages, pieds au-dessus du sol, aucun membre qui en traverse un autre, contacts
 * prévus qui ont bien lieu, équilibre au début et à la fin, points clés respectés.
 */

export type TypeProbleme = 'limite' | 'sol' | 'collision' | 'contact' | 'equilibre' | 'regle'

export interface Probleme {
  type: TypeProbleme
  /** Identifie le problème (un même problème sur plusieurs instants est regroupé). */
  cle: string
  detail: string
  de: number
  a: number
}

export function controlerClip(clip: Clip, options: { pas?: number; regles?: boolean } = {}): Probleme[] {
  const pas = options.pas ?? 0.02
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

  const n = Math.max(1, Math.round(clip.duree / pas))
  for (let i = 0; i <= n; i++) {
    const t = (clip.duree * i) / n
    const sc = sceneA(t)
    for (const [id, a] of sc) {
      for (const h of horsLimites(a.pose, a.local)) noter('limite', `${id}:${h.split(' ')[0]}`, `${a.track.label} : ${h}`, t)
      for (const p of appuisSousLeSol(a.local)) noter('sol', `${id}`, `${a.track.label} : pied ${(-p * 100).toFixed(1)} cm sous le sol`, t)
    }
    for (const c of collisions(clip, sc, t))
      noter(
        'collision',
        `${c.a.acteur}:${c.a.volume}|${c.b.acteur}:${c.b.volume}`,
        `${c.a.acteur}.${c.a.volume} dans ${c.b.acteur}.${c.b.volume} (${(c.enfoncement * 100).toFixed(1)} cm)`,
        t,
      )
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
