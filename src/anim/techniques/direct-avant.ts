import { contactAtteint, mainEnGarde, mentonRentre, talonLeve } from '../regles'
import type { Clip, Contact } from '../types'
import { chaine } from '../sample'
import { avecRoll, type Ctx, elan, FACE, garderLaMain, img, partenaire, pasAvant, pivot, POING, porteur, pose, pratiquant, texteDepart, texteRetour } from './outils'

/** Cibles des pattes d'ours, exprimées dans le repère du partenaire. */
const patte = (court: number) => porteur({ R: { pos: [-0.05, 1.47, 0.34 + 0.8 * court], pad: FACE, elbow: [0.5, -1, 0] } })

export function directAvant(c: Ctx): Clip {
  const g = c.garde
  const { retard, court, bras } = elan(c)
  const depart = 0.25
  const T = img(0.45 + retard) // impact
  const impact = garderLaMain(
    pose(g, {
      hips: { pos: [0.0, 0.87, 0.06], yaw: -40 },
      chest: { yaw: -46, pitch: 8 },
      head: { yaw: 33, pitch: 10 },
      // pronation : ligne des jointures horizontale, paume vers le sol
      handL: { pos: [0.06, 1.46, 0.8], roll: 62, elbow: [0.7, -1, 0], ...POING },
      footL: pivot(g.footL, -18, 0),
      footR: pivot(g.footR, -34, 22),
    }),
    g,
    'R',
    [0, 0, 0.02],
  )
  const touche: Contact = {
    id: 'impact',
    t: T,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesL' },
    sur: { acteur: 'partenaire', repere: 'patteR' },
    recul: { acteur: 'partenaire', membre: 'handR', amplitude: 0.05 },
  }
  return {
    id: 'direct-avant',
    titre: 'Direct du bras avant (jab)',
    duree: img(1.25 + retard),
    reglages: ['depart', 'hauteur'],
    acteurs: [
      pratiquant(
        [
          { t: 0, pose: c.depart },
          { t: depart, pose: c.depart },
          // le corps part, le poing suit et passe devant : il arrive à pleine vitesse
          { t: img(T - 0.1), pose: avecRoll(chaine(c.depart, impact, { pieds: 0.5, bassin: 0.5, buste: 0.35, bras }), 'handL', 5) },
          { t: T, pose: impact },
          { t: img(T + 0.05), pose: impact },
          { t: img(T + 0.36), pose: g },
          { t: img(1.25 + retard), pose: g },
        ],
        { footL: pasAvant(c, img(T - 0.32), img(T - 0.02), g.footL, [{ t: img(T + 0.36), pied: g.footL }]) },
      ),
      partenaire(patte(court), img(1.25 + retard)),
    ],
    etapes: [
      texteDepart(c),
      {
        t: img(T - 0.12),
        titre: 'Départ',
        texte: 'Le poing avant part en premier, en ligne droite, sans armer. Le pied arrière pousse dans le sol (talon qui se lève) pour lancer le corps vers l’avant.',
      },
      {
        t: T,
        titre: 'Impact',
        texte: 'La hanche et l’épaule avant ont tourné vers la cible pour allonger le coup. Bras presque tendu, paume vers le sol, menton derrière l’épaule avant ; l’autre main reste en garde.',
      },
      texteRetour(c, img(T + 0.2), 'Le poing revient en garde par le même chemin, aussi vite qu’il est parti.'),
    ],
    traces: [{ acteur: 'pratiquant', membre: 'handL' }],
    contacts: [touche],
    regles: [
      contactAtteint(touche, 'Le poing arrive sur la patte, avec les premières phalanges'),
      mentonRentre('pratiquant', T - 0.02, T + 0.18),
      mainEnGarde('pratiquant', 'R', g, T - 0.02, T + 0.18, 'Main arrière en garde, près du visage'),
      talonLeve('pratiquant', 'R', 15, T - 0.02, T + 0.06, 'Le pied arrière pousse : talon levé'),
    ],
  }
}
