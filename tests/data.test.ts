import { describe, expect, it } from 'vitest'
import { CLIPS } from '../src/anim/clips'
import { ALL_EXIGENCES, apparitions, GLOSSAIRE, PARCOURS_BASE, REFERENTIELS, search, TECHNIQUES, TECHNIQUES_BY_ID } from '../src/data'

describe('intégrité des données', () => {
  it('identifiants uniques (exigences, UV, techniques, termes)', () => {
    const ids = [
      ...ALL_EXIGENCES.map((c) => c.exigence.id),
      ...REFERENTIELS.flatMap((r) => r.grades.flatMap((g) => g.uvs.map((u) => u.id))),
    ]
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(TECHNIQUES.map((t) => t.id)).size).toBe(TECHNIQUES.length)
    expect(new Set(GLOSSAIRE.map((t) => t.id)).size).toBe(GLOSSAIRE.length)
  })

  it('chaque lien vers une technique existe', () => {
    for (const c of ALL_EXIGENCES) for (const t of c.exigence.techniques ?? []) expect(TECHNIQUES_BY_ID[t], `${c.exigence.id} → ${t}`).toBeDefined()
    for (const t of GLOSSAIRE) for (const id of t.techniques ?? []) expect(TECHNIQUES_BY_ID[id], `${t.id} → ${id}`).toBeDefined()
    for (const t of TECHNIQUES) for (const id of t.prerequis ?? []) expect(TECHNIQUES_BY_ID[id], `${t.id} → ${id}`).toBeDefined()
    for (const id of PARCOURS_BASE) expect(TECHNIQUES_BY_ID[id]).toBeDefined()
  })

  it('chaque clip référencé existe et chaque technique du parcours de base a sa 3D', () => {
    for (const t of TECHNIQUES) if (t.clip) expect(CLIPS[t.clip], t.id).toBeDefined()
    for (const id of PARCOURS_BASE) expect(TECHNIQUES_BY_ID[id].clip, id).toBeDefined()
  })

  it('grades ordonnés et jalons valides', () => {
    for (const r of REFERENTIELS) {
      const ordres = r.grades.map((g) => g.ordre)
      expect([...ordres].sort((a, b) => a - b)).toEqual(ordres)
      for (const j of r.jalons) expect(r.grades.some((g) => g.id === j.grade), `${r.id} jalon ${j.theme}`).toBe(true)
      for (const x of r.reperesTemps ?? []) expect(r.grades.some((g) => g.id === x.avant)).toBe(true)
    }
  })

  it('le mot « dan » n’est utilisé que pour la FFK', () => {
    for (const r of REFERENTIELS)
      if (r.org !== 'ffk') for (const g of r.grades) expect(g.nom.toLowerCase(), g.id).not.toMatch(/\bdan\b/)
  })

  it('les étapes des clips sont dans la durée et triées', () => {
    for (const c of Object.values(CLIPS)) {
      const ts = c.etapes.map((e) => e.t)
      expect([...ts].sort((a, b) => a - b)).toEqual(ts)
      for (const t of ts) expect(t).toBeLessThanOrEqual(c.duree)
      for (const a of c.acteurs) for (let i = 1; i < a.keys.length; i++) expect(a.keys[i].t).toBeGreaterThan(a.keys[i - 1].t)
    }
  })
})

describe('apparitions et recherche', () => {
  it('le jab est demandé dès la ceinture jaune FEKM et au 1er dan FFK', () => {
    const app = apparitions('direct-avant')
    expect(app.find((a) => a.ref.org === 'fekm')?.premierGrade?.id).toBe('jaune')
    expect(app.find((a) => a.ref.org === 'ffk')?.premierGrade?.id).toBe('dan-1')
  })

  it('l’uppercut arrive à l’orange FEKM et figure dans l’annexe FFK', () => {
    const app = apparitions('uppercut')
    expect(app.find((a) => a.ref.org === 'fekm')?.premierGrade?.id).toBe('orange')
    expect(app.find((a) => a.ref.org === 'ffk')?.annexe).toBe(true)
  })

  it('recherche sans accents et par alias', () => {
    expect(search({ q: 'remontant' }).some((r) => r.type === 'technique' && r.id === 'uppercut')).toBe(true)
    expect(search({ q: 'jab' })[0].id).toBe('direct-avant')
    expect(search({ q: 'equilibree' }).some((r) => r.id === 'garde')).toBe(true)
  })

  it('filtre par fédération et ceinture', () => {
    const res = search({ q: '', org: 'fekm', gradeId: 'jaune', types: ['technique'] })
    const ids = res.map((r) => r.id)
    expect(ids).toContain('direct-avant')
    expect(ids).not.toContain('uppercut')
  })
})
