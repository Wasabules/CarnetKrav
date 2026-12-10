import { RAYON } from '../corps'
import { orienterObjet, etatObjet } from '../objets'
import { contactAtteint, distancePointSegment, faceDeBlocage, mentonRentre, regle, resteLoin } from '../regles'
import type { Clip, Contact, Objet, Pose } from '../types'
import { heel } from '../gardes'
import { pose, POING, type Ctx } from './outils'

/*
 * Défense contre un coup de bâton circulaire (au-dessus de la ceinture).
 *
 * Programme FEKM, ceinture bleue : bond en avant, les deux bras en croix (un en haut,
 * un en bas), prise du bras, contre-attaque. FFK 1er dan : défenses contre bâton latéral.
 *
 * Interprétation à faire valider par un instructeur : l'attaquant (droitier) arme le bâton
 * à sa droite et frappe à l'horizontale vers la tête ; le coup arrive donc sur le côté
 * gauche du défenseur. Le défenseur rentre vers la main qui tient le bâton (là où il va le
 * moins vite), bloque l'avant-bras armé près du poignet avec la FACE MUSCULAIRE de son
 * avant-bras gauche (paume vers l'attaquant, jamais l'arête de l'os), le bras droit en bas
 * protège les côtes ; puis il enroule le bras armé et riposte au menton.
 */

const ATTAQUANT_Z = 1.5
export const ID_BATON = 'baton'

/** Attaquant : bâton dans la main droite. Repère de l'attaquant (il regarde vers le défenseur). */
function attaquant(): { keys: Clip['acteurs'][number]['keys'] } {
  const base: Pose = {
    hips: { pos: [0, 0.9, 0], yaw: -10 },
    chest: { yaw: -10, pitch: 4 },
    head: { yaw: 10, pitch: 6 },
    handL: { pos: [0.24, 1.3, 0.42], roll: 20, elbow: [0.3, -1, 0], main: 'ouverte' },
    handR: { pos: [-0.24, 1.0, 0.12], elbow: [0.4, -1, 0], ...POING },
    footL: { pos: [0.14, 0.08, 0.16], yaw: 5 },
    footR: { pos: [-0.14, 0.08, -0.14], yaw: -25 },
  }
  // bâton tenu bas, pointe vers l'avant
  const repos = orienterObjet(base, 'handR', [0, -0.3, 1])
  // armé : bâton derrière la tête, buste tourné à droite, poids en arrière
  const arme = orienterObjet(
    pose(base, {
      hips: { pos: [0.02, 0.9, -0.04], yaw: -25 },
      chest: { yaw: -45, pitch: 0 },
      head: { yaw: 40, pitch: 4 },
      handR: { pos: [-0.36, 1.66, -0.08], elbow: [0.6, -1, 0.3], ...POING },
    }),
    'handR',
    [0.3, 0.6, -0.7],
  )
  // frappe coupée tôt : pas du pied gauche, le bras arrive de la droite, avant-bras en supination,
  // le bâton traîne encore derrière la main (il n'a pas encore pris sa vitesse)
  const frappe = orienterObjet(
    pose(base, {
      hips: { pos: [0.02, 0.88, 0.2], yaw: 5 },
      chest: { yaw: 20, pitch: 8 },
      head: { yaw: -10, pitch: 6 },
      handR: { pos: [-0.38, 1.62, 0.62], elbow: [1, -0.8, 0], ...POING },
      footL: { pos: [0.15, 0.08, 0.45], yaw: 5 },
    }),
    'handR',
    [-0.5, 0.6, -0.6],
  )
  // bloqué : le bras armé s'arrête, le bâton bascule vers l'extérieur (côté gauche du défenseur)
  const bloque = orienterObjet(
    pose(frappe, {
      hips: { pos: [0.02, 0.87, 0.28], yaw: 8 },
      chest: { yaw: 22, pitch: 12 },
      handR: { pos: [-0.42, 1.55, 0.78], elbow: [0.3, -0.5, 0.3], ...POING },
    }),
    'handR',
    [-0.8, 0.2, -0.5],
  )
  // bras pris : l'attaquant est tiré vers l'avant, le bâton pend à l'extérieur
  const pris = orienterObjet(
    pose(frappe, {
      hips: { pos: [0.02, 0.86, 0.4], yaw: 10 },
      chest: { yaw: 25, pitch: 16 },
      head: { yaw: -10, pitch: 10 },
      handL: { pos: [0.24, 1.32, 0.58], roll: 20, elbow: [0.3, -1, 0], main: 'ouverte' },
      // coude soulevé par la prise du défenseur
      handR: { pos: [-0.42, 1.48, 0.9], elbow: [0.3, 0.5, 0.3], ...POING },
      footR: heel(-0.14, 0.12, 18, -15),
    }),
    'handR',
    [-0.3, -1, -0.3],
  )
  // la riposte lui fait reculer la tête
  const touche = pose(pris, { head: { yaw: -10, pitch: -12 }, chest: { yaw: 25, pitch: 10 } })
  return {
    keys: [
      { t: 0, pose: repos },
      { t: 0.12, pose: repos },
      { t: 0.32, pose: arme },
      { t: 0.56, pose: frappe, ease: 'linear' },
      { t: 0.68, pose: bloque, ease: 'out' },
      { t: 0.82, pose: pris },
      { t: 1.08, pose: pris },
      { t: 1.2, pose: touche, ease: 'out' },
      { t: 1.7, pose: pris },
    ],
  }
}

