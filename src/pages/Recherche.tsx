import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CATEGORIES, ORGANISATIONS, REFERENTIELS, search, type ResultType } from '../data'
import type { OrgId } from '../data/types'

const TYPES: { id: ResultType; label: string }[] = [
  { id: 'technique', label: 'Techniques' },
  { id: 'exigence', label: 'Exigences de grade' },
  { id: 'grade', label: 'Grades' },
  { id: 'terme', label: 'Glossaire' },
]

const LABEL: Record<ResultType, string> = { technique: 'Technique', exigence: 'Exigence', grade: 'Grade', terme: 'Glossaire' }

export default function Recherche() {
  const [sp, setSp] = useSearchParams()
  const q = sp.get('q') ?? ''
  const org = (sp.get('org') ?? '') as OrgId | ''
  const gradeId = sp.get('grade') ?? ''
  const categorie = sp.get('cat') ?? ''
  const types = (sp.get('types') ?? '').split(',').filter(Boolean) as ResultType[]

  const update = (patch: Record<string, string>) => {
    const n = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(patch)) {
      if (v) n.set(k, v)
      else n.delete(k)
    }
    setSp(n, { replace: true })
  }

  const grades = useMemo(() => {
    const refs = REFERENTIELS.filter((r) => !org || r.org === org)
    return refs.flatMap((r) => r.grades.map((g) => ({ id: g.id, label: org ? g.nom : `${g.nom} (${ORGANISATIONS[r.org].sigle})` })))
  }, [org])

  const results = useMemo(() => search({ q, org, gradeId, types, categorie }), [q, org, gradeId, types, categorie])
  const actif = q || org || gradeId || categorie || types.length

  return (
    <>
      <h1>Recherche</h1>
      <input
        className="search-input"
        type="search"
        placeholder="Technique, ceinture, terme… (ex. uppercut, couteau, darga)"
        value={q}
        onChange={(e) => update({ q: e.target.value })}
        autoFocus
        aria-label="Rechercher"
      />
      <div className="filters">
        <select value={org} onChange={(e) => update({ org: e.target.value, grade: '' })} aria-label="Fédération">
          <option value="">Toutes les fédérations</option>
          {Object.values(ORGANISATIONS).map((o) => (
            <option key={o.id} value={o.id}>
              {o.sigle}
            </option>
          ))}
        </select>
        <select value={gradeId} onChange={(e) => update({ grade: e.target.value })} aria-label="Ceinture ou grade">
          <option value="">Toutes les ceintures</option>
          {grades.map((g) => (
            <option key={g.label} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
        <select value={categorie} onChange={(e) => update({ cat: e.target.value })} aria-label="Catégorie de technique">
          <option value="">Toutes les catégories</option>
          {Object.entries(CATEGORIES).map(([id, c]) => (
            <option key={id} value={id}>
              {c.nom}
            </option>
          ))}
        </select>
      </div>
      <div className="filters">
        {TYPES.map((t) => (
          <label key={t.id} className="check">
            <input
              type="checkbox"
              checked={types.includes(t.id)}
              onChange={(e) =>
                update({ types: (e.target.checked ? [...types, t.id] : types.filter((x) => x !== t.id)).join(',') })
              }
            />{' '}
            {t.label}
          </label>
        ))}
      </div>

      {actif ? (
        <>
          <p className="muted small">{results.length} résultat(s)</p>
          <ul className="results">
            {results.slice(0, 200).map((r) => (
              <li key={r.type + r.id}>
                <Link to={r.href} className="result">
                  <span className={`badge type-${r.type}`}>{LABEL[r.type]}</span>
                  {r.couleur && <span className="dot big" style={{ background: r.couleur }} />}
                  <span className="txt">
                    <strong>{r.titre}</strong>
                    <span className="muted small">{r.sousTitre}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="muted">Tapez un mot, ou choisissez une fédération et une ceinture pour voir tout ce qui s’y rattache.</p>
      )}
    </>
  )
}
