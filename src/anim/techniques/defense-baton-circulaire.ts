import { orienterObjet } from '../objets'
import { contactAtteint, faceDeBlocage, mentonRentre } from '../regles'
import { mixPose } from '../sample'
import type { Clip, Contact, Pose, Vec3 } from '../types'
import { pied, pivot, pose, POING, type Ctx } from './outils'
import { attaquantPret, BATON, batonLoinDeLaTete, ID_BATON, onRentre, PIEDS_ATTAQUANT, pisteAttaquant, surprise } from './outils-baton'

/*
 * Défense contre un coup de bâton circulaire, sur le côté, vers la tête.
 *
 * Telle qu'elle est enseignée dans le club de l'utilisateur (à faire valider) : l'attaquant
 * (droitier) frappe à l'horizontale vers la tête, le coup arrive sur notre gauche. On rentre
 * dans l'attaquant, on pose les DEUX avant-bras, faces musculaires devant, sur son avant-bras et
 * son bras (jamais l'arête de l'os) ; la main gauche saisit le poignet armé ; le poing droit
 * remonte vers son visage.
 *
 * L'attaquant avance d'un pas en frappant (à faire valider). Le coup « par le haut » a une autre
 * défense (voir defense-baton-haut.ts).
 */

const ATTAQUANT_Z = 1.48

