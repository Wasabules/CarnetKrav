import { Vector3 } from 'three'
import { distanceSegments } from '../collisions'
import { PRISE_BATON, RAYON, repere, surface } from '../corps'
import { DIMENSIONS, etatObjet, orienterObjet } from '../objets'
import { contactAtteint, distancePointSegment, mentonRentre, premierPied, regle } from '../regles'
import { mixPose } from '../sample'
import type { Clip, Contact, Objet, Pose, Variante, Vec3 } from '../types'
import { pied, pivot, pose, POING, variante, type Ctx } from './outils'
import { attaquantPret, BATON, batonLoinDeLaTete, ID_BATON, onRentre, PIEDS_ATTAQUANT, pisteAttaquant, surprise } from './outils-baton'

/*
 * Défense contre un coup de bâton par le haut (vers le dessus de la tête).
 *
 * Telle qu'elle est enseignée dans le club de l'utilisateur (à faire valider) : on rentre dans
 * l'attaquant, le bras gauche tendu vers le haut À L'INTÉRIEUR du bras armé, main ouverte, paume
 * vers l'intérieur, comme pour cisailler ; la tête collée au bras levé (l'oreille contre le bras) ;
 * en même temps, coup de coude droit en rentrant, hanche engagée. Le bâton glisse vers l'extérieur.
 * Puis le bras gauche enroule le bras armé et le serre sous l'aisselle ; puis on frappe : genou
 * dans les parties, puis à la tête.
 *
 * Variante : un direct à la place du coude (programme FEKM de la ceinture bleue, David Kahn).
 *
 * Fin (à faire valider) : attaquant sonné, on recule (pied arrière d'abord) et le bras gauche, qui
 * contrôlait, glisse le long du bras armé jusqu'au bâton ; il l'arrache en levant le côté de
 * l'auriculaire, par où la main s'ouvre (FightMore) ; on sort, bâton en main. La main droite qui tient
 * le poignet pendant ce temps est un ajout : les sources n'en parlent pas.
 *
 * L'attaquant avance d'un pas en frappant (à faire valider).
 */

const ATTAQUANT_Z = 1.45

/** Ce que fait la main droite pendant que le bras gauche protège. */
export const ENTREE: Variante = {
  id: 'entree',
  label: 'Frappe en rentrant',
  options: [
    { id: 'coude', label: 'Coude', titre: 'On rentre jusqu’au corps à corps : le coude droit frappe au menton pendant que le bras gauche protège.' },
    { id: 'poing', label: 'Direct', titre: 'On frappe d’un peu plus loin : direct du droit au visage, en même temps que la protection.' },
  ],
}

