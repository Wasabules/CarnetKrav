import { gardePassive, gardeSemiPassive, hauteurTexte } from '../gardes'
import { enEquilibre, mainEnGarde, mentonRentre, talonLeve } from '../regles'
import type { Clip } from '../types'
import { add, pose, pratiquant, type Ctx } from './outils'

/** Les trois gardes, de la plus discrète à la plus prête. */
export function garde(c: Ctx): Clip {
  const passive = gardePassive()
  const semi = gardeSemiPassive()
  const active = c.garde
  const inspire = pose(active, {
    hips: { pos: add(active.hips.pos, [0, -0.012, 0.005]) },
    chest: { pitch: (active.chest.pitch ?? 0) + 1 },
    handL: { pos: add(active.handL.pos, [0, -0.01, 0]) },
    handR: { pos: add(active.handR.pos, [0, -0.01, 0]) },
  })
  return {
    id: 'garde',
    titre: 'Position de garde',
    duree: 4.4,
    reglages: ['hauteur'],
    acteurs: [
      pratiquant([
        { t: 0, pose: passive },
        { t: 0.8, pose: passive },
        { t: 1.5, pose: semi, ease: 'inOut' },
        { t: 2.3, pose: semi },
        { t: 3.0, pose: active, ease: 'inOut' },
        { t: 3.7, pose: inspire },
        { t: 4.4, pose: active },
      ]),
    ],
    etapes: [
      {
        t: 0,
        titre: 'Garde passive (position neutre)',
        texte: 'Debout, détendu, pieds à largeur des hanches, mains basses. C’est la situation de surprise : rien n’annonce qu’on est prêt.',
      },
      {
        t: 1.1,
        titre: 'Garde semi-passive',
        texte: 'Petit pas en avant du pied gauche, poids sur l’avant des pieds. Mains ouvertes devant la poitrine, paumes vers l’avant : on se protège sans paraître agressif.',
      },
      {
        t: 2.7,
        titre: 'Garde active',
        texte: `Poings fermés ${hauteurTexte(c.cfg.hauteur)}, coudes près du corps pour couvrir les côtes. Pied arrière en diagonale, talon légèrement décollé, genoux souples.`,
      },
      { t: 3.5, titre: 'La tête', texte: 'Menton rentré, regard sur l’adversaire. La hauteur des poings dépend des clubs : réglez-la comme on vous l’enseigne.' },
    ],
    regles: [
      enEquilibre('pratiquant', 0, 4.4),
      mentonRentre('pratiquant', 3.0, 4.4),
      mainEnGarde('pratiquant', 'L', active, 3.0, 4.4, `Poing avant ${hauteurTexte(c.cfg.hauteur)}`, 0.03),
      mainEnGarde('pratiquant', 'R', active, 3.0, 4.4, `Poing arrière ${hauteurTexte(c.cfg.hauteur)}, près du menton`, 0.03),
      talonLeve('pratiquant', 'R', 5, 3.0, 4.4, 'Talon arrière légèrement décollé'),
    ],
  }
}