export function defenseBatonCirculaire(c: Ctx): Clip {
  const d = c.depart
  const { pres, reaction } = surprise(c)
  const Z = ATTAQUANT_Z - pres
  // instants : les deux avant-bras portent ; le poignet est saisi ; le poing arrive au visage ; fin
  const E = 1.12
  const S = 1.5
  const P = 2.0
  const FIN = 2.7

  // --- Attaquant (son repère : il regarde vers nous) --------------------------------------------
  const pret = attaquantPret()
  // armé : le bras s'ouvre sur sa droite, coude à hauteur d'épaule, poids sur le pied arrière
  const arme = orienterObjet(
    pose(pret, {
      hips: { pos: [-0.03, 0.91, -0.03], yaw: -28 },
      chest: { yaw: -40, pitch: 0 },
      head: { yaw: 34, pitch: 4 },
      handL: { pos: [0.16, 1.28, 0.4] },
      handR: { pos: [-0.45, 1.58, -0.02], elbow: [1, -0.2, -0.3], ...POING },
    }),
    'handR',
    [0.2, 0.9, -0.5],
  )
  // il avance et frappe à hauteur de tête ; le bâton traîne encore derrière la main
  const avance = pied(0.22, 0.56, 4)
  const frappe = orienterObjet(
    pose(pret, {
      hips: { pos: [0.02, 0.88, 0.34], yaw: 4, pitch: 6 },
      chest: { yaw: 6, pitch: 7 },
      head: { yaw: -2, pitch: 4 },
      handL: { pos: [0.27, 1.12, 0.56] },
      handR: { pos: [-0.46, 1.52, 0.74], elbow: [1, -0.35, 0.1], ...POING },
      footL: avance,
    }),
    'handR',
    [-0.8, 0.5, -0.3],
  )
  // arrêté net : le bras ne passe plus, le bâton part vers l'extérieur
  const bloque = orienterObjet(
    pose(frappe, {
      hips: { pos: [0.02, 0.87, 0.33], yaw: 7, pitch: 9 },
      chest: { yaw: 8, pitch: 6 },
      handR: { pos: [-0.48, 1.49, 0.73], elbow: [1, -0.4, 0.1], ...POING },
    }),
    'handR',
    [-0.9, 0.25, 0.3],
  )
  // poignet tenu : il est tiré vers le bas et vers l'extérieur
  const tenu = orienterObjet(
    pose(bloque, {
      hips: { pos: [0.01, 0.86, 0.32], yaw: 9, pitch: 10 },
      chest: { yaw: 12, pitch: 10 },
      head: { yaw: -6, pitch: 2 },
      handR: { pos: [-0.5, 1.34, 0.72], elbow: [0.9, -0.8, 0], ...POING },
      footR: pied(-0.2, 0.0, -24, 10),
    }),
    'handR',
    [-0.9, -0.3, 0.3],
  )
  const attaquant = pisteAttaquant(
    Z,
    [
      { t: 0, pose: pret },
      { t: 0.2, pose: pret },
      { t: 0.68, pose: arme },
      { t: 0.74, pose: arme },
      { t: E, pose: frappe },
      { t: E + 0.16, pose: bloque },
      { t: S, pose: tenu },
      { t: FIN, pose: tenu },
    ],
    {
      footL: [
        { t: 0, pied: PIEDS_ATTAQUANT.gauche },
        { t: 0.62, pied: PIEDS_ATTAQUANT.gauche },
        { t: 1.0, pied: avance },
        { t: FIN, pied: avance },
      ],
      footR: [
        { t: 0, pied: PIEDS_ATTAQUANT.droit },
        { t: 0.7, pied: PIEDS_ATTAQUANT.droit },
        { t: E, pied: pivot(PIEDS_ATTAQUANT.droit, -8, 26) },
        { t: E + 0.1, pied: pivot(PIEDS_ATTAQUANT.droit, -8, 26) },
        { t: E + 0.44, pied: tenu.footR },
        { t: FIN, pied: tenu.footR },
      ],
    },
  )

  // --- Défenseur --------------------------------------------------------------------------------
  const en = (x: number, y: number, z: number): Vec3 => [x, y, z - pres]
  const devant = pied(0.24, 0.76 - pres, 14)
  const derriere = pied(-0.12, 0.22 - pres, 0, 16)
  // on rentre, tourné vers le bras armé, les deux avant-bras levés devant soi
  const deuxAvantBras: Pose = {
    hips: { pos: en(0.06, 0.84, 0.48), yaw: 26, pitch: 20 },
    chest: { yaw: 40, pitch: 10 },
    head: { yaw: -34, pitch: 14 },
    handL: { pos: en(0.38, 1.57, 0.7), roll: 0, elbow: [0.3, -1, 0.1], main: 'ouverte' },
    handR: { pos: en(0.2, 1.54, 0.9), roll: 0, elbow: [0.1, -1, 0.2], main: 'ouverte' },
    footL: devant,
    footR: derriere,
  }
  const monte = pose(mixPose(d, deuxAvantBras, 0.5), {
    handL: { pos: en(0.24, 1.46, 0.6), roll: 0, elbow: [0.4, -1, 0.1], main: 'ouverte' },
    handR: { pos: en(0.0, 1.46, 0.66), roll: 0, elbow: [0.3, -1, 0.1], main: 'ouverte' },
  })
  // la main gauche glisse jusqu'au poignet et le saisit ; l'avant-bras droit reste sur le bras
  const saisie = pose(deuxAvantBras, {
    hips: { pos: en(0.05, 0.84, 0.5), yaw: 20, pitch: 8 },
    chest: { yaw: 32, pitch: 10 },
    head: { yaw: -26, pitch: 15 },
    handL: { pos: en(0.4, 1.36, 0.74), roll: 0, elbow: [0.6, -1, 0], main: 'saisie' },
  })
  // …en restant à l'intérieur du bras armé, coude vers le bas
  const glisse = pose(mixPose(deuxAvantBras, saisie, 0.5), {
    handL: { pos: en(0.3, 1.43, 0.67), roll: 0, elbow: [0.4, -1, -0.1], main: 'ouverte' },
  })
  // le poing droit descend un peu, coude près du corps…
  const armeR = pose(saisie, {
    hips: { pos: en(0.05, 0.83, 0.5), yaw: 14, pitch: 7 },
    chest: { yaw: 14, pitch: 11 },
    head: { yaw: -10, pitch: 15 },
    handR: { pos: en(-0.15, 1.2, 0.75), roll: -50, elbow: [0.3, -1, -0.4], ...POING },
  })
  // …et remonte au visage, poussé par la hanche
  const poing = pose(armeR, {
    hips: { pos: en(0.04, 0.86, 0.54), yaw: 26, pitch: 5 },
    chest: { yaw: 36, pitch: 7, roll: -3 },
    head: { yaw: -30, pitch: 14 },
    handR: { pos: en(-0.01, 1.46, 0.94), roll: -80, elbow: [0.1, -1, 0], ...POING },
    footR: pied(-0.12, 0.22 - pres, 12, 30),
  })
  const garde = pose(armeR, {
    hips: { pos: en(0.05, 0.85, 0.5), yaw: 14, pitch: 6 },
    chest: { yaw: 18, pitch: 9 },
    head: { yaw: -12, pitch: 14 },
    handR: { pos: en(-0.16, 1.44, 0.78), roll: 10, elbow: [0.4, -1, 0], ...POING },
  })

  const blocageGauche: Contact = {
    id: 'avant-bras-gauche',
    t: E,
    jusqua: E + 0.1,
    type: 'blocage',
    de: { acteur: 'pratiquant', surface: 'avantBrasMusculaireL' },
    sur: { acteur: 'attaquant', repere: 'avantBrasPoignetR' },
    tolerance: 0.03,
  }
  const blocageDroit: Contact = {
    id: 'avant-bras-droit',
    t: E,
    jusqua: S,
    type: 'blocage',
    de: { acteur: 'pratiquant', surface: 'avantBrasMusculaireR' },
    sur: { acteur: 'attaquant', repere: 'brasR' },
    tolerance: 0.03,
  }
  const prise: Contact = {
    id: 'poignet',
    t: S,
    jusqua: FIN,
    type: 'saisie',
    de: { acteur: 'pratiquant', surface: 'paumeL' },
    sur: { acteur: 'attaquant', repere: 'poignetR' },
    tolerance: 0.03,
    approche: 0.2,
  }
  const contre: Contact = {
    id: 'poing-au-visage',
    t: P,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesR' },
    sur: { acteur: 'attaquant', repere: 'menton' },
    tolerance: 0.03,
    recul: { acteur: 'attaquant', membre: 'tete', amplitude: 22 },
  }

  return {
    id: 'defense-baton-circulaire',
    titre: 'Défense contre coup de bâton circulaire',
    duree: FIN,
    reglages: ['depart'],
    acteurs: [
      {
        id: 'pratiquant',
        label: 'Défenseur',
        role: 'pratiquant',
        placement: { pos: [0, 0, 0], yaw: 0 },
        keys: [
          { t: 0, pose: d },
          { t: reaction, pose: d },
          { t: E - 0.24, pose: monte },
          { t: E, pose: deuxAvantBras },
          { t: E + 0.1, pose: deuxAvantBras },
          { t: E + 0.23, pose: glisse },
          { t: S, pose: saisie },
          { t: S + 0.04, pose: saisie },
          { t: P - 0.18, pose: armeR },
          { t: P, pose: poing },
          { t: P + 0.04, pose: poing },
          { t: P + 0.36, pose: garde },
          { t: FIN, pose: garde },
        ],
        appuis: {
          footL: [
            { t: 0, pied: d.footL },
            { t: reaction + 0.06, pied: d.footL },
            { t: E - 0.16, pied: devant },
            { t: FIN, pied: devant },
          ],
          footR: [
            { t: 0, pied: d.footR },
            { t: reaction + 0.1, pied: d.footR },
            { t: E - 0.1, pied: pivot(d.footR, -8, 30) },
            { t: E + 0.34, pied: derriere },
            { t: P - 0.2, pied: derriere },
            { t: P, pied: poing.footR },
            { t: P + 0.06, pied: poing.footR },
            { t: P + 0.36, pied: derriere },
            { t: FIN, pied: derriere },
          ],
        },
      },
      attaquant,
    ],
    objets: [BATON],
    contacts: [blocageGauche, blocageDroit, prise, contre],
    traces: [{ acteur: 'attaquant', membre: 'objet', objet: ID_BATON, couleur: '#f87171' }],
    etapes: [
      { t: 0, titre: 'L’attaque', texte: 'L’attaquant ouvre le bras sur sa droite et avance pour frapper à l’horizontale vers la tête : le coup arrive sur notre gauche.' },
      { t: reaction, titre: 'On rentre', texte: 'Dès que le bras s’ouvre, un grand pas du pied avant, vers le bras qui frappe : près du corps, le bâton n’a presque plus de force.' },
      {
        t: E,
        titre: 'Les deux avant-bras',
        texte:
          'Les deux avant-bras se posent sur le bras armé, faces musculaires devant : le gauche sur l’avant-bras, près du poignet, le droit sur le bras. Jamais l’arête de l’os. Menton rentré.',
      },
      { t: E + 0.14, titre: 'Saisir le poignet', texte: 'La main gauche glisse jusqu’au poignet armé et le saisit ; l’avant-bras droit bloque toujours le bras. Le bâton ne peut plus revenir.' },
      { t: S + 0.04, titre: 'Poing au visage', texte: 'Le poing droit remonte jusqu’au visage de l’attaquant, poussé par la hanche, poignet toujours tenu.' },
    ],
    regles: [
      onRentre('On rentre dans l’attaquant', E - 0.02, E + 0.1, 0.8),
      contactAtteint(blocageGauche, 'Avant-bras gauche sur l’avant-bras armé, près du poignet'),
      contactAtteint(blocageDroit, 'Avant-bras droit sur le bras armé'),
      faceDeBlocage(blocageGauche, 'musculaire', 'Avant-bras gauche : face musculaire devant, pas l’os'),
      faceDeBlocage(blocageDroit, 'musculaire', 'Avant-bras droit : face musculaire devant, pas l’os'),
      batonLoinDeLaTete(0.7, S),
      mentonRentre('pratiquant', E, FIN - 0.1),
      contactAtteint(prise, 'La main gauche saisit le poignet armé'),
      contactAtteint(contre, 'Le poing droit remonte au visage, poignet toujours tenu'),
    ],
  }
}
