import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { exigencesOf, ORGANISATIONS, REFERENTIEL_BY_ID, REFERENTIELS, TECHNIQUES_BY_ID } from '../data'
import { hauteurTexte, TYPE_GARDE_BY_ID } from '../anim/gardes'
import { GardeReglage } from '../components/GardeReglage'
import { Belt, ProgressBar } from '../components/ui'
import {
  avancement,
  exportJSON,
  gardeDe,
  importJSON,
  reset,
  setGarde,
  setParcours,
  STATUTS,
  useProgression,
} from '../progress/store'

export default function ProgressionPage() {
  const p = useProgression()
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string>()
  const ref = p.parcours ? REFERENTIEL_BY_ID[p.parcours.referentiel] : undefined

  const telecharger = () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `carnet-krav-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const importer = async (f: File) => {
    const res = importJSON(await f.text())
    setMessage(res.ok ? 'Progression importée.' : res.erreur)
  }

  const techniques = Object.entries(p.techniques)

  return (
    <>
      <h1>Ma progression</h1>
      <p className="muted">Tout est enregistré dans ce navigateur, sur cet appareil. Exportez un fichier pour le sauvegarder ou changer d’appareil.</p>

      <section className="card">
        <h2>Mon cursus</h2>
        <div className="filters">
          <select
            value={p.parcours?.referentiel ?? ''}
            onChange={(e) => setParcours(e.target.value ? { referentiel: e.target.value } : undefined)}
            aria-label="Cursus suivi"
          >
            <option value="">— Choisir un cursus —</option>
            {REFERENTIELS.map((r) => (
              <option key={r.id} value={r.id}>
                {ORGANISATIONS[r.org].sigle} — {r.titre}
              </option>
            ))}
          </select>
          {ref && (
            <select
              value={p.parcours?.gradeActuel ?? ''}
              onChange={(e) => setParcours({ referentiel: ref.id, gradeActuel: e.target.value || undefined })}
              aria-label="Grade actuel"
            >
              <option value="">— Grade actuel —</option>
              {ref.grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nom}
                </option>
              ))}
            </select>
          )}
        </div>
        {ref && (
          <ul className="progress-list">
            {ref.grades.map((g) => {
              const ids = exigencesOf(ref)
                .filter((c) => c.grade?.id === g.id)
                .map((c) => c.exigence.id)
              return (
                <li key={g.id} className={g.id === p.parcours?.gradeActuel ? 'actuel' : ''}>
                  <Belt grade={g} size="sm" />
                  <Link to={`/federations/${ref.id}/${g.id}`}>{g.nom}</Link>
                  {ids.length ? <ProgressBar value={avancement(p, ids)} label={g.nom} /> : <span className="muted small">pas d’exigence détaillée</span>}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Ma garde</h2>
        <p className="muted small">
          Les démonstrations 3D partent de cette position et reviennent dans votre garde active. Réglez-la comme on vous l’enseigne en club.
        </p>
        <GardeReglage value={gardeDe(p)} onChange={setGarde} />
        <p className="small">
          <strong>{TYPE_GARDE_BY_ID[gardeDe(p).depart].nom}</strong> — {TYPE_GARDE_BY_ID[gardeDe(p).depart].resume}{' '}
          {gardeDe(p).depart === 'active' ? 'Poings' : 'Après la frappe, garde active avec les poings'} {hauteurTexte(gardeDe(p).hauteur)}.
        </p>
      </section>

      <section className="card">
        <h2>Techniques suivies</h2>
        {techniques.length === 0 ? (
          <p className="muted">Aucune pour l’instant : indiquez votre avancement sur la page d’une technique.</p>
        ) : (
          <ul>
            {techniques.map(([id, st]) => (
              <li key={id}>
                <Link to={`/techniques/${id}`}>{TECHNIQUES_BY_ID[id]?.nom ?? id}</Link> —{' '}
                <span className={`st-mini st-${st}`}>{STATUTS.find((s) => s.id === st)?.label}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Sauvegarde</h2>
        <div className="row wrap">
          <button className="btn" onClick={telecharger}>
            Exporter (fichier)
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Importer…
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void importer(f)
              e.target.value = ''
            }}
          />
          <button
            className="btn danger"
            onClick={() => {
              if (confirm('Effacer toute la progression enregistrée dans ce navigateur ?')) reset()
            }}
          >
            Tout effacer
          </button>
        </div>
        {message && <p className="small">{message}</p>}
        {p.majLe && <p className="small muted">Dernière modification : {new Date(p.majLe).toLocaleString('fr-FR')}</p>}
      </section>
    </>
  )
}
