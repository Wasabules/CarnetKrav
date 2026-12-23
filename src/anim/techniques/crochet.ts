import { chaine } from '../sample'
import { coudeAHauteurDuPoing, contactAtteint, mentonRentre, pivotPied } from '../regles'
import type { Clip, Contact, Variante } from '../types'
import { type Ctx, elan, img, partenaire, pasAvant, passage, pivot, PIVOT, POING, porteur, pose, pratiquant, PROTECTION, proteger, reglesProtection, texteDepart, texteRetour, variante } from './outils'

/** Crochet : patte tenue devant le visage, côté droit du partenaire, tournée vers le poing qui arrive. */
const patte = (court: number) =>
  porteur({
    avance: 0.27 + court,
    R: { pos: [-0.05, 1.45, 0.577 + court], pad: [-0.569, -0.115, 0.814], elbow: [0.5, -1, 0] },
  })

/** Orientation du poing au crochet : les deux écoles existent, en boxe comme en Krav Maga. */
const VARIANTE_POING_CROCHET: Variante = {
  id: 'poing',
  label: 'Poing',
  options: [
    {
      id: 'vertical',
      label: 'Vertical (pinte)',
      titre: 'Pouce en haut, paume tournée vers soi, comme si on tenait une pinte : le poignet reste dans l’axe.',
    },
    {
      id: 'horizontal',
      label: 'Horizontal (montre)',
      titre: 'Paume vers le sol, comme si on regardait sa montre : le coude monte à hauteur du poing.',
    },
  ],
}

/** Crochet du bras avant : pivot du pied avant, hanches et épaules tournent d'un bloc. */
export function crochet(c: Ctx): Clip {
  const g = c.garde
  const { retard, court } = elan(c)
  const T = img(0.52 + retard) // impact
  // Coude levé sur le côté, l'avant-bras « au repos » met la paume vers le sol (« montre ») ;
  // le poing vertical (« pinte ») demande de tourner l'avant-bras en supination, coude un peu plus bas.
  const vertical = variante(c, VARIANTE_POING_CROCHET) === 'vertical'
  const roll = vertical ? -89 : 0
  const impact = proteger(
    pose(g, {
      hips: { pos: [0.0, 0.87, 0.03], yaw: -52 },
      chest: { yaw: -62, pitch: 6 },
      head: { yaw: 50, pitch: 10 },
      handL: { pos: [0.15, 1.43, 0.6], roll, elbow: [1, 0.1, 0], ...POING },
      footL: pivot(g.footL, -65, 12),
      footR: pivot(g.footR, -46, 14),
    }),
    c,
    'R',
  )
  // le coude monte à hauteur du poing, le poing décrit un arc court (sans armer vers l'arrière)
  const arc = proteger(
    pose(chaine(c.depart, impact, { pieds: 0.9, bassin: 0.8, buste: 0.65, bras: 0 }), {
      handL: { pos: [0.27, 1.42, 0.5], roll: vertical ? -88 : -40, elbow: [1, 0.1, -0.2], ...POING },
    }),
    // la main arrière est déjà remontée protéger la tête
    c,
    'R',
  )
  const touche: Contact = {
    id: 'impact',
    t: T,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesL' },
    sur: { acteur: 'partenaire', repere: 'patteR' },
    recul: { acteur: 'partenaire', membre: 'handR', amplitude: 0.06 },
  }
  return {
    id: 'crochet',
    titre: 'Crochet du bras avant',
    duree: img(1.4 + retard),
    reglages: ['depart', 'hauteur'],
    variantes: [VARIANTE_POING_CROCHET, PROTECTION],
    acteurs: [
      pratiquant(
        [
          { t: 0, pose: c.depart },
          { t: 0.25, pose: c.depart },
          { t: img(T - 0.15), pose: proteger(chaine(c.depart, arc, { pieds: 0.55, bassin: 0.45, buste: 0.3, bras: 0.35 }), c, 'R', 0.7) },
          { t: img(T - 0.07), pose: arc },
          { t: T, pose: impact },
          { t: img(T + 0.05), pose: impact },
          ...passage(T + 0.24, impact, g, 0.5, c, 'R'),
          { t: img(T + 0.4), pose: g },
          { t: img(1.4 + retard), pose: g },
        ],
        // depuis une position neutre : on se pose d'abord, puis on pivote sur le pied avant
        {
          footL: pasAvant(c, img(T - 0.46), img(T - 0.17), g.footL, [
            { t: 0.25, pied: c.depart.footL },
            { t: img(T - 0.01), pied: impact.footL },
            { t: img(T + 0.05), pied: impact.footL },
            { t: img(T + 0.4), pied: g.footL },
          ]),
        },
      ),
      partenaire(patte(court), img(1.4 + retard)),
    ],
    etapes: [
      texteDepart(c, 'Distance courte : le crochet ne se donne pas de loin.'),
      {
        t: img(T - 0.16),
        titre: 'Le pied avant',
        texte: 'Le pied avant pivote sur l’avant du pied, talon vers l’extérieur, et le genou avant tourne vers l’intérieur. Les hanches lancent la rotation.',
      },
      {
        t: img(T - 0.07),
        titre: 'Le coude monte',
        texte: 'Le coude monte à hauteur du poing, sans armer vers l’arrière. Hanches et épaules tournent d’un bloc ; le bras reste plié et verrouillé.',
      },
      {
        t: T,
        titre: 'Impact',
        texte: vertical
          ? 'Bras plié à environ 90°, avant-bras parallèle au sol. Poing vertical, pouce en haut et paume tournée vers soi, comme si on tenait une pinte : le poignet reste dans l’axe. L’autre main protège la tête.'
          : 'Bras plié à environ 90°, coude à hauteur du poing. Poing horizontal, paume vers le sol, comme si on regardait sa montre. L’autre main protège la tête.',
      },
      texteRetour(c, img(T + 0.2), 'Le bras revient en garde par le même chemin, coude serré contre le corps.'),
    ],
    traces: [
      { acteur: 'pratiquant', membre: 'handL' },
      { acteur: 'pratiquant', membre: 'footL', couleur: PIVOT },
    ],
    contacts: [touche],
    regles: [
      contactAtteint(touche, 'Le poing arrive sur le côté de la patte, avec les premières phalanges'),
      pivotPied('pratiquant', 'L', 45, g.footL.yaw ?? 0, T - 0.01, T + 0.06, 'Pied avant pivoté sur l’avant du pied'),
      coudeAHauteurDuPoing('pratiquant', 'L', T - 0.01, T + 0.05),
      ...reglesProtection(c, 'R', T - 0.03, T + 0.12),
      mentonRentre('pratiquant', T - 0.02, T + 0.2),
    ],
  }
}
