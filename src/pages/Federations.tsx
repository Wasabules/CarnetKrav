import { Link } from 'react-router'
import { ORGANISATIONS, REFERENTIELS } from '../data'
import { Belt, OrgBadge } from '../components/ui'

export default function Federations() {
  return (
    <>
      <h1>Cursus par fédération</h1>
      <p className="muted">
        Chaque fédération a son propre système de grades et son propre programme. Il n’existe aucune équivalence officielle entre elles :
        si vous êtes inscrit dans deux réseaux, suivez les deux cursus séparément.
      </p>
      <div className="stack">
        {REFERENTIELS.map((r) => {
          const o = ORGANISATIONS[r.org]
          return (
            <article key={r.id} className="card">
              <div className="row between wrap">
                <h2>
                  <OrgBadge org={r.org} /> {r.titre}
                </h2>
                <span className="muted small">{r.version.libelle}</span>
              </div>
              <p>
                <strong>{o.nom}</strong> — {o.statut}.
              </p>
              <p className="muted">{o.description}</p>
              <div className="belts">
                {r.grades.map((g) => (
                  <Belt key={g.id} grade={g} />
                ))}
              </div>
              <Link to={`/federations/${r.id}`} className="btn primary">
                Voir la frise et les grades
              </Link>
            </article>
          )
        })}
        <article className="card muted-card">
          <h2>Et les autres réseaux ?</h2>
          <p className="muted">
            KMG et IKMF (niveaux P1–P5, G1–G5, E1–E5), ainsi que les petites fédérations, arriveront plus tard. Leurs programmes détaillés ne
            sont pas publics : l’application proposera la structure des niveaux et la possibilité de saisir le programme de votre club.
          </p>
        </article>
      </div>
    </>
  )
}
