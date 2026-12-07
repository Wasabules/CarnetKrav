import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ORGANISATIONS, THEMES, TECHNIQUES_BY_ID } from '../data'
import type { Grade, Statut } from '../data/types'
import { setStatut, STATUTS, useProgression } from '../progress/store'

/** Petite ceinture dessinée (avec liseré pour les grades noirs). */
export function Belt({ grade, size = 'md' }: { grade: Pick<Grade, 'couleur' | 'liseré' | 'nom'>; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`belt belt-${size}`} style={{ background: grade.couleur }} title={grade.nom} aria-hidden="true">
      {grade.liseré && <span className="belt-stripe" style={{ background: grade.liseré }} />}
    </span>
  )
}

export function OrgBadge({ org }: { org: keyof typeof ORGANISATIONS }) {
  const o = ORGANISATIONS[org]
  return (
    <span className="badge org" style={{ borderColor: o.couleur, color: o.couleur }}>
      {o.sigle}
    </span>
  )
}

export function ThemeChip({ theme, note }: { theme: keyof typeof THEMES; note?: string }) {
  const t = THEMES[theme]
  return (
    <span className="chip theme" style={{ borderColor: t.couleur }} title={note}>
      <span className="dot" style={{ background: t.couleur }} />
      {t.nom}
    </span>
  )
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.round(value * 100)
  return (
    <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Avancement'}>
      <span style={{ width: `${pct}%` }} />
    </div>
  )
}

/** Sélecteur de statut : pas vu → vu → en travail → maîtrisé. */
export function StatutPicker({ kind, id, compact }: { kind: 'exigences' | 'techniques'; id: string; compact?: boolean }) {
  const p = useProgression()
  const current: Statut = p[kind][id] ?? 'non_vu'
  return (
    <div className={`statut ${compact ? 'compact' : ''}`} role="radiogroup" aria-label="Mon avancement">
      {STATUTS.map((s) => (
        <button
          key={s.id}
          role="radio"
          aria-checked={current === s.id}
          className={`st st-${s.id} ${current === s.id ? 'on' : ''}`}
          onClick={() => setStatut(kind, id, s.id)}
          title={s.label}
        >
          {compact ? s.court : s.label}
        </button>
      ))}
    </div>
  )
}

export function TechniqueChips({ ids }: { ids?: string[] }) {
  if (!ids?.length) return null
  return (
    <span className="tech-chips">
      {ids.map((id) => {
        const t = TECHNIQUES_BY_ID[id]
        if (!t) return null
        return (
          <Link key={id} to={`/techniques/${id}`} className={`chip tech ${t.clip ? 'has-3d' : ''}`}>
            {t.nom}
            {t.clip && <span className="tag3d">3D</span>}
          </Link>
        )
      })}
    </span>
  )
}

export function Avertissement({ children }: { children: ReactNode }) {
  return <p className="avertissement">{children}</p>
}
