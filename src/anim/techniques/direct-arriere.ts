import { chaine } from '../sample'
import { contactAtteint, mentonRentre, pivotPied, rotationHanches } from '../regles'
import type { Clip, Contact } from '../types'
import { avecRoll, type Ctx, elan, FACE, img, partenaire, pasAvant, passage, pivot, PIVOT, POING, porteur, pose, pratiquant, PROTECTION, proteger, reglesProtection, texteDepart, texteRetour } from './outils'

const patte = (court: number) => porteur({ L: { pos: [0.03, 1.47, 0.34 + 0.8 * court], pad: FACE, elbow: [0.5, -1, 0] } })

export function directArriere(c: Ctx): Clip {
  const g = c.garde
  const { retard, court, bras } = elan(c)
  const T = img(0.57 + retard) // impact
  const impact = proteger(
    pose(g, {
      hips: { pos: [0.03, 0.86, 0.08], yaw: 12 },
      chest: { yaw: 30, pitch: 12 },
      head: { yaw: -24, pitch: 10 },
      handR: { pos: [-0.04, 1.46, 0.795], roll: 57, elbow: [0.7, -1, 0], ...POING },
      footL: pivot(g.footL, -12, 0),
      footR: pivot(g.footR, 6, 34),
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
    recul: { acteur: 'partenaire', membre: 'handL', amplitude: 0.06 },
  }
  return {
    id: 'direct-arriere',
    titre: 'Direct du bras arrière (cross)',
    duree: img(1.47 + retard),
    reglages: ['depart', 'hauteur'],
    variantes: [PROTECTION],
    acteurs: [
      pratiquant(
        [
          { t: 0, pose: c.depart },
          { t: 0.25, pose: c.depart },
          // chaîne : pied et bassin d'abord, puis épaules, le poing arrive en dernier
          { t: img(T - 0.16), pose: proteger(chaine(c.depart, impact, { pieds: 0.5, bassin: 0.35, buste: 0.18, bras: bras - 0.22 }), c, 'L', 0.7) },
          { t: img(T - 0.07), pose: proteger(avecRoll(chaine(c.depart, impact, { pieds: 0.95, bassin: 0.85, buste: 0.7, bras: bras + 0.24 }), 'handR', 24), c, 'L') },
          { t: T, pose: impact },
          { t: img(T + 0.05), pose: impact },
          ...passage(T + 0.25, impact, g, 0.5, c, 'L'),
          { t: img(T + 0.42), pose: g },
          { t: img(1.47 + retard), pose: g },
        ],
        // depuis une position neutre, le pied avant se pose avant que le poing parte
        { footL: pasAvant(c, img(T - 0.42), img(T - 0.12), impact.footL, [{ t: 0.25, pied: c.depart.footL }, { t: T, pied: impact.footL }, { t: img(T + 0.05), pied: impact.footL }, { t: img(T + 0.42), pied: g.footL }]) },
      ),
      partenaire(patte(court), img(1.47 + retard)),
    ],
    etapes: [
      texteDepart(c),
      {
        t: img(T - 0.2),
        titre: 'Le pied arrière',
        texte: 'Tout part du sol : le pied arrière pousse et pivote sur l’avant du pied, talon vers l’extérieur, et le genou arrière tourne vers l’intérieur.',
      },
      {
        t: img(T - 0.1),
        titre: 'Hanches puis épaules',
        texte: 'La hanche arrière avance vers la cible, les épaules suivent : le bras ne fait que transmettre cette rotation. Le poing part en dernier.',
      },
      {
        t: T,
        titre: 'Impact',
        texte: 'Hanches et épaules face à la cible, poing en ligne droite, paume vers le sol. Le poids passe sur la jambe avant ; la main avant est revenue protéger la tête.',
      },
      texteRetour(c, img(T + 0.22), 'Les hanches ramènent le bras en garde : on ne laisse pas le bras tendu.'),
    ],
    traces: [
      { acteur: 'pratiquant', membre: 'handR' },
      { acteur: 'pratiquant', membre: 'footR', couleur: PIVOT },
    ],
    contacts: [touche],
    regles: [
      contactAtteint(touche, 'Le poing arrive sur la patte, avec les premières phalanges'),
      pivotPied('pratiquant', 'R', 40, g.footR.yaw ?? 0, T - 0.01, T + 0.08, 'Pied arrière pivoté sur l’avant du pied'),
      rotationHanches('pratiquant', 35, g.hips.yaw ?? 0, T - 0.01, T + 0.08, 'Hanches tournées vers la cible'),
      ...reglesProtection(c, 'L', T - 0.03, T + 0.12),
      mentonRentre('pratiquant', T - 0.02, T + 0.2),
    ],
  }
}
