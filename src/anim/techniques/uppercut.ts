import { chaine } from '../sample'
import { contactAtteint, coudeSousLePoing, mainEnGarde, mentonRentre, pivotPied } from '../regles'
import type { Clip, Contact } from '../types'
import { type Ctx, garderLaMain, partenaire, pivot, PIVOT, POING, porteur, pose, pratiquant, texteDepart, texteRetour } from './outils'

const PATTE_UPPERCUT = porteur({
  avance: 0.35,
  L: { pos: [-0.03, 1.65, 0.76], pad: [0.245, -0.84, 0.49], elbow: [0.6, -1, -0.2] },
})

export function uppercut(c: Ctx): Clip {
  const g = c.garde
  const charge = garderLaMain(
    pose(g, {
      hips: { pos: [-0.03, 0.82, 0.02], yaw: -42 },
      chest: { yaw: -32, pitch: 12, roll: 8 },
      head: { yaw: 24, pitch: 8 },
      // poing chargé devant le ventre, sans y rentrer (le contrôle des volumes le vérifie)
      handR: { pos: [-0.15, Math.min(1.24, g.handR.pos[1] - 0.1), 0.3], roll: -17, elbow: [0.15, -1, -0.15], ...POING },
      footR: pivot(g.footR, -44, 6),
    }),
    g,
    'L',
  )
  const impact = garderLaMain(
    pose(g, {
      hips: { pos: [0.02, 0.9, 0.06], yaw: 8 },
      chest: { yaw: 22, pitch: 4, roll: -4 },
      head: { yaw: -18, pitch: 10 },
      handR: { pos: [-0.01, 1.52, 0.46], roll: -89, elbow: [0.1, -1, 0], ...POING },
      footR: pivot(g.footR, 0, 28),
    }),
    g,
    'L',
    [-0.02, 0.01, -0.05],
  )
  const touche: Contact = {
    id: 'impact',
    t: 0.78,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesR' },
    sur: { acteur: 'partenaire', repere: 'patteL' },
    recul: { acteur: 'partenaire', membre: 'handL', amplitude: 0.05 },
  }
  return {
    id: 'uppercut',
    titre: 'Uppercut du bras arrière',
    duree: 1.6,
    reglages: ['depart', 'hauteur'],
    acteurs: [
      pratiquant([
        { t: 0, pose: c.depart },
        { t: 0.25, pose: c.depart },
        { t: 0.55, pose: charge, ease: 'inOut' },
        { t: 0.65, pose: chaine(charge, impact, { pieds: 0.6, bassin: 0.5, buste: 0.3, bras: 0.18 }), ease: 'in' },
        { t: 0.72, pose: chaine(charge, impact, { pieds: 0.95, bassin: 0.9, buste: 0.75, bras: 0.6 }), ease: 'linear' },
        { t: 0.78, pose: impact, ease: 'linear' }, // le poing arrive vite et s'arrête sur la cible
        { t: 0.88, pose: impact },
        { t: 1.15, pose: g, ease: 'inOut' },
        { t: 1.6, pose: g },
      ]),
      partenaire(PATTE_UPPERCUT, 1.6),
    ],
    etapes: [
      texteDepart(c, 'On est à courte distance de la cible.'),
      {
        t: 0.55,
        titre: 'Charge',
        texte: 'Les genoux fléchissent et l’épaule arrière descend légèrement. Le poing reste près du corps, sans partir vers l’arrière.',
      },
      {
        t: 0.65,
        titre: 'Poussée',
        texte: 'Le pied arrière pousse et pivote, talon vers l’extérieur ; les hanches tournent et remontent. C’est cette poussée des jambes qui fait monter le poing.',
      },
      {
        t: 0.78,
        titre: 'Impact',
        texte: 'Le poing monte vers le menton, coude sous le poing, paume tournée vers soi. Hanches et épaules ont tourné face à la cible.',
      },
      texteRetour(c, 1.0, 'Retour immédiat en garde ; la main avant est restée en protection pendant toute la frappe.'),
    ],
    traces: [
      { acteur: 'pratiquant', membre: 'handR' },
      { acteur: 'pratiquant', membre: 'footR', couleur: PIVOT },
    ],
    contacts: [touche],
    regles: [
      contactAtteint(touche, 'Le poing arrive sous la patte, avec les premières phalanges'),
      coudeSousLePoing('pratiquant', 'R', 0.76, 0.86),
      pivotPied('pratiquant', 'R', 35, g.footR.yaw ?? 0, 0.76, 0.86, 'Pied arrière pivoté sur l’avant du pied'),
      mainEnGarde('pratiquant', 'L', g, 0.5, 0.95, 'Main avant en garde, devant le visage'),
      mentonRentre('pratiquant', 0.5, 0.95),
    ],
  }
}
