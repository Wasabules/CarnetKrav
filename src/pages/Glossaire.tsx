import { useState } from 'react'
import { Link } from 'react-router'
import { GLOSSAIRE, normalize, TECHNIQUES_BY_ID } from '../data'

const STATUT = {
  verifie: { label: 'Vérifié', cls: 'ok' },
  usage: { label: 'Usage courant', cls: 'info' },
  'a-ecarter': { label: 'À écarter', cls: 'bad' },
} as const

const LANGUE = { fr: 'Français', he: 'Hébreu', en: 'Anglais' }

export default function Glossaire() {
  const [q, setQ] = useState('')
  const nq = normalize(q)
  const liste = [...GLOSSAIRE]
    .sort((a, b) => a.terme.localeCompare(b.terme, 'fr'))
    .filter((t) => !nq || normalize(`${t.terme} ${t.translit ?? ''} ${t.definition}`).includes(nq))

  return (
    <>
      <h1>Glossaire</h1>
      <p className="muted">
        Les programmes français sont rédigés en français : l’hébreu y est rare (« Krav Maga », « darga »). Chaque terme indique s’il est
        vérifié, simplement courant en club, ou à écarter.
      </p>
      <input className="search-input" type="search" placeholder="Filtrer…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filtrer le glossaire" />
      <dl className="glossaire">
        {liste.map((t) => (
          <div key={t.id} id={t.id} className="card terme">
            <dt>
              <strong>{t.terme}</strong>
              {t.hebreu && (
                <span className="hebreu" lang="he" dir="rtl">
                  {t.hebreu}
                </span>
              )}
              {t.translit && <span className="muted small">[{t.translit}]</span>}
              <span className="badge">{LANGUE[t.langue]}</span>
              <span className={`badge statut-${STATUT[t.statut].cls}`}>{STATUT[t.statut].label}</span>
            </dt>
            <dd>
              <p>{t.definition}</p>
              {t.techniques && (
                <p className="small">
                  Voir :{' '}
                  {t.techniques.map((id, i) => (
                    <span key={id}>
                      {i > 0 && ', '}
                      <Link to={`/techniques/${id}`}>{TECHNIQUES_BY_ID[id]?.nom}</Link>
                    </span>
                  ))}
                </p>
              )}
              {t.source && (
                <p className="small muted">
                  Source :{' '}
                  <a href={t.source.url} target="_blank" rel="noreferrer">
                    {t.source.titre}
                  </a>
                </p>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}
