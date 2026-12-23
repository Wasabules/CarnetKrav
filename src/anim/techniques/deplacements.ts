import { type Direction, mainEnGarde, premierPied, regle, type Regle } from '../regles'
import type { Appui, Clip, Key, Step } from '../types'
import { add, type Ctx, decaler, enGarde, img, PIVOT, pratiquant } from './outils'

/*
 * Déplacements en garde, dans les quatre directions.
 *
 * Principe demandé par l'utilisateur et retrouvé chez Max Krav Maga : le pied du côté où l'on va
 * part le premier (le pied avant tire le corps vers l'avant, le pied arrière le ramène), puis l'autre
 * rend exactement l'écart qui vient de s'ouvrir. On ne croise pas et on ne rapproche pas les pieds.
 */

interface Pas {
  id: Direction
  /** Pied qui part le premier. */
  premier: 'L' | 'R'
  dx: number
  dz: number
  titre: string
  texte: string
}

const PAS: Pas[] = [
  { id: 'avant', premier: 'L', dx: 0, dz: 0.3, titre: 'Avancer', texte: 'Le pied avant part le premier et tire le corps ; le pied arrière suit et rend le même écart.' },
  { id: 'arriere', premier: 'R', dx: 0, dz: -0.3, titre: 'Reculer', texte: 'Le pied arrière part le premier et emmène le corps ; le pied avant suit.' },
  { id: 'coteAvant', premier: 'L', dx: 0.26, dz: 0, titre: 'De côté, vers le pied avant', texte: 'À gauche pour un droitier : le pied avant part le premier, l’autre suit. Les pieds ne se croisent pas et ne se touchent pas.' },
  { id: 'coteArriere', premier: 'R', dx: -0.26, dz: 0, titre: 'De côté, vers le pied arrière', texte: 'À droite pour un droitier : le pied arrière part le premier, l’avant suit. On finit dans la même garde qu’au départ.' },
]

/** Durée d'un pas du pied, attente entre les deux pieds, arrêt en garde entre deux déplacements (s). */
const VOL = 0.24
const ENTRE = 0.05
const ARRET = 0.5
const DEBUT = 0.7

export function deplacements(c0: Ctx): Clip {
  const c = enGarde(c0)
  const g = c.garde
  const duree = VOL * 2 + ENTRE
  const keys: Key[] = [{ t: 0, pose: g }]
  const pieds: Record<'L' | 'R', Appui[]> = { L: [{ t: 0, pied: g.footL }], R: [{ t: 0, pied: g.footR }] }
  const etapes: Step[] = [{ t: 0, titre: 'En garde', texte: 'Poids réparti sur les deux pieds, talon arrière décollé, genoux souples : prêt à partir dans toutes les directions.' }]
  const regles: Regle[] = []
  let [x, z, t] = [0, 0, DEBUT]
  for (const p of PAS) {
    const [x1, z1] = [x + p.dx, z + p.dz]
    const second = p.premier === 'L' ? 'R' : 'L'
    const de = (k: 'L' | 'R', dx: number, dz: number) => {
      const f = k === 'L' ? g.footL : g.footR
      return { ...f, pos: add(f.pos, [dx, 0, dz]) }
    }
    const fin = img(t + duree)
    pieds[p.premier].push({ t, pied: de(p.premier, x, z) }, { t: img(t + VOL), pied: de(p.premier, x1, z1) })
    pieds[second].push({ t: img(t + VOL + ENTRE), pied: de(second, x, z) }, { t: fin, pied: de(second, x1, z1) })
    // le corps part avec le premier pied et arrive avec le second
    keys.push({ t: img(t - 0.06), pose: decaler(g, x, z) }, { t: img(fin + 0.08), pose: decaler(g, x1, z1) })
    // premier pied en l'air : on voit lequel part
    etapes.push({ t: img(t + VOL / 2), titre: p.titre, texte: p.texte })
    regles.push(
      premierPied('pratiquant', p.premier, fin, img(fin + 0.3), img(t - 0.1), p.id),
      regle(`meme-garde-${p.id}`, 'Même écart entre les pieds après le déplacement', img(fin + 0.02), img(fin + 0.3), (k) => {
        const [a, b] = [k.scene(0).get('pratiquant')!.local, k.scene(k.t).get('pratiquant')!.local]
        const e = Math.hypot(b.balleL.x - b.balleR.x - (a.balleL.x - a.balleR.x), b.balleL.z - b.balleR.z - (a.balleL.z - a.balleR.z))
        return { ok: e < 0.02, detail: `écart changé de ${(e * 100).toFixed(1)} cm` }
      }),
    )
    ;[x, z, t] = [x1, z1, img(fin + ARRET)]
  }
  const total = img(t + 0.1)
  keys.push({ t: total, pose: g })
  regles.push(
    regle('tete-stable', 'La tête reste à la même hauteur : on glisse, on ne saute pas', 0, total, (k) => {
      const d = k.scene(k.t).get('pratiquant')!.local.head.y - k.scene(0).get('pratiquant')!.local.head.y
      return { ok: Math.abs(d) < 0.04, detail: `${(d * 100).toFixed(1)} cm` }
    }),
    mainEnGarde('pratiquant', 'L', g, 0, total, 'Main avant en garde pendant tout le déplacement'),
    mainEnGarde('pratiquant', 'R', g, 0, total, 'Main arrière en garde pendant tout le déplacement'),
  )
  return {
    id: 'deplacements',
    titre: 'Déplacements en garde',
    duree: total,
    reglages: ['hauteur'],
    acteurs: [pratiquant(keys, { footL: pieds.L, footR: pieds.R })],
    etapes,
    traces: [
      { acteur: 'pratiquant', membre: 'footL' },
      { acteur: 'pratiquant', membre: 'footR', couleur: PIVOT },
    ],
    regles,
  }
}
