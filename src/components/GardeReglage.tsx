import type { ReactNode } from 'react'
import { hauteurCourt, TYPES_GARDE, type GardeConfig } from '../anim/gardes'

/**
 * Réglage de la garde : position de départ (passive, semi-passive, active)
 * et hauteur des poings en garde active (de la poitrine au visage).
 */
export function GardeReglage({
  value,
  onChange,
  depart = true,
  children,
}: {
  value: GardeConfig
  onChange: (g: GardeConfig) => void
  /** Afficher le choix de la position de départ (inutile pour la démo de la garde elle-même). */
  depart?: boolean
  /** Réglages propres à la technique, affichés dans le même bloc. */
  children?: ReactNode
}) {
  return (
    <div className="garde-reglage">
      {depart && (
        <div className="garde-ligne">
          <span className="garde-label">Départ</span>
          <div className="seg" role="radiogroup" aria-label="Position de départ">
            {TYPES_GARDE.map((t) => (
              <button
                key={t.id}
                role="radio"
                aria-checked={value.depart === t.id}
                className={value.depart === t.id ? 'on' : ''}
                title={`${t.nom} — ${t.resume}`}
                onClick={() => onChange({ ...value, depart: t.id })}
              >
                {t.court}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="garde-ligne">
        <label className="garde-label" htmlFor="garde-hauteur">
          Poings en garde
        </label>
        <div className="garde-hauteur">
          <input
            id="garde-hauteur"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={value.hauteur}
            onChange={(e) => onChange({ ...value, hauteur: Number(e.target.value) })}
            aria-valuetext={hauteurCourt(value.hauteur)}
          />
          <div className="garde-reperes" aria-hidden="true">
            {[
              [0, 'Poitrine'],
              [0.5, 'Épaules'],
              [1, 'Visage'],
            ].map(([h, label]) => (
              <button
                key={label}
                type="button"
                tabIndex={-1}
                className={hauteurCourt(value.hauteur) === label ? 'on' : ''}
                onClick={() => onChange({ ...value, hauteur: h as number })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {children}
    </div>
  )
}
