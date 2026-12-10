import { RAYON } from '../corps'
import { orienterObjet, etatObjet } from '../objets'
import { contactAtteint, distancePointSegment, faceDeBlocage, mentonRentre, regle, resteLoin } from '../regles'
import type { Clip, Contact, Objet, Pose } from '../types'
import { heel } from '../gardes'
import { decalageAvantBras, presenterFaces } from '../poser'
import { pose, POING, type Ctx } from './outils'

/*
 * Défense contre un coup de bâton circulaire, sur le côté, vers la tête.
 *
 * Telle qu'elle est enseignée dans le club de l'utilisateur (à faire valider) : l'attaquant
 * (droitier) frappe à l'horizontale vers la tête, le coup arrive sur notre gauche. On rentre
 * dans l'attaquant, on pose les DEUX avant-bras, faces musculaires devant, sur son avant-bras et
 * son bras (jamais l'arête de l'os) ; la main gauche saisit le poignet armé ; le poing droit
 * remonte vers son visage.
 *
 * Le coup « par le haut » a une autre défense (voir defense-baton-haut.ts).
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
  // armé : bras ouvert sur le côté droit, coude à hauteur d'épaule, bâton dressé derrière l'épaule
  const arme = orienterObjet(
    pose(base, {
      hips: { pos: [0.02, 0.9, -0.04], yaw: -25 },
      chest: { yaw: -40, pitch: 0 },
      head: { yaw: 35, pitch: 4 },
      handR: { pos: [-0.4, 1.62, -0.12], elbow: [1, 0, -0.2], ...POING },
    }),
    'handR',
    [0.1, 0.8, -0.6],
  )
  // la frappe part : pas du pied gauche, le bras revient de la droite à hauteur de tête,
  // le bâton traîne encore derrière la main
  const frappe = orienterObjet(
    pose(base, {
      hips: { pos: [0.02, 0.88, 0.22], yaw: 0 },
      chest: { yaw: 10, pitch: 6 },
      head: { yaw: -5, pitch: 6 },
      handR: { pos: [-0.5, 1.55, 0.6], elbow: [1, -0.3, 0], ...POING },
      footL: { pos: [0.24, 0.08, 0.42], yaw: 5 },
    }),
    'handR',
    [-0.7, 0.4, -0.6],
  )
  // arrêté net par les deux avant-bras : le bras ne passe plus, le bâton part vers l'extérieur
  const bloque = orienterObjet(
    pose(frappe, {
      hips: { pos: [0.02, 0.87, 0.26], yaw: 2 },
      chest: { yaw: 12, pitch: 8 },
      handR: { pos: [-0.5, 1.54, 0.62], elbow: [1, -0.3, 0], ...POING },
    }),
    'handR',
    [-0.9, 0.2, -0.3],
  )
  // poignet tenu : le bras armé reste écarté, le bâton pend à l'extérieur ; la main libre reste basse
  const tenu = orienterObjet(
    pose(bloque, {
      handL: { pos: [0.24, 1.14, 0.36], roll: 20, elbow: [0.3, -1, 0], main: 'ouverte' },
      hips: { pos: [0.02, 0.87, 0.28], yaw: 4 },
      chest: { yaw: 14, pitch: 10 },
      handR: { pos: [-0.52, 1.48, 0.62], elbow: [1, -0.5, 0], ...POING },
    }),
    'handR',
    [-0.9, -0.35, -0.25],
  )
  // le poing remonte au visage : la tête part en arrière
  const touche = pose(tenu, { head: { yaw: -5, pitch: -14 }, chest: { yaw: 14, pitch: 2 } })
  return {
    keys: [
      { t: 0, pose: repos },
      { t: 0.12, pose: repos },
      { t: 0.34, pose: arme },
      { t: 0.56, pose: frappe, ease: 'linear' },
      { t: 0.64, pose: bloque, ease: 'out' },
      { t: 0.84, pose: tenu },
      { t: 1.06, pose: tenu },
      { t: 1.18, pose: touche, ease: 'out' },
      { t: 1.7, pose: tenu },
    ],
  }
}

export function defenseBatonCirculaire(c: Ctx): Clip {
  const d = c.depart
  // bond dans l'attaquant ; les deux avant-bras se posent sur son bras armé, faces musculaires devant
  // avant-bras presque verticaux, face musculaire tournée vers le bras qui arrive (de notre gauche, devant)
  const versLeBras: [number, number, number] = [0.75, 0, 0.65]
  const deuxAvantBras: Pose = {
    hips: { pos: [0.07, 0.83, 0.72], yaw: 16 },
    chest: { yaw: 36, pitch: 12 },
    head: { yaw: 14, pitch: 18 },
    // gauche : sur l'avant-bras, près du poignet (la cible suit le bras de l'attaquant)
    handL: { pos: decalageAvantBras([0, 1, 0.15], versLeBras, RAYON.avantBras), sur: { acteur: 'attaquant', repere: 'avantBrasPoignetR' }, elbow: [0.6, -1, 0], main: 'ouverte' },
    // droit : sur le biceps
    handR: { pos: decalageAvantBras([0.1, 1, 0.15], versLeBras, RAYON.bras), sur: { acteur: 'attaquant', repere: 'brasR' }, elbow: [0.2, -1, 0], main: 'ouverte' },
    footL: { pos: [0.16, 0.08, 0.92], yaw: 14 },
    footR: heel(-0.12, 0.46, 22, -10),
  }
  // la main gauche glisse jusqu'au poignet et le saisit ; l'avant-bras droit reste sur le bras
  const saisie: Pose = pose(deuxAvantBras, {
    handL: { pos: [0, 0, -0.035], sur: { acteur: 'attaquant', repere: 'poignetR' }, roll: 0, elbow: [0.6, -1, 0], main: 'saisie' },
  })
  // le poing droit remonte vers le visage (la cible suit la tête de l'attaquant)
  const remonte: Pose = pose(saisie, {
    hips: { pos: [0.07, 0.82, 0.66], yaw: 18 },
    chest: { yaw: 26, pitch: 6 },
    handR: { pos: [0, -0.1, -0.03], sur: { acteur: 'attaquant', repere: 'menton' }, roll: -60, elbow: [0.1, -1, -0.2], ...POING },
    footR: heel(-0.12, 0.46, 30, 10),
  })
  const rentre: Pose = pose(saisie, { hips: { pos: [0.06, 0.83, 0.66], yaw: 16 }, footR: heel(-0.12, 0.46, 8, -5), handR: { pos: [-0.04, 1.47, 0.86], sur: undefined, roll: -20, elbow: [0.3, -1, 0], ...POING } })

  const blocageGauche: Contact = {
    id: 'avant-bras-gauche',
    t: 0.56,
    jusqua: 0.66,
    type: 'blocage',
    de: { acteur: 'pratiquant', surface: 'avantBrasMusculaireL' },
    sur: { acteur: 'attaquant', repere: 'avantBrasPoignetR' },
    tolerance: 0.04,
  }
  const blocageDroit: Contact = {
    id: 'avant-bras-droit',
    t: 0.56,
    jusqua: 1.0,
    type: 'blocage',
    de: { acteur: 'pratiquant', surface: 'avantBrasMusculaireR' },
    sur: { acteur: 'attaquant', repere: 'brasR' },
    tolerance: 0.04,
  }
  const prise: Contact = {
    id: 'poignet',
    t: 0.78,
    jusqua: 1.7,
    type: 'saisie',
    de: { acteur: 'pratiquant', surface: 'paumeL' },
    sur: { acteur: 'attaquant', repere: 'poignetR' },
    tolerance: 0.06,
  }
  const contre: Contact = {
    id: 'poing-au-visage',
    t: 1.18,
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

  const clip: Clip = {
    id: 'defense-baton-circulaire',
    titre: 'Défense contre coup de bâton circulaire',
    duree: 1.7,
    reglages: ['depart'],
    acteurs: [
      {
        id: 'pratiquant',
        label: 'Défenseur',
        role: 'pratiquant',
        placement: { pos: [0, 0, 0], yaw: 0 },
        keys: [
          { t: 0, pose: d },
          { t: 0.2, pose: d },
          { t: 0.56, pose: deuxAvantBras, ease: 'doux' },
          { t: 0.66, pose: deuxAvantBras },
          { t: 0.78, pose: saisie },
          { t: 1.0, pose: saisie },
          { t: 1.18, pose: remonte, ease: 'linear' },
          { t: 1.4, pose: rentre },
          { t: 1.7, pose: rentre },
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
    contacts: [blocageGauche, blocageDroit, prise, contre],
    traces: [{ acteur: 'attaquant', membre: 'objet', objet: ID_BATON, couleur: '#f87171' }],
    etapes: [
      { t: 0, titre: 'L’attaque', texte: 'L’attaquant arme le bâton sur sa droite pour frapper à l’horizontale vers la tête : le coup arrive sur notre gauche.' },
      {
        t: 0.3,
        titre: 'On rentre',
        texte: 'Dès que le bâton part, on rentre dans l’attaquant, vers le bras qui frappe : près du corps, le bâton n’a presque plus de force.',
      },
      {
        t: 0.56,
        titre: 'Les deux avant-bras',
        texte:
          'Les deux avant-bras se posent sur le bras armé, faces musculaires devant : le gauche sur l’avant-bras, près du poignet, le droit sur le biceps. Jamais l’arête de l’os. Menton rentré.',
      },
      { t: 0.7, titre: 'Saisir le poignet', texte: 'La main gauche glisse jusqu’au poignet armé et le saisit : le bâton ne peut plus revenir.' },
      { t: 1.0, titre: 'Poing au visage', texte: 'Le poing droit remonte le long du bras jusqu’au visage de l’attaquant, poignet toujours tenu.' },
    ],
    regles: [
      regle('bond', 'On rentre dans l’attaquant, vers le bras qui frappe', 0.54, 0.58, (x) => {
        const p = x.scene(x.t).get('pratiquant')!.pose.hips.pos[2] - d.hips.pos[2]
        return { ok: p >= 0.35, detail: `avancée de ${Math.round(p * 100)} cm` }
      }),
      contactAtteint(blocageGauche, 'Avant-bras gauche sur l’avant-bras armé, près du poignet'),
      contactAtteint(blocageDroit, 'Avant-bras droit sur le biceps'),
      faceDeBlocage(blocageGauche, 'musculaire', 'Avant-bras gauche : face musculaire devant, pas l’os'),
      faceDeBlocage(blocageDroit, 'musculaire', 'Avant-bras droit : face musculaire devant, pas l’os'),
      batonLoinDeLaTete,
      mentonRentre('pratiquant', 0.5, 1.3),
      contactAtteint(prise, 'La main gauche saisit le poignet armé'),
      contactAtteint(contre, 'Le poing droit remonte au visage, poignet toujours tenu'),
    ],
  }
  // chaque avant-bras présente sa face musculaire au bras armé, de l'arrivée jusqu'à la saisie
  return presenterFaces(clip, [
    { contact: blocageGauche, face: 'musculaire', cles: [0.56, 0.66] },
    { contact: blocageDroit, face: 'musculaire', cles: [0.56, 0.66, 0.78, 1.0] },
  ])
}
