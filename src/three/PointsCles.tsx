import { useMemo } from 'react'
import type { Regle } from '../anim/regles'
import { lecteurScene } from '../anim/scene'
import type { Clip } from '../anim/types'

/*
 * Points clés de la technique : chaque règle pédagogique est vérifiée par le moteur sur
 * toute sa fenêtre (menton rentré, main en garde, pivot, face de blocage…). Le point
 * s'allume pendant le moment de l'animation où il s'applique.
 */

interface Bilan {
  id: string
  texte: string
  /** Moments où le point s'applique (un par frappe dans un enchaînement). */
  fenetres: [number, number][]
  ok: boolean
  detail?: string
}

const PAS = 0.02

function verifier(clip: Clip, r: Regle, lire: ReturnType<typeof lecteurScene>): { ok: boolean; detail?: string } {
  for (let t = r.de; t <= r.a + 1e-9; t += PAS) {
    const res = r.verifier({ clip, t: Math.min(t, r.a), scene: lire })
    if (!res.ok) return res
  }
  return { ok: true }
}

/** Une ligne par point clé : dans un enchaînement, le même point revient à chaque frappe. */
function bilans(clip: Clip): Bilan[] {
  const lire = lecteurScene(clip)
  const parTexte = new Map<string, Bilan>()
  for (const r of clip.regles ?? []) {
    const res = verifier(clip, r, lire)
    const b = parTexte.get(r.texte)
    if (!b) parTexte.set(r.texte, { id: r.id, texte: r.texte, fenetres: [[r.de, r.a]], ...res })
    else {
      b.fenetres.push([r.de, r.a])
      if (b.ok && !res.ok) Object.assign(b, res)
    }
  }
  return [...parTexte.values()]
}

/** Le point reste allumé un court instant après sa fenêtre, le temps de le lire. */
const actif = (b: Bilan, t: number) => b.fenetres.some(([de, a]) => t >= de - 0.02 && t <= a + 0.25)

export function PointsCles({ clip, t }: { clip: Clip; t: number }) {
  const liste = useMemo(() => bilans(clip), [clip])
  if (liste.length === 0) return null
  return (
    <div className="points-cles" aria-label="Points clés vérifiés">
      <span className="points-cles-titre">Points clés</span>
      <ul>
        {liste.map((b) => (
          <li key={b.id} className={`${b.ok ? 'ok' : 'ko'}${actif(b, t) ? ' actif' : ''}`}>
            <span aria-hidden="true">{b.ok ? '✓' : '✗'}</span> {b.texte}
            {!b.ok && b.detail && <em> — {b.detail}</em>}
          </li>
        ))}
      </ul>
    </div>
  )
}
