import { Link, useParams } from 'react-router'
import { ORGANISATIONS, REFERENTIEL_BY_ID, THEMES } from '../data'
import { Frise } from '../components/Frise'
import { Belt, OrgBadge, TechniqueChips } from '../components/ui'

export default function ReferentielPage() {
  const { refId } = useParams()
  const r = refId ? REFERENTIEL_BY_ID[refId] : undefined
  if (!r) return <p>Cursus introuvable. <Link to="/federations">Retour</Link></p>
  const o = ORGANISATIONS[r.org]

  return (
    <>
      <nav className="crumbs">
        <Link to="/federations">Cursus</Link> › {o.sigle}
      </nav>
      <h1>
        <OrgBadge org={r.org} /> {r.titre}
      </h1>
      <p className="muted">
        {r.version.libelle} · {r.version.dateMaj}
      </p>

      <section>
        <h2>Frise des grades</h2>
        <p className="muted small">
          Chaque grade mène à son contenu détaillé. Les étiquettes de couleur indiquent le grade où chaque grand thème apparaît.
        </p>
        <Frise referentiel={r} />
        <div className="legende">
          {Object.entries(THEMES).map(([id, t]) => (
            <span key={id} className="small muted">
              <span className="dot" style={{ background: t.couleur }} /> {t.nom}
            </span>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>À savoir</h2>
        <ul>
          {r.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <p className="small">
          Sources officielles :{' '}
          {r.version.sources.map((s, i) => (
            <span key={s.url}>
              {i > 0 && ' · '}
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.titre}
              </a>
            </span>
          ))}
        </p>
      </section>

      <section>
        <h2>Les grades</h2>
        <div className="stack">
          {r.grades.map((g) => (
            <Link key={g.id} to={`/federations/${r.id}/${g.id}`} className="card link-card grade-row">
              <Belt grade={g} size="lg" />
              <span>
                <strong>{g.nom}</strong>
                <span className="muted">{g.resume}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {r.catalogue && (
        <section id="annexe" className="card">
          <h2>{r.catalogue.titre}</h2>
          <p className="muted">{r.catalogue.resume}</p>
          <ul className="exigences">
            {r.catalogue.exigences.map((e) => (
              <li key={e.id} id={e.id}>
                <span>{e.texte}</span>
                <TechniqueChips ids={e.techniques} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
