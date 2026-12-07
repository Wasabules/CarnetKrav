import { Link, useSearchParams } from 'react-router'
import { ALL_EXIGENCES, CATEGORIES, ORGANISATIONS, TECHNIQUES } from '../data'
import type { CategorieId, OrgId } from '../data/types'
import { STATUTS, useProgression } from '../progress/store'

export default function Techniques() {
  const [sp, setSp] = useSearchParams()
  const cat = (sp.get('cat') ?? '') as CategorieId | ''
  const org = (sp.get('org') ?? '') as OrgId | ''
  const only3d = sp.get('3d') === '1'
  const p = useProgression()

  const update = (k: string, v: string) => {
    const n = new URLSearchParams(sp)
    if (v) n.set(k, v)
    else n.delete(k)
    setSp(n, { replace: true })
  }

  const liste = TECHNIQUES.filter(
    (t) =>
      (!cat || t.categorie === cat) &&
      (!only3d || t.clip) &&
      (!org || ALL_EXIGENCES.some((c) => c.ref.org === org && c.exigence.techniques?.includes(t.id))),
  )

  return (
    <>
      <h1>Techniques</h1>
      <p className="muted">Catalogue commun à toutes les fédérations : chaque technique indique son nom dans chaque cursus.</p>
      <div className="filters">
        <select value={cat} onChange={(e) => update('cat', e.target.value)} aria-label="Catégorie">
          <option value="">Toutes les catégories</option>
          {Object.entries(CATEGORIES).map(([id, c]) => (
            <option key={id} value={id}>
              {c.nom}
            </option>
          ))}
        </select>
        <select value={org} onChange={(e) => update('org', e.target.value)} aria-label="Fédération">
          <option value="">Toutes les fédérations</option>
          {Object.values(ORGANISATIONS).map((o) => (
            <option key={o.id} value={o.id}>
              {o.sigle}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={only3d} onChange={(e) => update('3d', e.target.checked ? '1' : '')} /> Avec démo 3D
        </label>
      </div>
      <div className="grid-cards">
        {liste.map((t) => {
          const alias = org ? t.alias.find((a) => a.org === org)?.nom : undefined
          const st = p.techniques[t.id]
          return (
            <Link key={t.id} to={`/techniques/${t.id}`} className="card link-card tech-card">
              <span className="small muted">
                {CATEGORIES[t.categorie].nom}
                {t.sousCategorie ? ` · ${t.sousCategorie}` : ''}
              </span>
              <h3>
                {t.nom} {t.clip && <span className="tag3d">3D</span>}
              </h3>
              {alias && <span className="small">« {alias} »</span>}
              <span className="muted small">{t.resume}</span>
              {st && <span className={`st-mini st-${st}`}>{STATUTS.find((s) => s.id === st)?.label}</span>}
            </Link>
          )
        })}
        {liste.length === 0 && <p className="muted">Aucune technique pour ces filtres.</p>}
      </div>
    </>
  )
}
