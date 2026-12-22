import { appuisDe } from './pieds'
import { samplePose } from './sample'
import type { ActorTrack, Appui, Clip, Key } from './types'

/*
 * Enchaînements : mise bout à bout de plusieurs clips.
 */

/** Temps qu'a un acteur pour changer de place entre deux parties, avant et après la jonction (s). */
const PLACE_AVANT = 0.24
const PLACE_APRES = 0.2

const memePose = (a: Key, b: Key) => JSON.stringify(a.pose) === JSON.stringify(b.pose)

/** Suite de clés à la fin d'une autre. Si la pose change à la jonction, l'acteur a le temps d'y aller par de vrais pas. */
function joindre(avant: Key[], apres: Key[]): Key[] {
  const t = apres[0].t
  const fin = avant[avant.length - 1]
  if (memePose(fin, apres[0])) return [...avant, ...apres.slice(1)]
  const debut = avant.filter((k) => k.t < t - PLACE_AVANT - 1e-6)
  return [...debut, { t: t - PLACE_AVANT, pose: samplePose(avant, t - PLACE_AVANT) }, { t: t + PLACE_APRES, pose: apres[0].pose }, ...apres.filter((k) => k.t > t + PLACE_APRES + 1e-6)]
}

/** Le même clip, sans ses `dt` premières secondes (l'attente avant le geste). */
export function sansAttente(c: Clip, dt: number): Clip {
  const debut = <T extends { t: number }>(l: T[], premier: Omit<T, 't'>): T[] => [{ ...premier, t: 0 } as T, ...l.filter((k) => k.t > dt + 1e-9).map((k) => ({ ...k, t: k.t - dt }))]
  const appuis = (l?: Appui[]) => l && debut<Appui>(l, l.filter((x) => x.t <= dt + 1e-9).at(-1) ?? l[0])
  const contacts = (c.contacts ?? []).map((k) => ({ ...k, t: k.t - dt, jusqua: k.jusqua === undefined ? undefined : k.jusqua - dt }))
  return {
    ...c,
    duree: c.duree - dt,
    acteurs: c.acteurs.map((a) => ({
      ...a,
      keys: debut<Key>(a.keys, { pose: samplePose(a.keys, dt) }),
      appuis: a.appuis && { footL: appuis(a.appuis.footL), footR: appuis(a.appuis.footR) },
    })),
    etapes: c.etapes.filter((s) => s.t > dt).map((s) => ({ ...s, t: s.t - dt })),
    contacts,
    regles: c.regles?.map((r) => (r.contact ? r.contact.refaire(contacts.find((k) => k.id === r.contact!.contact.id)!) : { ...r, de: r.de - dt, a: r.a - dt })),
  }
}

/**
 * Concatène des clips qui commencent et finissent dans la même position (la garde).
 * `couper` retire, à la fin de chaque partie sauf la dernière, ce temps de repos
 * pour que l'enchaînement soit fluide.
 */
export function sequence(id: string, titre: string, parts: Clip[], couper = 0): Clip {
  const acteurs = new Map<string, ActorTrack>()
  // un acteur qui a ses propres appuis dans une partie les garde dans toutes
  const avecAppuis = new Set(parts.flatMap((p) => p.acteurs.filter((a) => a.appuis).map((a) => a.id)))
  const etapes: Clip['etapes'] = []
  const traces = new Map<string, NonNullable<Clip['traces']>[number]>()
  const contacts: NonNullable<Clip['contacts']> = []
  const regles: NonNullable<Clip['regles']> = []
  let offset = 0
  parts.forEach((part, idx) => {
    const isLast = idx === parts.length - 1
    const dur = isLast ? part.duree : part.duree - couper
    /** Ce qui se passe avant la fin de la partie, tenu jusqu'à sa fin, à l'heure de l'enchaînement. */
    const extrait = <T extends { t: number }>(liste: T[], fin: () => Omit<T, 't'>): T[] => {
      const garde = liste.filter((k) => k.t <= dur + 1e-9)
      if (garde[garde.length - 1].t < dur - 1e-9) garde.push({ ...fin(), t: dur } as T)
      return garde.map((k) => ({ ...k, t: k.t + offset }))
    }
    for (const a of part.acteurs) {
      const keys = extrait<Key>(a.keys, () => ({ pose: samplePose(a.keys, dur) }))
      const { L, R } = appuisDe(a)
      const pied = (l: Appui[]) => extrait<Appui>(l, () => l.filter((x) => x.t <= dur).at(-1)!)
      const appuis = avecAppuis.has(a.id) ? { footL: pied(L), footR: pied(R) } : undefined
      const deja = acteurs.get(a.id)
      acteurs.set(a.id, {
        ...a,
        keys: deja ? joindre(deja.keys, keys) : keys,
        appuis: deja?.appuis && appuis ? { footL: [...deja.appuis.footL!, ...appuis.footL.slice(1)], footR: [...deja.appuis.footR!, ...appuis.footR.slice(1)] } : appuis,
      })
    }
    for (const s of part.etapes) {
      if (s.t <= dur + 1e-9 && !(idx > 0 && s.t === 0)) etapes.push({ ...s, t: s.t + offset })
    }
    for (const tr of part.traces ?? []) traces.set(`${tr.acteur}:${tr.membre}:${tr.objet ?? ''}`, tr)
    const renommes = new Map<string, NonNullable<Clip['contacts']>[number]>()
    for (const ct of part.contacts ?? [])
      if (ct.t <= dur + 1e-9) {
        const n = { ...ct, id: `${idx}-${ct.id}`, t: ct.t + offset, jusqua: ct.jusqua === undefined ? undefined : ct.jusqua + offset }
        renommes.set(ct.id, n)
        contacts.push(n)
      }
    // les règles ne dépendent que de l'instant courant : il suffit de décaler leur fenêtre,
    // sauf celles liées à un contact, reconstruites pour le contact renommé
    for (const r of part.regles ?? []) {
      if (r.de > dur + 1e-9) continue
      const lie = r.contact && renommes.get(r.contact.contact.id)
      if (lie) regles.push({ ...r.contact!.refaire(lie), id: `${idx}-${r.id}` })
      else if (!r.contact) regles.push({ ...r, id: `${idx}-${r.id}`, de: r.de + offset, a: Math.min(r.a, dur) + offset })
    }
    offset += dur
  })
  return {
    id,
    titre,
    duree: offset,
    acteurs: [...acteurs.values()],
    etapes,
    traces: [...traces.values()],
    contacts,
    regles,
  }
}
