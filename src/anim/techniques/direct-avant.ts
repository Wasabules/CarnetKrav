import { contactAtteint, mainEnGarde, mentonRentre, talonLeve } from '../regles'
import type { Clip, Contact } from '../types'
import { type Ctx, FACE, garderLaMain, partenaire, pivot, POING, porteur, pose, pratiquant, texteDepart, texteRetour, trajet } from './outils'

/** Cibles des pattes d'ours, exprimées dans le repère du partenaire. */
const PATTE_DIRECT_AVANT = porteur({ R: { pos: [-0.05, 1.49, 0.38], pad: FACE, elbow: [0.5, -1, 0] } })

export function directAvant(c: Ctx): Clip {
  const g = c.garde
  const impact = garderLaMain(
    pose(g, {
      hips: { pos: [0.0, 0.87, 0.06], yaw: -40 },
      chest: { yaw: -46, pitch: 8 },
      head: { yaw: 33, pitch: 10 },
      // pronation : ligne des jointures horizontale, paume vers le sol
      handL: { pos: [0.06, 1.47, 0.76], roll: 64, elbow: [0.4, -1, 0], ...POING },
      footL: pivot(g.footL, -18, 0),
      footR: pivot(g.footR, -34, 22),
    }),
    g,
    'R',
    [0, 0, 0.02],
  )
  const touche: Contact = {
    id: 'impact',
    t: 0.42,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesL' },
    sur: { acteur: 'partenaire', repere: 'patteR' },
    recul: { acteur: 'partenaire', membre: 'handR', amplitude: 0.05 },
  }
  return {
    id: 'direct-avant',
    titre: 'Direct du bras avant (jab)',
    duree: 1.2,
    reglages: ['depart', 'hauteur'],
    acteurs: [
      pratiquant([
        { t: 0, pose: c.depart },
        { t: 0.25, pose: c.depart },
        { t: 0.34, pose: trajet(c.depart, impact, 0.55, 'handL', 5), ease: 'in' },
        { t: 0.42, pose: impact, ease: 'linear' }, // le poing arrive vite et s'arrête sur la cible
        { t: 0.5, pose: impact },
        { t: 0.75, pose: g, ease: 'inOut' },
        { t: 1.2, pose: g },
      ]),
      partenaire(PATTE_DIRECT_AVANT, 1.2),
    ],
    etapes: [
      texteDepart(c),
      {
        t: 0.3,
        titre: 'Départ',
        texte: 'Le poing avant part en premier, en ligne droite, sans armer. Le pied arrière pousse dans le sol (talon qui se lève) pour lancer le corps vers l’avant.',
      },
      {
        t: 0.42,
        titre: 'Impact',
        texte: 'La hanche et l’épaule avant ont tourné vers la cible pour allonger le coup. Bras presque tendu, paume vers le sol, menton derrière l’épaule avant ; l’autre main reste en garde.',
      },
      texteRetour(c, 0.6, 'Le poing revient en garde par le même chemin, aussi vite qu’il est parti.'),
    ],
    traces: [{ acteur: 'pratiquant', membre: 'handL' }],
    contacts: [touche],
    regles: [
      contactAtteint(touche, 'Le poing arrive sur la patte, avec les premières phalanges'),
      mentonRentre('pratiquant', 0.4, 0.6),
      mainEnGarde('pratiquant', 'R', g, 0.4, 0.6, 'Main arrière en garde, près du visage'),
      talonLeve('pratiquant', 'R', 15, 0.4, 0.5, 'Le pied arrière pousse : talon levé'),
    ],
  }
}