export function defenseBatonCirculaire(c: Ctx): Clip {
  const d = c.depart
  // bond en avant vers le bras armé, bras en croix
  const croix: Pose = {
    hips: { pos: [0.04, 0.83, 0.5], yaw: 0 },
    // buste de face : l'épaule gauche reste en avant pour aller chercher le bras armé
    chest: { yaw: -4, pitch: 14 },
    head: { yaw: 0, pitch: 16 },
    // bras haut : avant-bras dressé contre l'avant-bras armé, près du poignet (la cible suit le bras de l'attaquant)
    // décalage : poignet ~11 cm au-dessus du point de contact, avant-bras juste devant soi
    handL: { pos: [0.015, 0.11, -0.01], sur: { acteur: 'attaquant', repere: 'avantBrasPoignetR' }, roll: 0, elbow: [1, -0.3, 0.2], main: 'ouverte' },
    // bras bas : en travers, devant les côtes du côté de l'attaque
    handR: { pos: [0.22, 1.14, 0.8], roll: 0, elbow: [0.6, -1, 0.4], main: 'ouverte' },
    footL: { pos: [0.14, 0.08, 0.7], yaw: 8 },
    footR: heel(-0.12, 0.24, 22, -20),
  }
  // prise du bras : la main gauche saisit le bras armé au-dessus du coude et le tient contre soi
  const prise: Pose = pose(croix, {
    hips: { pos: [0.03, 0.84, 0.48], yaw: 10 },
    chest: { yaw: 12, pitch: 10 },
    handL: { pos: [0, -0.07, -0.02], sur: { acteur: 'attaquant', repere: 'coudeR' }, roll: 0, elbow: [0.3, -1, -0.2], main: 'saisie' },
    handR: { pos: [-0.12, 1.42, 0.66], roll: 20, elbow: [0.3, -1, 0], ...POING },
  })
  // riposte au corps à corps : uppercut au menton (la cible suit la tête de l'attaquant)
  const riposte: Pose = pose(prise, {
    hips: { pos: [0.03, 0.82, 0.48], yaw: 20 },
    chest: { yaw: 24, pitch: 6 },
    handR: { pos: [0, -0.1, -0.03], sur: { acteur: 'attaquant', repere: 'menton' }, roll: -85, elbow: [0.1, -1, -0.2], ...POING },
    footR: heel(-0.12, 0.24, 30, 10),
  })

  const blocage: Contact = {
    id: 'blocage',
    t: 0.56,
    // les avant-bras restent en contact jusqu'à la prise du bras
    jusqua: 0.72,
    type: 'blocage',
    de: { acteur: 'pratiquant', surface: 'avantBrasMusculaireL' },
    sur: { acteur: 'attaquant', repere: 'avantBrasPoignetR' },
    tolerance: 0.06,
  }
  const saisie: Contact = {
    id: 'prise',
    t: 0.82,
    jusqua: 1.9,
    type: 'saisie',
    de: { acteur: 'pratiquant', surface: 'paumeL' },
    sur: { acteur: 'attaquant', repere: 'coudeR' },
    tolerance: 0.1,
  }
  const contre: Contact = {
    id: 'riposte',
    t: 1.2,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesR' },
    sur: { acteur: 'attaquant', repere: 'menton' },
  }
  const baton: Objet = { id: ID_BATON, type: 'baton', porteurs: [{ t: 0, acteur: 'attaquant', main: 'R' }] }

  const batonLoinDeLaTete = resteLoin(
    'baton-tete',
    'Le bâton ne touche pas la tête',
    0.4,
    1.0,
    (x) => {
      const sc = x.scene(x.t)
      const e = etatObjet(baton, sc, x.t)!
      const tete = sc.get('pratiquant')!.monde.head
      return distancePointSegment(tete, e.dangereux.a, e.dangereux.b) - RAYON.tete
    },
    0.05,
  )

  return {
    id: 'defense-baton-circulaire',
    titre: 'Défense contre coup de bâton circulaire',
    duree: 1.9,
    reglages: ['depart'],
    acteurs: [
      {
        id: 'pratiquant',
        label: 'Défenseur',
        role: 'pratiquant',
        placement: { pos: [0, 0, 0], yaw: 0 },
        keys: [
          { t: 0, pose: d },
          { t: 0.3, pose: d },
          { t: 0.56, pose: croix, ease: 'out' },
          // le bras reste au contact le temps d'arrêter le bras armé, puis glisse vers la prise
          { t: 0.64, pose: croix },
          { t: 0.82, pose: prise },
          { t: 1.06, pose: prise },
          { t: 1.2, pose: riposte, ease: 'linear' },
          { t: 1.45, pose: prise },
          { t: 1.9, pose: prise },
        ],
      },
      {
        id: 'attaquant',
        label: 'Attaquant (bâton)',
        role: 'partenaire',
        placement: { pos: [0, 0, ATTAQUANT_Z], yaw: 180 },
        ...attaquant(),
      },
    ],
    objets: [baton],
    contacts: [blocage, saisie, contre],
    traces: [{ acteur: 'attaquant', membre: 'objet', objet: ID_BATON, couleur: '#f87171' }],
    etapes: [
      { t: 0, titre: 'L’attaque', texte: 'L’attaquant arme le bâton à sa droite pour frapper à l’horizontale vers la tête : le coup arrive sur notre gauche.' },
      {
        t: 0.3,
        titre: 'Bond en avant',
        texte: 'Dès que le bâton part, on rentre vers la main qui le tient : près de la main, le bâton n’a presque pas de vitesse.',
      },
      {
        t: 0.56,
        titre: 'Bras en croix',
        texte:
          'Bras gauche en haut, avant-bras vertical, paume vers l’attaquant : c’est la face musculaire qui reçoit l’avant-bras armé, près du poignet, jamais l’arête de l’os. Le bras droit en bas protège les côtes. Menton rentré.',
      },
      { t: 0.82, titre: 'Prise du bras', texte: 'Le bras gauche enroule le bras armé et le serre contre soi : le bâton ne peut plus revenir.' },
      {
        t: 1.1,
        titre: 'Contre-attaque',
        texte: 'Au corps à corps, uppercut au menton pendant que le bras armé reste contrôlé, puis on enchaîne jusqu’à neutraliser.',
      },
    ],
    regles: [
      regle('bond', 'Bond en avant, vers la main qui tient le bâton', 0.54, 0.58, (x) => {
        const p = x.scene(x.t).get('pratiquant')!.pose.hips.pos[2] - d.hips.pos[2]
        return { ok: p >= 0.3, detail: `avancée de ${Math.round(p * 100)} cm` }
      }),
      contactAtteint(blocage, 'Le bras haut arrête l’avant-bras armé, près du poignet'),
      faceDeBlocage(blocage, 'musculaire', 'Bloquer avec la face musculaire de l’avant-bras, pas avec l’os'),
      regle('croix', 'Bras en croix : un en haut pour la tête, un en bas pour les côtes', 0.55, 0.6, (x) => {
        const j = x.scene(x.t).get('pratiquant')!.local
        const haut = j.wristL.y > j.head.y - 0.02
        const bas = j.wristR.y < j.chest.y - 0.1 && j.wristR.x > 0
        return { ok: haut && bas, detail: haut ? (bas ? undefined : 'le bras bas ne couvre pas les côtes') : 'le bras haut ne couvre pas la tête' }
      }),
      batonLoinDeLaTete,
      mentonRentre('pratiquant', 0.5, 1.3),
      contactAtteint(contre, 'Riposte au menton, bras armé toujours contrôlé'),
    ],
  }
}
