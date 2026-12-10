import { chaine } from '../sample'
import { contactAtteint, mainEnGarde, mentonRentre, pivotPied, rotationHanches } from '../regles'
import type { Clip, Contact } from '../types'
import { avecRoll, type Ctx, FACE, garderLaMain, partenaire, pivot, PIVOT, POING, porteur, pose, pratiquant, texteDepart, texteRetour } from './outils'

const PATTE_DIRECT_ARRIERE = porteur({ L: { pos: [0.03, 1.49, 0.4], pad: FACE, elbow: [0.5, -1, 0] } })

export function directArriere(c: Ctx): Clip {
  const g = c.garde
  const impact = garderLaMain(
    pose(g, {
      hips: { pos: [0.03, 0.86, 0.08], yaw: 12 },
      chest: { yaw: 30, pitch: 10 },
      head: { yaw: -24, pitch: 10 },
      handR: { pos: [-0.04, 1.47, 0.75], roll: 62, elbow: [0.4, -1, 0], ...POING },
      footL: pivot(g.footL, -12, 0),
      footR: pivot(g.footR, 6, 34),
    }),
    g,
    'L',
    [-0.02, 0.01, -0.04],
  )
  const touche: Contact = {
    id: 'impact',
    t: 0.48,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesR' },
    sur: { acteur: 'partenaire', repere: 'patteL' },
    recul: { acteur: 'partenaire', membre: 'handL', amplitude: 0.06 },
  }
  return {
    id: 'direct-arriere',
    titre: 'Direct du bras arrière (cross)',
    duree: 1.4,
    reglages: ['depart', 'hauteur'],
    acteurs: [
      pratiquant([
        { t: 0, pose: c.depart },
        { t: 0.25, pose: c.depart },
        // chaîne : pied et bassin d'abord, puis épaules, le poing arrive en dernier
        { t: 0.33, pose: chaine(c.depart, impact, { pieds: 0.55, bassin: 0.4, buste: 0.2, bras: 0.06 }), ease: 'in' },
        { t: 0.41, pose: avecRoll(chaine(c.depart, impact, { pieds: 0.95, bassin: 0.85, buste: 0.7, bras: 0.45 }), 'handR', 24), ease: 'linear' },
        { t: 0.48, pose: impact, ease: 'linear' }, // le poing arrive vite et s'arrête sur la cible
        { t: 0.58, pose: impact },
        { t: 0.88, pose: g, ease: 'inOut' },
        { t: 1.4, pose: g },
      ]),
      partenaire(PATTE_DIRECT_ARRIERE, 1.4),
    ],
    etapes: [
      texteDepart(c),
      {
        t: 0.28,
        titre: 'Le pied arrière',
        texte: 'Tout part du sol : le pied arrière pousse et pivote sur l’avant du pied, talon vers l’extérieur, et le genou arrière tourne vers l’intérieur.',
      },
      {
        t: 0.38,
        titre: 'Hanches puis épaules',
        texte: 'La hanche arrière avance vers la cible, les épaules suivent : le bras ne fait que transmettre cette rotation. Le poing part en dernier.',
      },
      {
        t: 0.48,
        titre: 'Impact',
        texte: 'Hanches et épaules face à la cible, poing en ligne droite, paume vers le sol. Le poids passe sur la jambe avant ; la main avant reste en garde, un peu ramenée.',
      },
      texteRetour(c, 0.7, 'Les hanches ramènent le bras en garde : on ne laisse pas le bras tendu.'),
    ],
    traces: [
      { acteur: 'pratiquant', membre: 'handR' },
      { acteur: 'pratiquant', membre: 'footR', couleur: PIVOT },
    ],
    contacts: [touche],
    regles: [
      contactAtteint(touche, 'Le poing arrive sur la patte, avec les premières phalanges'),
      pivotPied('pratiquant', 'R', 40, g.footR.yaw ?? 0, 0.46, 0.58, 'Pied arrière pivoté sur l’avant du pied'),
      rotationHanches('pratiquant', 35, g.hips.yaw ?? 0, 0.46, 0.58, 'Hanches tournées vers la cible'),
      mainEnGarde('pratiquant', 'L', g, 0.46, 0.7, 'Main avant en garde, devant le visage'),
      mentonRentre('pratiquant', 0.46, 0.7),
    ],
  }
}
