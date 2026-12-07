import { Link, useParams } from 'react-router'
import { ORGANISATIONS, REFERENTIEL_BY_ID } from '../data'
import { Avertissement, Belt, OrgBadge, ProgressBar, StatutPicker, TechniqueChips } from '../components/ui'
import { avancement, setParcours, useProgression } from '../progress/store'

const CONTENU = {
  detaille: 'Programme détaillé, reformulé exigence par exigence.',
  structure: 'Structure des UV et résumé de chacune ; le détail exigence par exigence arrive dans une prochaine version.',
  club: 'Pas de programme fédéral : le contenu est fixé par votre professeur.',
}

export default function GradePage() {
  const { refId, gradeId } = useParams()
  const r = refId ? REFERENTIEL_BY_ID[refId] : undefined
  const g = r?.grades.find((x) => x.id === gradeId)
  const p = useProgression()
  if (!r || !g) return <p>Grade introuvable. <Link to="/federations">Retour</Link></p>

  const o = ORGANISATIONS[r.org]
  const idx = r.grades.indexOf(g)
  const prev = r.grades[idx - 1]
  const next = r.grades[idx + 1]
  const allIds = g.uvs.flatMap((u) => u.exigences.map((e) => e.id))
  const estActuel = p.parcours?.referentiel === r.id && p.parcours.gradeActuel === g.id

  return (
    <>
      <nav className="crumbs">
        <Link to="/federations">Cursus</Link> › <Link to={`/federations/${r.id}`}>{o.sigle}</Link> › {g.nom}
      </nav>

      <header className="grade-head">
        <Belt grade={g} size="lg" />
        <div>
          <h1>{g.nom}</h1>
          <p className="muted">
            <OrgBadge org={r.org} /> {r.titre} · {r.version.libelle}
          </p>
        </div>
      </header>
      <p className="lead">{g.resume}</p>

      <div className="grid3 infos">
        <div className="card">
          <h3>Pour se présenter</h3>
          {g.prerequis ? (
            <ul>
              {g.prerequis.age && <li>{g.prerequis.age}</li>}
              {g.prerequis.delai && <li>{g.prerequis.delai}</li>}
              {g.prerequis.autres?.map((a) => <li key={a}>{a}</li>)}
            </ul>
          ) : (
            <p className="muted">Aucune condition officielle publiée.</p>
          )}
        </div>
        <div className="card">
          <h3>Examen</h3>
          <ul>
            {g.examen?.lieu && <li>{g.examen.lieu}</li>}
            {g.examen?.jury && <li>Jury : {g.examen.jury}</li>}
            {g.examen?.reussite && <li>{g.examen.reussite}</li>}
            {!g.examen && <li className="muted">Non précisé.</li>}
          </ul>
        </div>
        <div className="card">
          <h3>Contenu</h3>
          <p className="muted">{CONTENU[g.contenu]}</p>
          {g.pdf && (
            <a href={g.pdf} target="_blank" rel="noreferrer" className="btn small">
              Programme officiel (PDF)
            </a>
          )}
        </div>
      </div>

      <div className="row wrap between">
        {allIds.length > 0 ? (
          <div className="grow">
            <span className="small muted">Mon avancement sur ce grade : {Math.round(avancement(p, allIds) * 100)} %</span>
            <ProgressBar value={avancement(p, allIds)} />
          </div>
        ) : (
          <span />
        )}
        <button
          className={`btn ${estActuel ? 'on' : ''}`}
          onClick={() => setParcours(estActuel ? { referentiel: r.id } : { referentiel: r.id, gradeActuel: g.id })}
        >
          {estActuel ? '✓ Mon grade actuel' : 'C’est mon grade actuel'}
        </button>
      </div>

      {g.contenu === 'club' ? (
        <section className="card">
          <h2>Programme du club</h2>
          <p className="muted">
            La FFK laisse le contenu des ceintures de couleur au professeur. La saisie du programme de votre club arrive dans une prochaine
            version. En attendant, commencez par le parcours <Link to="/">« Partir de la base »</Link>.
          </p>
        </section>
      ) : (
        <section>
          <h2>Ce qui compose le grade</h2>
          <ol className="uv-timeline">
            {g.uvs.map((u) => {
              const ids = u.exigences.map((e) => e.id)
              return (
                <li key={u.id} className="uv">
                  <div className="uv-head">
                    <span className="uv-code">{u.code}</span>
                    <h3>{u.titre}</h3>
                  </div>
                  {u.resume && <p className="muted">{u.resume}</p>}
                  {u.notation && <p className="small muted">{u.notation}</p>}
                  {ids.length > 0 && <ProgressBar value={avancement(p, ids)} label={`Avancement ${u.code}`} />}
                  {u.exigences.length > 0 ? (
                    <ul className="exigences">
                      {u.exigences.map((e) => (
                        <li key={e.id} id={e.id}>
                          <div className="ex-txt">
                            <span>{e.texte}</span>
                            <TechniqueChips ids={e.techniques} />
                          </div>
                          <StatutPicker kind="exigences" id={e.id} compact />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="small muted">Détail exigence par exigence à venir — voir le programme officiel.</p>
                  )}
                </li>
              )
            })}
          </ol>
        </section>
      )}

      <Avertissement>
        Libellés reformulés à partir du programme officiel ({r.version.dateMaj}). En cas de doute, le PDF officiel et votre professeur font
        foi.
      </Avertissement>

      <nav className="row between pager">
        {prev ? (
          <Link to={`/federations/${r.id}/${prev.id}`} className="btn">
            ← {prev.nom}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link to={`/federations/${r.id}/${next.id}`} className="btn">
            {next.nom} →
          </Link>
        )}
      </nav>
    </>
  )
}
