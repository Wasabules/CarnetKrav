import { lazy, Suspense } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { apparitions, CATEGORIES, ORGANISATIONS, PARCOURS_BASE, TECHNIQUES_BY_ID } from '../data'
import { Avertissement, Belt, OrgBadge, StatutPicker } from '../components/ui'
import type { GardeConfig, GardeType } from '../anim/gardes'
import { camDepuis } from '../three/cameras'

const Viewer = lazy(() => import('../three/Viewer'))

/** Garde imposée par l'adresse (?depart=semi-passive&h=0.5), pour partager ou vérifier une démo. */
function gardeParam(sp: URLSearchParams): Partial<GardeConfig> | undefined {
  const depart = sp.get('depart') as GardeType | null
  const h = sp.get('h')
  if (!depart && h === null) return undefined
  return { ...(depart ? { depart } : {}), ...(h !== null ? { hauteur: Number(h) } : {}) }
}

/** Variantes d'exécution que l'adresse peut imposer (?protection=coiffe&deplacement=avance). */
const VARIANTES = ['poing', 'protection', 'deplacement', 'entree']

function variantesParam(sp: URLSearchParams): Record<string, string> | undefined {
  const v = VARIANTES.flatMap((k) => (sp.get(k) ? [[k, sp.get(k)!]] : []))
  return v.length ? Object.fromEntries(v) : undefined
}

function Liste({ titre, items, className }: { titre: string; items?: string[]; className?: string }) {
  if (!items?.length) return null
  return (
    <section className={`card ${className ?? ''}`}>
      <h2>{titre}</h2>
      <ul>
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </section>
  )
}

export default function TechniquePage() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const t = id ? TECHNIQUES_BY_ID[id] : undefined
  if (!t) return <p>Technique introuvable. <Link to="/techniques">Retour</Link></p>

  const app = apparitions(t.id)
  const premiere = app.find((a) => a.premierGrade)?.premierGrade
  const posBase = PARCOURS_BASE.indexOf(t.id)
  const suivante = posBase >= 0 ? PARCOURS_BASE[posBase + 1] : undefined
  const tParam = sp.get('t')

  return (
    <>
      <nav className="crumbs">
        <Link to="/techniques">Techniques</Link> › {CATEGORIES[t.categorie].nom}
      </nav>
      <h1>{t.nom}</h1>
      <p className="lead">{t.resume}</p>

      {t.clip ? (
        <Suspense fallback={<div className="viewer-loading">Chargement de la 3D…</div>}>
          <Viewer
            clipId={t.clip}
            ceinture={premiere?.couleur}
            initial={{
              t: tParam !== null && Number.isFinite(Number(tParam)) ? Number(tParam) : undefined,
              cam: camDepuis(sp.get('cam')),
              miroir: sp.get('miroir') === '1',
              axes: sp.get('axes') !== '0',
              garde: gardeParam(sp),
              variantes: variantesParam(sp),
            }}
          />
        </Suspense>
      ) : (
        <div className="viewer-loading">Démonstration 3D à venir pour cette technique.</div>
      )}

      <div className="row wrap between">
        <div>
          <span className="small muted">Mon avancement</span>
          <StatutPicker kind="techniques" id={t.id} />
        </div>
        {suivante && (
          <Link to={`/techniques/${suivante}`} className="btn primary">
            Suite du parcours : {TECHNIQUES_BY_ID[suivante].nom} →
          </Link>
        )}
      </div>

      <section className="card">
        <h2>Noms selon les cursus</h2>
        <ul className="alias">
          {t.alias.map((a) => (
            <li key={a.org + a.nom}>
              {a.org === 'en' ? <span className="badge">EN</span> : <OrgBadge org={a.org} />} {a.nom}
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Où elle est demandée</h2>
        {app.length === 0 && <p className="muted">Pas encore reliée à un programme (exercice d’entraînement).</p>}
        <ul className="apparitions">
          {app.map((a) => (
            <li key={a.ref.id}>
              <OrgBadge org={a.ref.org} />{' '}
              {a.premierGrade ? (
                <>
                  dès la <Belt grade={a.premierGrade} size="sm" />{' '}
                  <Link to={`/federations/${a.ref.id}/${a.premierGrade.id}`}>{a.premierGrade.nom}</Link>
                  {a.exigences.length > 1 && <span className="muted small"> ({a.exigences.length} exigences au total)</span>}
                </>
              ) : (
                <Link to={`/federations/${a.ref.id}#annexe`}>{a.ref.catalogue?.titre}</Link>
              )}
              {a.premierGrade && a.annexe && (
                <span className="muted small">
                  {' '}
                  · aussi dans <Link to={`/federations/${a.ref.id}#annexe`}>l’annexe technique</Link>
                </span>
              )}
              <span className="muted small"> — {ORGANISATIONS[a.ref.org].nom}</span>
            </li>
          ))}
        </ul>
      </section>

      {t.prerequis && (
        <p className="small">
          À connaître avant :{' '}
          {t.prerequis.map((pid, i) => (
            <span key={pid}>
              {i > 0 && ', '}
              <Link to={`/techniques/${pid}`}>{TECHNIQUES_BY_ID[pid]?.nom}</Link>
            </span>
          ))}
        </p>
      )}

      <div className="grid2">
        <Liste titre="Exécution" items={t.execution} />
        <Liste titre="Points clés" items={t.pointsCles} />
        <Liste titre="Erreurs fréquentes" items={t.erreurs} className="warn" />
        <Liste titre="S’entraîner" items={t.entrainement} />
        <Liste titre="Sécurité" items={t.securite} />
      </div>

      {t.sources && (
        <section className="card">
          <h2>Sources</h2>
          <ul>
            {t.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.titre}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!t.valide && (
        <Avertissement>
          Fiche et animation en première rédaction : elles doivent être validées par un instructeur diplômé. Votre professeur fait foi.
        </Avertissement>
      )}
    </>
  )
}
