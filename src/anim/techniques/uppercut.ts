import { chaine } from '../sample'
import { contactAtteint, coudeSousLePoing, mentonRentre, pivotPied } from '../regles'
import type { Clip, Contact } from '../types'
import { coiffee, type Ctx, elan, img, partenaire, pasAvant, passage, pivot, PIVOT, POING, porteur, pose, pratiquant, PROTECTION, proteger, reglesProtection, texteDepart, texteRetour } from './outils'

const patte = (court: number) =>
  porteur({
    avance: 0.35 + court,
    L: { pos: [-0.03, 1.65, 0.76 + court], pad: [0.245, -0.84, 0.49], elbow: [0.6, -1, -0.2] },
  })

export function uppercut(c: Ctx): Clip {
  const g = c.garde
  const { retard, court } = elan(c)
  const C = img(0.55 + retard) // charge
  const T = img(C + 0.27) // impact
  const charge = proteger(
    pose(g, {
      hips: { pos: [-0.03, 0.82, 0.02], yaw: -42 },
      chest: { yaw: -32, pitch: 12, roll: 8 },
      head: { yaw: 24, pitch: 8 },
      // poing chargé devant le ventre, sans y rentrer (le contrôle des volumes le vérifie)
      handR: { pos: [-0.15, Math.min(1.24, g.handR.pos[1] - 0.1), 0.3], roll: -17, elbow: [0.15, -1, -0.15], ...POING },
      footR: pivot(g.footR, -44, 6),
    }),
    c,
    'L',
  )
  const impact = proteger(
    pose(g, {
      hips: { pos: [0.02, 0.9, 0.06], yaw: 8 },
      chest: { yaw: 22, pitch: 4, roll: -4 },
      head: { yaw: -18, pitch: 10 },
      handR: { pos: [-0.01, 1.52, 0.46], roll: -89, elbow: [0.1, -1, 0], ...POING },
      footR: pivot(g.footR, 0, 28),
    }),
    c,
    'L',
  )
  const touche: Contact = {
    id: 'impact',
    t: T,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesR' },
    sur: { acteur: 'partenaire', repere: 'patteL' },
    recul: { acteur: 'partenaire', membre: 'handL', amplitude: 0.05 },
  }
  return {
    id: 'uppercut',
    titre: 'Uppercut du bras arrière',
    duree: img(1.7 + retard),
    reglages: ['depart', 'hauteur'],
    variantes: [PROTECTION],
    acteurs: [
      pratiquant(
        [
          { t: 0, pose: c.depart },
          { t: 0.25, pose: c.depart },
          ...passage(C - 0.2, c.depart, charge, 0.5, c, 'L', 0.8),
          { t: C, pose: charge },
          { t: img(T - 0.14), pose: proteger(chaine(charge, impact, { pieds: 0.6, bassin: 0.5, buste: 0.3, bras: 0.18 }), c, 'L') },
          { t: img(T - 0.06), pose: proteger(chaine(charge, impact, { pieds: 0.95, bassin: 0.9, buste: 0.75, bras: 0.6 }), c, 'L') },
          { t: T, pose: impact },
          { t: img(T + 0.05), pose: impact },
          ...passage(T + 0.25, impact, g, 0.5, c, 'L'),
          { t: img(T + 0.42), pose: g },
          { t: img(1.7 + retard), pose: g },
        ],
        { footL: pasAvant(c, img(C - 0.34), img(C - 0.04), g.footL, [{ t: img(1.7 + retard), pied: g.footL }]) },
      ),
      partenaire(patte(court), img(1.7 + retard)),
    ],
    etapes: [
      texteDepart(c, 'On est à courte distance de la cible.'),
      {
        t: C,
        titre: 'Charge',
        texte: 'Les genoux fléchissent et l’épaule arrière descend légèrement. Le poing reste près du corps, sans partir vers l’arrière.',
      },
      {
        t: img(T - 0.13),
        titre: 'Poussée',
        texte: 'Le pied arrière pousse et pivote, talon vers l’extérieur ; les hanches tournent et remontent. C’est cette poussée des jambes qui fait monter le poing.',
      },
      {
        t: T,
        titre: 'Impact',
        texte: 'Le poing monte vers le menton, coude sous le poing, paume tournée vers soi. Hanches et épaules ont tourné face à la cible.',
      },
      texteRetour(c, img(T + 0.22), 'Retour immédiat en garde ; la main avant a protégé la tête pendant toute la frappe.'),
    ],
    traces: [
      { acteur: 'pratiquant', membre: 'handR' },
      { acteur: 'pratiquant', membre: 'footR', couleur: PIVOT },
    ],
    contacts: [touche],
    regles: [
      contactAtteint(touche, 'Le poing arrive sous la patte, avec les premières phalanges'),
      coudeSousLePoing('pratiquant', 'R', T - 0.02, T + 0.06),
      pivotPied('pratiquant', 'R', 35, g.footR.yaw ?? 0, T - 0.02, T + 0.06, 'Pied arrière pivoté sur l’avant du pied'),
      ...reglesProtection(c, 'L', coiffee(c) ? C + 0.1 : C, T + 0.12),
      mentonRentre('pratiquant', C, T + 0.17),
    ],
  }
}