export function defenseBatonHaut(c: Ctx): Clip {
  const d = c.depart
  const { pres, reaction } = surprise(c)
  const Z = ATTAQUANT_Z - pres
  // instants : le bras levé et le coude portent ensemble ; bras serré ; genou ; poing ; fin
  const E = 1.14
  const S = 1.9
  const G = 2.45
  const P = 3.2
  // désarmement : le bras gauche se dégage, on recule ; poignet tenu ; bâton saisi ; bâton arraché
  const L = 3.52
  const V = 3.92
  const W = 4.44
  const B = 4.78
  const D = 5.12
  const FIN = 6.2
  const direct = variante(c, ENTREE) === 'poing'

  // --- Attaquant (son repère : il regarde vers nous) --------------------------------------------
  const pret = attaquantPret()
  // armé : bâton au-dessus de la tête, pointe en arrière, poids sur le pied arrière
  const arme = orienterObjet(
    pose(pret, {
      hips: { pos: [-0.02, 0.92, -0.03], yaw: -22 },
      chest: { yaw: -24, pitch: -7 },
      head: { yaw: 20, pitch: 4 },
      handL: { pos: [0.2, 1.3, 0.4] },
      handR: { pos: [-0.3, 1.84, 0.06], elbow: [0.8, 0.3, 0.5], ...POING },
    }),
    'handR',
    [0.1, 0.5, -1],
  )
  // il avance et abat le bâton ; son bras armé passe à l'extérieur de notre bras levé
  const avance: FootA = pied(0.24, 0.6, 2)
  const frappe = orienterObjet(
    pose(pret, {
      hips: { pos: [0.02, 0.87, 0.38], yaw: 2, pitch: 8 },
      chest: { yaw: 8, pitch: 12 },
      head: { yaw: -4, pitch: 2 },
      handL: { pos: [0.29, 1.12, 0.6] },
      handR: { pos: [-0.37, 1.76, 0.86], elbow: [0.9, -0.1, 0.4], ...POING },
      footL: avance,
    }),
    'handR',
    [-0.5, 1, 0.1],
  )
  // le bras glisse sur le nôtre et tombe à l'extérieur, le long de l'épaule
  const glisse = orienterObjet(
    pose(frappe, {
      hips: { pos: [0.02, 0.86, 0.32], yaw: 6, pitch: 11 },
      chest: { yaw: 12, pitch: -2 },
      head: { yaw: -6, pitch: -4 },
      handR: { pos: [-0.52, 1.5, 0.84], elbow: [0.9, -0.4, 0.2], ...POING },
    }),
    'handR',
    [-0.7, 0.2, 0.7],
  )
  // (même prise de poignet qu'avant et après : le bâton suit le bras, il ne se retourne pas)
  const tire = pose(glisse, {
    hips: { pos: [0.02, 0.85, 0.31], yaw: 12 },
    chest: { yaw: 15, pitch: 10 },
    handL: { pos: [0.27, 1.06, 0.62] },
    handR: { pos: [-0.4, 1.24, 0.93], elbow: [0.7, -1, 0], inclinaison: -27, ...POING },
  })
  // bras serré sous notre aisselle : il est tiré vers l'avant et ramène le pied arrière
  const serre = orienterObjet(
    pose(tire, {
      hips: { pos: [0.02, 0.86, 0.31], yaw: 18 },
      chest: { yaw: 17, pitch: 13 },
      head: { yaw: -8, pitch: 2 },
      handL: { pos: [0.27, 1.0, 0.6] },
      handR: { pos: [-0.24, 1.23, 1.05], elbow: [0.5, -1, 0], ...POING },
      footR: pied(-0.21, 0.0, -24, 10),
    }),
    'handR',
    [-0.5, -0.8, 0.2],
  )
  // genou dans les parties : il se plie, le bassin recule
  const plie = pose(serre, { hips: { pos: [0.02, 0.84, 0.22], yaw: 18 }, chest: { yaw: 16, pitch: 25 }, head: { yaw: -8, pitch: -4 } })
  // on ouvre l'aisselle : son bras tourne paume vers le haut, le bâton descend vers l'extérieur
  const lache = orienterObjet(
    pose(plie, { chest: { yaw: 18, pitch: 26 }, handR: { pos: [-0.25, 1.15, 1.03], elbow: [-0.6, -1, 0], ...POING } }),
    'handR',
    [-0.85, -0.5, 0],
  )
  // on recule en tenant son poignet : son bras se déplie vers nous, et le bâton passe sous notre bras
  const tenu = orienterObjet(
    pose(plie, {
      chest: { yaw: 22, pitch: 27 },
      head: { yaw: -10, pitch: 0 },
      handR: { pos: [-0.17, 1.06, 0.92], elbow: [-0.6, -1, 0], ...POING },
    }),
    'handR',
    [-0.85, -0.5, 0],
  )
  // le bâton se relève : il sort par l'ouverture de la main, tournée vers le haut
  const arrache = orienterObjet(pose(tenu, { handR: { pos: [-0.16, 1.03, 0.93] } }), 'handR', [-0.97, -0.2, 0])
  // main vide : il se replie sur lui-même
  const sonne = pose(plie, {
    chest: { yaw: 8, pitch: 27 },
    head: { yaw: -4, pitch: 6 },
    handL: { pos: [0.12, 0.92, 0.5], main: 'ouverte' },
    handR: { pos: [-0.14, 0.94, 0.52], elbow: [0.6, -1, -0.2], roll: 10, poignet: 0, inclinaison: 0, main: 'ouverte' },
  })
  const attaquant = pisteAttaquant(
    Z,
    [
      { t: 0, pose: pret },
      { t: 0.2, pose: pret },
      { t: 0.68, pose: arme },
      { t: 0.76, pose: arme },
      { t: E, pose: frappe },
      { t: E + 0.16, pose: glisse },
      { t: E + 0.48, pose: tire },
      { t: S, pose: serre },
      { t: G, pose: serre },
      { t: G + 0.18, pose: plie },
      { t: L, pose: plie },
      { t: V, pose: lache },
      { t: W, pose: tenu },
      { t: B, pose: tenu },
      { t: D, pose: arrache },
      { t: D + 0.5, pose: sonne },
      { t: FIN, pose: sonne },
    ],
    {
      footL: [
        { t: 0, pied: PIEDS_ATTAQUANT.gauche },
        { t: 0.64, pied: PIEDS_ATTAQUANT.gauche },
        { t: 1.02, pied: avance },
        { t: FIN, pied: avance },
      ],
      footR: [
        { t: 0, pied: PIEDS_ATTAQUANT.droit },
        { t: 0.7, pied: PIEDS_ATTAQUANT.droit },
        { t: E, pied: pivot(PIEDS_ATTAQUANT.droit, -8, 26) },
        { t: E + 0.1, pied: pivot(PIEDS_ATTAQUANT.droit, -8, 26) },
        { t: E + 0.44, pied: serre.footR },
        { t: FIN, pied: serre.footR },
      ],
    },
  )

  // --- Défenseur --------------------------------------------------------------------------------
  const en = (x: number, y: number, z: number): Vec3 => [x, y, z - pres]
  const devant = pied(0.21, 0.78 - pres, 8)
  const derriere = pied(-0.13, 0.24 - pres, -4, 16)
  // on rentre : bras gauche tendu vers le haut, oreille collée au bras, coude droit au menton
  const entree: Pose = {
    hips: { pos: en(0.03, 0.84, 0.5), yaw: 18, pitch: 20 },
    chest: { yaw: 34, pitch: 9, roll: -3 },
    head: { yaw: -26, pitch: 10, roll: -6 },
    handL: { pos: en(0.24, 1.89, 0.75), roll: -25, elbow: [0.6, 0.2, 1], main: 'ouverte' },
    handR: { pos: en(0.11, 1.39, 0.7), roll: 40, elbow: [0.1, 0.35, 1], ...POING },
    footL: devant,
    footR: derriere,
  }
  if (direct) {
    entree.hips = { pos: en(0.03, 0.85, 0.46), yaw: 20, pitch: 19 }
    entree.chest = { yaw: 38, pitch: 8, roll: -3 }
    entree.head = { yaw: -30, pitch: 10, roll: -2 }
    entree.handL.pos = en(0.26, 1.89, 0.73)
    entree.handR = { pos: en(0.02, 1.42, 0.8), roll: 70, elbow: [0.6, -0.8, 0.1], ...POING }
  }
  // en montant, la main gauche passe devant l'épaule puis à l'extérieur du visage
  const monte = pose(d, {
    hips: { pos: en(0.0, 0.86, 0.26), yaw: 0 },
    chest: { yaw: 8, pitch: 9 },
    head: { yaw: -6, pitch: 10, roll: -6 },
    handL: { pos: en(0.24, 1.58, 0.62), roll: 0, elbow: [0.6, -0.4, 1], main: 'ouverte' },
    handR: { pos: en(-0.06, 1.38, 0.6), roll: 30, elbow: [0.2, -0.4, 1], ...POING },
  })
  // le bras gauche est tendu un peu avant que le coude n'arrive : c'est lui qui protège
  const tend = pose(mixPose(monte, entree, 0.7), { handL: { pos: en(0.24, 1.88, 0.69), roll: -25, elbow: [0.6, 0.2, 1], main: 'ouverte' } })
  // après le coude, le poing droit revient en garde devant le visage
  const garde = pose(entree, {
    hips: { pos: en(0.03, 0.85, 0.52), yaw: 14 },
    chest: { yaw: 22, pitch: 9 },
    head: { yaw: -16, pitch: 12, roll: -9 },
    handR: { pos: en(-0.24, 1.46, 0.83), roll: 24, elbow: [0.9, -0.5, 0.2], ...POING },
  })
  // …en passant devant notre menton, entre les deux têtes
  const revient = pose(mixPose(entree, garde, 0.45), { handR: { pos: en(-0.04, 1.49, 0.82), roll: 30, elbow: [0.95, 0, 0.2], ...POING } })
  // le bras gauche s'ouvre par-dessus le bras armé…
  const passe = pose(garde, {
    chest: { yaw: 14, pitch: 9 },
    head: { yaw: -6, pitch: 13, roll: -6 },
    handR: { pos: en(-0.25, 1.43, 0.78), roll: 20, elbow: [0.35, -1, 0.1], ...POING },
    handL: { pos: en(0.36, 1.76, 0.86), roll: 10, elbow: [1, 0.2, 0], main: 'ouverte' },
  })
  // …redescend de l'autre côté…
  const dessus = pose(passe, {
    chest: { yaw: 14, pitch: 9 },
    head: { yaw: -4, pitch: 13, roll: -2 },
    handL: { pos: en(0.56, 1.34, 0.86), roll: 0, elbow: [1, 0.1, -0.2], main: 'ouverte' },
  })
  // …et remonte dessous : le bras armé est serré sous l'aisselle
  const enroule = pose(garde, {
    hips: { pos: en(0.02, 0.85, 0.54), yaw: 12 },
    chest: { yaw: 18, pitch: 8, roll: 0 },
    head: { yaw: -8, pitch: 13, roll: 0 },
    handL: { pos: en(0.06, 1.14, 0.84), roll: -40, elbow: [1, -0.8, -0.2], main: 'saisie' },
    handR: { pos: en(-0.26, 1.43, 0.78), roll: 20, elbow: [0.3, -1, 0], ...POING },
  })
  // genou droit dans les parties : la hanche pousse vers l'avant, le tibia pend sous le genou
  const genou = pose(enroule, {
    hips: { pos: en(0.13, 0.89, 0.59), yaw: 4, pitch: -8 },
    chest: { yaw: 16, pitch: 2 },
    handR: { pos: en(-0.24, 1.44, 0.76) },
  })
  // le poing droit recule un peu pour avoir de l'élan…
  const armeR = pose(enroule, {
    chest: { yaw: 8, pitch: 9 },
    head: { yaw: 0, pitch: 13 },
    handR: { pos: en(-0.34, 1.28, 0.66), roll: 30, elbow: [0.5, -0.6, -0.8], ...POING },
  })
  // …et part à la tête, le bras armé toujours serré
  const poing = pose(enroule, {
    hips: { pos: en(0.03, 0.85, 0.55), yaw: 26 },
    chest: { yaw: 34, pitch: 10 },
    head: { yaw: -22, pitch: 13 },
    handR: { pos: en(0.0, 1.4, 1.02), roll: 65, elbow: [0.6, -0.8, 0], ...POING },
    footR: pied(-0.13, 0.24 - pres, 14, 28),
  })

  // --- Désarmement et sortie --------------------------------------------------------------------
  // le bras gauche se dégage par-dessous ; la main droite prend l'avant-bras par l'intérieur
  const degage = pose(enroule, {
    chest: { yaw: 18, pitch: 9 },
    handL: { pos: en(0.56, 1.24, 0.84), roll: 40, elbow: [1, 0.5, -0.4], main: 'ouverte' },
    handR: { pos: en(-0.095, 1.24, 0.7), roll: 10, elbow: [0.5, -1, 0], main: 'ouverte' },
  })
  // on recule, pied arrière d'abord : les mains glissent le long du bras, vers le poignet et le bâton
  const derriere2 = pied(-0.15, -0.2 - pres, -14, 12)
  const devant2 = pied(0.17, 0.34 - pres, 6)
  const recul: Pose = {
    hips: { pos: en(-0.03, 0.87, 0.1), yaw: 6, pitch: 7 },
    chest: { yaw: 14, pitch: 13 },
    head: { yaw: -8, pitch: 12 },
    handL: { pos: en(0.48, 1.15, 0.42), roll: 70, elbow: [1, 0.25, -0.2], main: 'ouverte' },
    handR: { pos: en(0.06, 1.1, 0.5), roll: 0, elbow: [0.7, -1, 0], main: 'ouverte' },
    footL: devant2,
    footR: derriere2,
  }
  const saisit = pose(recul, { handL: { pos: en(0.38, 1.08, 0.44), roll: 75, elbow: [1, 0.1, -0.25] } })
  const tireBaton = pose(recul, { chest: { yaw: 10, pitch: 11 }, handL: { pos: en(0.38, 1.1, 0.42), roll: 70, elbow: [1, 0, -0.3] } })
  // le bâton est sorti : la main monte avec lui…
  const sort = orienterObjet(
    pose(tireBaton, { hips: { pos: en(-0.02, 0.875, 0.06), yaw: 4, pitch: 6 }, handL: { pos: en(0.38, 1.2, 0.4), elbow: [1, -0.35, -0.3], ...POING }, handR: { pos: en(0.08, 1.12, 0.46) } }),
    'handL',
    [0.95, 0.2, 0],
  )
  // …il s'écarte vers la gauche et remonte devant nous, prêt à servir ; on continue de reculer
  const derriere3 = pied(-0.16, -0.52 - pres, -22, 18)
  const devant3 = pied(0.17, -0.08 - pres, 6)
  const degageBaton = orienterObjet(
    pose(recul, {
      hips: { pos: en(-0.03, 0.88, -0.1), yaw: -2, pitch: 5 },
      chest: { yaw: 0, pitch: 8 },
      head: { yaw: 0, pitch: 10 },
      handL: { pos: en(0.38, 1.26, 0.24), elbow: [1, -0.7, -0.3], ...POING },
      handR: { pos: en(-0.12, 1.32, 0.22), roll: 20, elbow: [0.4, -1, 0], main: 'ouverte' },
    }),
    'handL',
    [0.7, 0.7, 0.15],
  )
  const sorti = orienterObjet(
    {
      hips: { pos: en(-0.02, 0.9, -0.34), yaw: -14, pitch: 4 },
      chest: { yaw: -14, pitch: 6 },
      head: { yaw: 13, pitch: 8 },
      handL: { pos: en(0.2, 1.28, 0.06), elbow: [0.5, -1, 0], ...POING },
      handR: { pos: en(-0.14, 1.38, -0.08), roll: 20, elbow: [0.35, -1, 0], main: 'ouverte' },
      footL: devant3,
      footR: derriere3,
    },
    'handL',
    [-0.1, 1, 0.3],
  )
  const baton: Objet = {
    ...BATON,
    porteurs: [...BATON.porteurs, { t: D, acteur: 'pratiquant', main: 'L', prise: DIMENSIONS.baton.prise + PRISE_BATON.ecart }],
  }

  const brasLeve: Contact = {
    id: 'bras-leve',
    t: E,
    jusqua: E + 0.06,
    retrait: 0.12,
    type: 'blocage',
    de: { acteur: 'pratiquant', surface: 'avantBrasDosL' },
    sur: { acteur: 'attaquant', repere: 'avantBrasR' },
    bouge: 'sur',
    tolerance: 0.03,
  }
  const coude: Contact = {
    id: 'coude',
    t: E,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'coudeR' },
    sur: { acteur: 'attaquant', repere: 'menton' },
    tolerance: 0.03,
    recul: { acteur: 'attaquant', membre: 'tete', amplitude: 26 },
  }
  const auVisage: Contact = {
    id: 'direct',
    t: E,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesR' },
    sur: { acteur: 'attaquant', repere: 'menton' },
    tolerance: 0.03,
    recul: { acteur: 'attaquant', membre: 'tete', amplitude: 24 },
  }
  const enRentrant = direct ? auVisage : coude
  const aisselle: Contact = {
    id: 'aisselle',
    t: S,
    jusqua: V - 0.1,
    type: 'saisie',
    de: { acteur: 'attaquant', surface: 'avantBrasR' },
    sur: { acteur: 'pratiquant', repere: 'aisselleL' },
    approche: 0.3,
    tolerance: 0.03,
  }
  const enroulement: Contact = {
    id: 'enroulement',
    t: S,
    jusqua: L,
    type: 'saisie',
    de: { acteur: 'pratiquant', surface: 'avantBrasL' },
    sur: { acteur: 'attaquant', repere: 'coudeR' },
    approche: 0.2,
    tolerance: 0.03,
  }
  const genouAuxParties: Contact = {
    id: 'genou',
    t: G,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'genouR' },
    sur: { acteur: 'attaquant', repere: 'entrejambe' },
    tolerance: 0.03,
  }
  const coupTete: Contact = {
    id: 'tete',
    t: P,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesR' },
    sur: { acteur: 'attaquant', repere: 'machoireL' },
    tolerance: 0.03,
    recul: { acteur: 'attaquant', membre: 'tete', amplitude: 22 },
  }

  // la main droite tient le poignet et ne le lâche qu'une fois le bâton arraché
  const poignetTenu: Contact = {
    id: 'poignet',
    t: W,
    jusqua: D + 0.1,
    type: 'saisie',
    de: { acteur: 'pratiquant', surface: 'paumeR' },
    sur: { acteur: 'attaquant', repere: 'poignetR' },
    approche: 0.34,
    retrait: 0.26,
    tolerance: 0.03,
  }
  const batonPris: Contact = {
    id: 'baton-pris',
    t: B,
    jusqua: D,
    type: 'saisie',
    de: { acteur: 'pratiquant', surface: 'paumeL' },
    sur: { acteur: 'attaquant', repere: 'batonR' },
    approche: 0.34,
    retrait: 0.3,
    tolerance: 0.03,
    prise: { sens: 1 },
  }

  return {
    id: 'defense-baton-haut',
    titre: 'Défense contre coup de bâton par le haut',
    duree: FIN,
    reglages: ['depart'],
    // bâton levé au-dessus de la tête : on cadre plus haut et un peu plus loin
    cadrage: { hauteur: 0.3, recul: 1.12 },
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
          { t: E - 0.07, pose: tend },
          { t: E, pose: entree },
          { t: E + 0.09, pose: revient },
          { t: E + 0.25, pose: garde },
          { t: E + 0.36, pose: passe },
          { t: E + 0.54, pose: dessus },
          { t: S, pose: enroule },
          { t: S + 0.12, pose: enroule },
          { t: G, pose: genou },
          { t: G + 0.05, pose: genou },
          { t: G + 0.36, pose: enroule },
          { t: P - 0.18, pose: armeR },
          { t: P, pose: poing },
          { t: P + 0.04, pose: poing },
          { t: P + 0.3, pose: enroule },
          { t: V - 0.1, pose: degage },
          { t: W, pose: recul },
          { t: B, pose: saisit },
          { t: D, pose: tireBaton },
          { t: D + 0.2, pose: sort },
          { t: D + 0.48, pose: degageBaton },
          { t: D + 0.84, pose: sorti },
          { t: FIN, pose: sorti },
        ],
        appuis: {
          footL: [
            { t: 0, pied: d.footL },
            { t: reaction + 0.06, pied: d.footL },
            { t: E - 0.16, pied: devant },
            { t: V + 0.28, pied: devant },
            { t: V + 0.58, pied: devant2 },
            { t: D + 0.5, pied: devant2 },
            { t: D + 0.76, pied: devant3 },
            { t: FIN, pied: devant3 },
          ],
          footR: [
            { t: 0, pied: d.footR },
            { t: reaction + 0.1, pied: d.footR },
            { t: E - 0.1, pied: pivot(d.footR, -8, 30) },
            { t: E + 0.34, pied: derriere },
            { t: S + 0.14, pied: derriere },
            { t: G, pied: { pos: en(0.065, 0.4, 0.73), yaw: -4, pitch: 42 }, enLair: true },
            { t: G + 0.18, pied: { pos: en(-0.01, 0.3, 0.48), yaw: -4, pitch: 38 }, enLair: true },
            { t: G + 0.4, pied: derriere },
            { t: P - 0.16, pied: derriere },
            { t: P, pied: poing.footR },
            { t: P + 0.06, pied: poing.footR },
            { t: P + 0.36, pied: derriere },
            { t: V - 0.04, pied: derriere },
            { t: V + 0.24, pied: derriere2 },
            { t: D + 0.18, pied: derriere2 },
            { t: D + 0.44, pied: derriere3 },
            { t: FIN, pied: derriere3 },
          ],
        },
      },
      attaquant,
    ],
    variantes: [ENTREE],
    objets: [baton],
    contacts: [brasLeve, enRentrant, aisselle, enroulement, genouAuxParties, coupTete, poignetTenu, batonPris],
    traces: [{ acteur: 'attaquant', membre: 'objet', objet: ID_BATON, couleur: '#f87171' }],
    etapes: [
      { t: 0, titre: 'L’attaque', texte: 'L’attaquant lève le bâton au-dessus de sa tête et avance pour frapper vers le dessus de la nôtre.' },
      { t: reaction, titre: 'On rentre', texte: 'Dès que le bâton monte, un grand pas du pied avant : on rentre dans l’attaquant. Près du corps, le bâton n’a plus de force.' },
      {
        t: E,
        titre: direct ? 'Bras tendu, direct' : 'Bras tendu, coude',
        texte: `Bras gauche tendu vers le haut, à l’intérieur du bras armé, main ouverte, paume vers l’intérieur, comme pour cisailler ; l’oreille collée au bras. En même temps, ${direct ? 'direct du droit' : 'coup de coude droit'} au menton, hanche engagée.`,
      },
      { t: E + 0.14, titre: 'Le bâton glisse', texte: 'Le bras armé glisse le long du bras levé : le bâton part vers l’extérieur, loin de la tête.' },
      { t: E + 0.32, titre: 'Enrouler le bras', texte: 'Le bras gauche passe par-dessus le bras armé, puis dessous, et le serre sous l’aisselle : le bâton ne peut plus revenir.' },
      { t: S + 0.14, titre: 'Genou', texte: 'Bras toujours serré : le poids passe sur le pied avant, genou droit dans les parties.' },
      { t: G + 0.36, titre: 'Poing à la tête', texte: 'Le pied revient au sol, on pivote dessus et on frappe à la tête, jusqu’à neutraliser.' },
      { t: L, titre: 'Contrôler le poignet', texte: 'Quand il est sonné : la main droite prend son avant-bras par l’intérieur et glisse jusqu’au poignet pendant qu’on recule, pied arrière d’abord. Le bras gauche descend vers le bâton.' },
      { t: W + 0.1, titre: 'Arracher le bâton', texte: 'La main gauche saisit le bâton tout près de son poing et l’arrache en levant le côté de l’auriculaire : il sort par où la main s’ouvre, entre le pouce et le bout des doigts.' },
      { t: D + 0.08, titre: 'Sortir', texte: 'On s’éloigne, bâton gardé en main et prêt à servir, sans quitter l’attaquant des yeux. On regarde s’il y en a d’autres.' },
    ],
    regles: [
      onRentre('On rentre dans l’attaquant', E - 0.02, E + 0.1, 0.75),
      regle('bras-tendu', 'Bras gauche tendu vers le haut', E - 0.02, E + 0.1, (x) => {
        const j = x.scene(x.t).get('pratiquant')!.local
        const pli = (j.elbowL.clone().sub(j.shoulderL).angleTo(j.wristL.clone().sub(j.elbowL)) * 180) / Math.PI
        const haut = j.wristL.y > j.head.y + 0.15
        return { ok: pli < 30 && haut, detail: haut ? `coude plié de ${Math.round(pli)}°` : 'main pas assez haute' }
      }),
      regle('paume', 'Main ouverte, paume vers l’intérieur', E - 0.02, E + 0.1, (x) => {
        const j = x.scene(x.t).get('pratiquant')!.local
        const vers = surface(j, 'paumeL').normale.dot(new Vector3(-1, 0, 0).applyQuaternion(j.qChest))
        return { ok: j.mainL === 'ouverte' && vers > 0.5, detail: `paume tournée à ${Math.round((Math.acos(Math.max(-1, Math.min(1, vers))) * 180) / Math.PI)}° de l’intérieur` }
      }),
      regle('oreille', 'Oreille collée au bras levé', E - 0.02, E + 0.12, (x) => {
        const j = x.scene(x.t).get('pratiquant')!.local
        const o = repere(j, 'oreilleL')
        const e = distanceSegments(o, o, j.shoulderL, j.elbowL) - RAYON.bras[1]
        return { ok: e <= 0.04, detail: `à ${Math.round(e * 100)} cm du bras` }
      }),
      contactAtteint(enRentrant, direct ? 'Direct du droit en rentrant, au menton' : 'Coup de coude droit en rentrant, au menton'),
      batonLoinDeLaTete(0.7, S),
      regle('aisselle', 'Bras armé serré sous l’aisselle', S, V - 0.12, (x) => {
        const sc = x.scene(x.t)
        const a = sc.get('attaquant')!.monde
        const e = distancePointSegment(repere(sc.get('pratiquant')!.monde, 'aisselleL'), a.elbowR, a.wristR) - RAYON.avantBras[0]
        return { ok: e <= 0.04, detail: `avant-bras à ${Math.round(e * 100)} cm de l’aisselle` }
      }),
      mentonRentre('pratiquant', E, FIN - 0.1),
      contactAtteint(genouAuxParties, 'Genou dans les parties'),
      contactAtteint(coupTete, 'Coup de poing à la tête, bras toujours serré'),
      premierPied('pratiquant', 'R', V + 0.3, V + 0.5, V - 0.1),
      regle('poignet-tenu', 'Le poignet armé reste tenu tant que le bâton n’est pas pris', W, D, (x) => {
        const sc = x.scene(x.t)
        const e = repere(sc.get('pratiquant')!.monde, 'mainR').distanceTo(repere(sc.get('attaquant')!.monde, 'poignetR'))
        return { ok: e <= 0.12, detail: `main à ${Math.round(e * 100)} cm du poignet` }
      }),
      regle('baton-sort', 'Le bâton sort par l’ouverture de la main', D + 0.06, D + 0.12, (x) => {
        const main = surface(x.scene(D).get('attaquant')!.monde, 'paumeR')
        const de = etatObjet(baton, x.scene(D), D)!.centre
        const vers = etatObjet(baton, x.scene(x.t), x.t)!.centre.clone().sub(de)
        const angle = (vers.angleTo(main.normale) * 180) / Math.PI
        return { ok: angle < 80, detail: `à ${Math.round(angle)}° de l’ouverture` }
      }),
      regle('sortie', 'On sort, bâton en main', FIN - 0.2, FIN, (x) => {
        const sc = x.scene(x.t)
        const d2 = sc.get('pratiquant')!.monde.hips.distanceTo(sc.get('attaquant')!.monde.hips)
        const tenuPar = etatObjet(baton, sc, x.t)!.porteur.acteur
        return { ok: d2 >= 1.3 && tenuPar === 'pratiquant', detail: `à ${Math.round(d2 * 100)} cm de lui` }
      }),
    ],
  }
}

type FootA = Pose['footL']
