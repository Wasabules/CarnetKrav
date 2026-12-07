import { Link } from 'react-router'
import { ORGANISATIONS, PARCOURS_BASE, REFERENTIELS, TECHNIQUES_BY_ID, findGrade } from '../data'
import { Belt, OrgBadge } from '../components/ui'
import { STATUTS, useProgression } from '../progress/store'

export default function Accueil() {
  const p = useProgression()
  const parcours = p.parcours
  const gradeActuel = parcours?.gradeActuel ? findGrade(parcours.referentiel, parcours.gradeActuel) : undefined

  return (
    <>
      <section className="hero">
        <h1>Apprendre le Krav Maga en partant de la base</h1>
        <p>
          Les programmes des fédérations, grade par grade. Chaque technique avec sa démonstration en 3D, ses points clés et ses exercices.
          Votre progression reste dans votre navigateur.
        </p>
        <div className="row wrap">
          <Link to="/techniques/garde" className="btn primary">
            Commencer : la garde
          </Link>
          <Link to="/federations" className="btn">
            Voir les cursus
          </Link>
        </div>
      </section>

      {parcours && (
        <section className="card">
          <h2>Mon parcours</h2>
          <p>
            <OrgBadge org={REFERENTIELS.find((r) => r.id === parcours.referentiel)?.org ?? 'fekm'} />{' '}
            {gradeActuel ? (
              <>
                Grade actuel : <Belt grade={gradeActuel} size="sm" /> <strong>{gradeActuel.nom}</strong> —{' '}
                <Link to={`/federations/${parcours.referentiel}/${gradeActuel.id}`}>voir ce que je travaille</Link>
              </>
            ) : (
              <Link to={`/federations/${parcours.referentiel}`}>Choisir mon grade sur la frise</Link>
            )}
          </p>
        </section>
      )}

      <section>
        <h2>Partir de la base</h2>
        <p className="muted">Le parcours conseillé pour les premiers cours, dans l’ordre.</p>
        <ol className="parcours">
          {PARCOURS_BASE.map((id, i) => {
            const t = TECHNIQUES_BY_ID[id]
            const st = p.techniques[id]
            return (
              <li key={id}>
                <Link to={`/techniques/${id}`} className="parcours-item">
                  <span className="num">{i + 1}</span>
                  <span className="txt">
                    <strong>{t.nom}</strong>
                    <span className="muted">{t.resume}</span>
                  </span>
                  {t.clip && <span className="tag3d">3D</span>}
                  {st && <span className={`st-mini st-${st}`}>{STATUTS.find((s) => s.id === st)?.court}</span>}
                </Link>
              </li>
            )
          })}
        </ol>
      </section>

      <section>
        <h2>Choisir sa fédération</h2>
        <div className="grid2">
          {REFERENTIELS.map((r) => {
            const o = ORGANISATIONS[r.org]
            return (
              <Link key={r.id} to={`/federations/${r.id}`} className="card link-card">
                <OrgBadge org={r.org} />
                <h3>{r.titre}</h3>
                <p className="muted">{o.statut}</p>
                <div className="belts">
                  {r.grades.map((g) => (
                    <Belt key={g.id} grade={g} size="sm" />
                  ))}
                </div>
                <span className="muted small">{r.version.libelle}</span>
              </Link>
            )
          })}
        </div>
      </section>
    </>
  )
}
