import { Vector3 } from 'three'
import { distanceSegments } from '../collisions'
import { RAYON, repere, surface } from '../corps'
import { orienterObjet } from '../objets'
import { contactAtteint, distancePointSegment, mentonRentre, regle } from '../regles'
import { mixPose } from '../sample'
import type { Clip, Contact, Pose, Vec3 } from '../types'
import { pied, pivot, pose, POING, type Ctx } from './outils'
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
 * L'attaquant avance d'un pas en frappant (à faire valider).
 */

const ATTAQUANT_Z = 1.45

export function defenseBatonHaut(c: Ctx): Clip {
  const d = c.depart
  const { pres, reaction } = surprise(c)
  const Z = ATTAQUANT_Z - pres
  // instants : le bras levé et le coude portent ensemble ; bras serré ; genou ; poing ; fin
  const E = 1.14
  const S = 1.9
  const G = 2.45
  const P = 3.2
  const FIN = 3.8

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
      { t: FIN, pose: plie },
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
  const aisselle: Contact = {
    id: 'aisselle',
    t: S,
    jusqua: FIN,
    type: 'saisie',
    de: { acteur: 'attaquant', surface: 'avantBrasR' },
    sur: { acteur: 'pratiquant', repere: 'aisselleL' },
    approche: 0.3,
    tolerance: 0.03,
  }
  const enroulement: Contact = {
    id: 'enroulement',
    t: S,
    jusqua: FIN,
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
          { t: FIN, pose: enroule },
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
            { t: S + 0.14, pied: derriere },
            { t: G, pied: { pos: en(0.05, 0.4, 0.74), yaw: -4, pitch: 42 }, enLair: true },
            { t: G + 0.18, pied: { pos: en(-0.01, 0.3, 0.48), yaw: -4, pitch: 38 }, enLair: true },
            { t: G + 0.4, pied: derriere },
            { t: P - 0.16, pied: derriere },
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
    contacts: [brasLeve, coude, aisselle, enroulement, genouAuxParties, coupTete],
    traces: [{ acteur: 'attaquant', membre: 'objet', objet: ID_BATON, couleur: '#f87171' }],
    etapes: [
      { t: 0, titre: 'L’attaque', texte: 'L’attaquant lève le bâton au-dessus de sa tête et avance pour frapper vers le dessus de la nôtre.' },
      { t: reaction, titre: 'On rentre', texte: 'Dès que le bâton monte, un grand pas du pied avant : on rentre dans l’attaquant. Près du corps, le bâton n’a plus de force.' },
      {
        t: E,
        titre: 'Bras tendu, coude',
        texte:
          'Bras gauche tendu vers le haut, à l’intérieur du bras armé, main ouverte, paume vers l’intérieur, comme pour cisailler ; l’oreille collée au bras. En même temps, coup de coude droit au menton, hanche engagée.',
      },
      { t: E + 0.14, titre: 'Le bâton glisse', texte: 'Le bras armé glisse le long du bras levé : le bâton part vers l’extérieur, loin de la tête.' },
      { t: E + 0.32, titre: 'Enrouler le bras', texte: 'Le bras gauche passe par-dessus le bras armé, puis dessous, et le serre sous l’aisselle : le bâton ne peut plus revenir.' },
      { t: S + 0.14, titre: 'Genou', texte: 'Bras toujours serré : le poids passe sur le pied avant, genou droit dans les parties.' },
      { t: G + 0.36, titre: 'Poing à la tête', texte: 'Le pied revient au sol, on pivote dessus et on frappe à la tête, jusqu’à neutraliser.' },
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
      contactAtteint(coude, 'Coup de coude droit en rentrant, au menton'),
      batonLoinDeLaTete(0.7, S),
      regle('aisselle', 'Bras armé serré sous l’aisselle', S, FIN, (x) => {
        const sc = x.scene(x.t)
        const a = sc.get('attaquant')!.monde
        const e = distancePointSegment(repere(sc.get('pratiquant')!.monde, 'aisselleL'), a.elbowR, a.wristR) - RAYON.avantBras[0]
        return { ok: e <= 0.04, detail: `avant-bras à ${Math.round(e * 100)} cm de l’aisselle` }
      }),
      mentonRentre('pratiquant', E, FIN - 0.1),
      contactAtteint(genouAuxParties, 'Genou dans les parties'),
      contactAtteint(coupTete, 'Coup de poing à la tête, bras toujours serré'),
    ],
  }
}

type FootA = Pose['footL']
