import { CATEGORIES, ORGANISATIONS } from './organisations'
import { FEKM_ADULTE_2026 } from './referentiels/fekm-adulte-2026'
import { FFK_2026_2027 } from './referentiels/ffk-2026-2027'
import { GLOSSAIRE } from './glossaire'
import { TECHNIQUES, TECHNIQUES_BY_ID } from './techniques'
import type { Exigence, Grade, OrgId, Referentiel, Technique, UV } from './types'

export { CATEGORIES, GLOSSAIRE, ORGANISATIONS, TECHNIQUES, TECHNIQUES_BY_ID }
export { THEMES } from './organisations'
export { PARCOURS_BASE } from './techniques'

export const REFERENTIELS: Referentiel[] = [FEKM_ADULTE_2026, FFK_2026_2027]

export const REFERENTIEL_BY_ID: Record<string, Referentiel> = Object.fromEntries(REFERENTIELS.map((r) => [r.id, r]))

export function findGrade(refId: string, gradeId: string): Grade | undefined {
  return REFERENTIEL_BY_ID[refId]?.grades.find((g) => g.id === gradeId)
}

/** Toutes les exigences d'un référentiel, avec leur contexte. */
export interface ExigenceCtx {
  exigence: Exigence
  ref: Referentiel
  grade?: Grade
  uv?: UV
}

export function exigencesOf(ref: Referentiel): ExigenceCtx[] {
  const out: ExigenceCtx[] = []
  for (const grade of ref.grades)
    for (const uv of grade.uvs) for (const exigence of uv.exigences) out.push({ exigence, ref, grade, uv })
  for (const exigence of ref.catalogue?.exigences ?? []) out.push({ exigence, ref })
  return out
}

export const ALL_EXIGENCES: ExigenceCtx[] = REFERENTIELS.flatMap(exigencesOf)

/** Où une technique est-elle demandée ? Premier grade par référentiel. */
export function apparitions(techId: string) {
  const parRef = new Map<string, { ref: Referentiel; premiers: ExigenceCtx[]; annexe: boolean }>()
  for (const ctx of ALL_EXIGENCES) {
    if (!ctx.exigence.techniques?.includes(techId)) continue
    const entry = parRef.get(ctx.ref.id) ?? { ref: ctx.ref, premiers: [], annexe: false }
    if (!ctx.grade) entry.annexe = true
    else entry.premiers.push(ctx)
    parRef.set(ctx.ref.id, entry)
  }
  return [...parRef.values()].map((e) => {
    const minOrdre = Math.min(...e.premiers.map((c) => c.grade!.ordre))
    return {
      ref: e.ref,
      annexe: e.annexe,
      premierGrade: e.premiers.find((c) => c.grade!.ordre === minOrdre)?.grade,
      exigences: e.premiers,
    }
  })
}

// ---------------------------------------------------------------------------
// Recherche
// ---------------------------------------------------------------------------

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, ' ')
}

export type ResultType = 'technique' | 'exigence' | 'grade' | 'terme'

export interface SearchItem {
  type: ResultType
  id: string
  titre: string
  sousTitre: string
  texte: string
  href: string
  org?: OrgId
  refId?: string
  gradeId?: string
  gradeOrdre?: number
  categorie?: string
  couleur?: string
  hay: string
  hayTitre: string
}

function item(o: Omit<SearchItem, 'hay' | 'hayTitre'> & { extra?: string; autresTitres?: string[] }): SearchItem {
  const { extra, autresTitres, ...rest } = o
  const titres = [o.titre, ...(autresTitres ?? [])].join(' ')
  return { ...rest, hayTitre: normalize(titres), hay: normalize(`${titres} ${o.sousTitre} ${o.texte} ${extra ?? ''}`) }
}

