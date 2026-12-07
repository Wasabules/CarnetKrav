import { Link } from 'react-router'
import { exigencesOf } from '../data'
import type { Referentiel } from '../data/types'
import { avancement, useProgression } from '../progress/store'
import { Belt, ThemeChip } from './ui'

/**
 * Frise chronologique d'un référentiel : les grades dans l'ordre, les prérequis
 * de temps publiés, et le moment où chaque grand thème apparaît.
 * Verticale sur téléphone, horizontale sur grand écran (voir styles.css).
 */
export function Frise({ referentiel: r }: { referentiel: Referentiel }) {
  const p = useProgression()
  const actuel = p.parcours?.referentiel === r.id ? p.parcours.gradeActuel : undefined
  const ids = new Map<string, string[]>()
  for (const c of exigencesOf(r)) if (c.grade) ids.set(c.grade.id, [...(ids.get(c.grade.id) ?? []), c.exigence.id])

  return (
    <>
      <ol className="frise" aria-label={`Frise des grades — ${r.titre}`}>
        {r.grades.map((g) => {
          const jalons = r.jalons.filter((j) => j.grade === g.id)
          const repere = r.reperesTemps?.find((x) => x.avant === g.id)
          const exIds = ids.get(g.id) ?? []
          const av = avancement(p, exIds)
          return (
            <li key={g.id} className={`frise-item ${g.id === actuel ? 'actuel' : ''} contenu-${g.contenu}`}>
              {repere && (
                <span className="frise-repere" title={repere.texte} aria-label={repere.texte}>
                  ⏱
                </span>
              )}
              <Link to={`/federations/${r.id}/${g.id}`} className="frise-node">
                <Belt grade={g} size="lg" />
                <span className="frise-nom">{g.nom}</span>
                {g.prerequis?.age && <span className="frise-meta">{g.prerequis.age}</span>}
                {g.prerequis?.delai && <span className="frise-meta">{g.prerequis.delai}</span>}
                {g.contenu === 'club' && <span className="frise-meta muted">Programme du club</span>}
                {g.contenu !== 'club' && <span className="frise-meta muted">{g.uvs.length} UV</span>}
                {exIds.length > 0 && av > 0 && <span className="frise-av">{Math.round(av * 100)} %</span>}
                {g.id === actuel && <span className="frise-moi">Mon grade</span>}
              </Link>
              <div className="frise-jalons">
                {jalons.map((j) => (
                  <ThemeChip key={j.theme} theme={j.theme} note={j.note} />
                ))}
              </div>
            </li>
          )
        })}
      </ol>
      {r.reperesTemps?.map((x) => (
        <p key={x.avant} className="frise-note">
          ⏱ {x.texte}
        </p>
      ))}
    </>
  )
}