function techniqueItem(t: Technique): SearchItem {
  return item({
    type: 'technique',
    id: t.id,
    titre: t.nom,
    sousTitre: CATEGORIES[t.categorie].nom + (t.sousCategorie ? ` · ${t.sousCategorie}` : ''),
    texte: t.resume,
    href: `/techniques/${t.id}`,
    categorie: t.categorie,
    autresTitres: t.alias.map((a) => a.nom),
  })
}

export const SEARCH_INDEX: SearchItem[] = [
  ...TECHNIQUES.map(techniqueItem),
  ...REFERENTIELS.flatMap((ref) =>
    ref.grades.map((g) =>
      item({
        type: 'grade',
        id: `${ref.id}/${g.id}`,
        titre: `${g.nom}`,
        sousTitre: `${ORGANISATIONS[ref.org].sigle} · ${ref.version.libelle}`,
        texte: g.resume,
        href: `/federations/${ref.id}/${g.id}`,
        org: ref.org,
        refId: ref.id,
        gradeId: g.id,
        gradeOrdre: g.ordre,
        couleur: g.couleur,
        extra: g.uvs.map((u) => `${u.titre} ${u.resume ?? ''}`).join(' '),
      }),
    ),
  ),
  ...ALL_EXIGENCES.map(({ exigence, ref, grade, uv }) =>
    item({
      type: 'exigence',
      id: exigence.id,
      titre: exigence.texte,
      sousTitre: `${ORGANISATIONS[ref.org].sigle} · ${grade ? grade.nom : ref.catalogue?.titre ?? ''}${uv ? ` · ${uv.code} ${uv.titre}` : ''}`,
      texte: (exigence.techniques ?? []).map((id) => TECHNIQUES_BY_ID[id]?.nom ?? '').join(' '),
      href: grade ? `/federations/${ref.id}/${grade.id}#${exigence.id}` : `/federations/${ref.id}#annexe`,
      org: ref.org,
      refId: ref.id,
      gradeId: grade?.id,
      gradeOrdre: grade?.ordre,
      couleur: grade?.couleur,
    }),
  ),
  ...GLOSSAIRE.map((t) =>
    item({
      type: 'terme',
      id: t.id,
      titre: t.terme,
      sousTitre: 'Glossaire',
      texte: t.definition,
      href: `/glossaire#${t.id}`,
      extra: `${t.translit ?? ''} ${t.hebreu ?? ''}`,
    }),
  ),
]

export interface SearchFilters {
  q: string
  org?: OrgId | ''
  gradeId?: string
  types?: ResultType[]
  categorie?: string
}

export function search(f: SearchFilters): SearchItem[] {
  const tokens = normalize(f.q).split(/\s+/).filter(Boolean)
  const res = SEARCH_INDEX.filter((it) => {
    if (f.types?.length && !f.types.includes(it.type)) return false
    if (f.org && it.org && it.org !== f.org) return false
    if (f.org && !it.org && it.type !== 'technique' && it.type !== 'terme') return false
    if (f.categorie && it.categorie !== f.categorie) return false
    if (f.gradeId && it.gradeId !== f.gradeId) {
      if (it.type !== 'technique') return false
      // une technique passe le filtre si elle est demandée à ce grade
      const demandee = ALL_EXIGENCES.some(
        (c) => c.grade?.id === f.gradeId && (!f.org || c.ref.org === f.org) && c.exigence.techniques?.includes(it.id),
      )
      if (!demandee) return false
    }
    if (f.org && it.type === 'technique' && !f.gradeId) {
      if (!ALL_EXIGENCES.some((c) => c.ref.org === f.org && c.exigence.techniques?.includes(it.id))) return false
    }
    return tokens.every((tok) => it.hay.includes(tok))
  })
  const score = (it: SearchItem) =>
    (tokens.every((t) => it.hayTitre.includes(t)) ? 0 : 10) +
    { technique: 0, grade: 1, terme: 2, exigence: 3 }[it.type] +
    (it.gradeOrdre ?? 0) * 0.01
  return res.sort((a, b) => score(a) - score(b))
}
