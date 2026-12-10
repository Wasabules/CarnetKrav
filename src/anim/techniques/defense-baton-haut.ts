import { Vector3 } from 'three'
import { RAYON, repere, surface } from '../corps'
import { distanceSegments } from '../collisions'
import { orienterObjet, etatObjet } from '../objets'
import { atteindre, faceVers, orienterObjetAuxCles, presenterFaces, rollPourFace } from '../poser'
import { contactAtteint, distancePointSegment, mentonRentre, regle, resteLoin } from '../regles'
import type { Clip, Contact, Objet, Pose } from '../types'
import { heel } from '../gardes'
import { mixPose } from '../sample'
import { pose, POING, type Ctx } from './outils'

/*
 * Défense contre un coup de bâton par le haut (vers le dessus de la tête).
 *
 * Telle qu'elle est enseignée dans le club de l'utilisateur (à faire valider) : on rentre dans
 * l'attaquant, le bras gauche tendu vers le haut À L'INTÉRIEUR du bras armé, main ouverte, paume
 * vers l'intérieur, comme pour cisailler, coude remonté ; la tête collée au bras levé (l'oreille
 * contre le bras) ; en même temps coup de coude droit en rentrant. Le bâton glisse le long du bras,
 * vers l'extérieur. Puis le bras gauche enroule le bras armé et le serre sous l'aisselle ; puis
 * on frappe : genou dans les parties, puis à la tête.
 */

const ATTAQUANT_Z = 1.5
const ID_BATON = 'baton'

/** Attaquant : bâton dans la main droite, repère de l'attaquant (il regarde vers le défenseur). */
function attaquant(): Clip['acteurs'][number]['keys'] {
  const base: Pose = {
    hips: { pos: [0, 0.9, 0], yaw: -10 },
    chest: { yaw: -10, pitch: 4 },
    head: { yaw: 10, pitch: 6 },
    handL: { pos: [0.24, 1.3, 0.42], roll: 20, elbow: [0.3, -1, 0], main: 'ouverte' },
    handR: { pos: [-0.24, 1.0, 0.12], elbow: [0.4, -1, 0], ...POING },
    footL: { pos: [0.14, 0.08, 0.16], yaw: 5 },
    footR: { pos: [-0.14, 0.08, -0.14], yaw: -25 },
  }
  const repos = orienterObjet(base, 'handR', [0, -0.3, 1])
  // armé : bâton levé au-dessus de la tête, pointe en arrière, buste un peu en arrière
  const arme = orienterObjet(
    pose(base, {
      hips: { pos: [0.02, 0.9, -0.02], yaw: -15 },
      chest: { yaw: -15, pitch: -6 },
      head: { yaw: 12, pitch: 2 },
      handR: { pos: [-0.2, 1.9, 0.02], elbow: [0.7, 0.2, 0.3], ...POING },
    }),
    'handR',
    [0.1, 0.3, -1],
  )
  // le coup descend : pas du pied gauche, la main arrive au-dessus de nous, bâton encore dressé ;
  // le bras armé passe à l'extérieur du bras levé du défenseur
  const frappe = orienterObjet(
    pose(base, {
      hips: { pos: [0.02, 0.88, 0.24], yaw: 0 },
      chest: { yaw: 5, pitch: 8 },
      head: { yaw: 0, pitch: 4 },
      handL: { pos: [0.3, 1.1, 0.44], roll: 20, elbow: [0.3, -1, 0], main: 'ouverte' },
      handR: { pos: [-0.27, 1.86, 0.56], elbow: [0.8, 0, 0.4], ...POING },
      footL: { pos: [0.34, 0.08, 0.46], yaw: 5 },
    }),
    'handR',
    [-0.1, 1, 0],
  )
  // le bras armé glisse sur le bras levé, à l'extérieur : la main descend le long de l'épaule
  const glisse = orienterObjet(
    pose(frappe, {
      hips: { pos: [0.02, 0.87, 0.24], yaw: 2 },
      chest: { yaw: 8, pitch: 8 },
      handR: { pos: [-0.44, 1.48, 0.72], elbow: [0.9, -0.3, 0.3], ...POING },
    }),
    'handR',
    [-0.6, 0, 0.8],
  )
  // la main armée passe derrière l'épaule du défenseur, sous son bras qui vient par-dessus
  const tire = orienterObjet(
    pose(glisse, {
      hips: { pos: [0.02, 0.86, 0.28], yaw: 6 },
      chest: { yaw: 12, pitch: 16 },
      handR: { pos: [-0.37, 1.25, 0.86], elbow: [0.6, -1, 0.2], ...POING },
    }),
    'handR',
    [-0.5, -0.8, 0.3],
  )
  // bras serré sous l'aisselle du défenseur : la main armée suit son corps, l'attaquant est tiré en avant
  const serre: Pose = pose(tire, {
    hips: { pos: [0.02, 0.86, 0.31], yaw: 8 },
    chest: { yaw: 14, pitch: 18 },
    head: { yaw: -5, pitch: 12 },
    handR: { pos: [-0.07, -0.02, 0.12], sur: { acteur: 'pratiquant', repere: 'aisselleL' }, elbow: [0.4, -1, 0.2], ...POING },
    // la main libre se replie contre le ventre : elle ne gêne pas les coups
    handL: { pos: [0.26, 1.04, 0.4], roll: 20, elbow: [0.3, -1, 0], main: 'ouverte' },
    // tiré en avant, il ramène le pied arrière pour ne pas tomber
    footR: { pos: [-0.14, 0.08, -0.02], yaw: -20 },
  })
  // genou dans les parties : il se plie en avant, les hanches reculent
  const plie = pose(serre, { handR: { pos: [-0.07, -0.02, 0.07] }, hips: { pos: [0.02, 0.84, 0.22], yaw: 8 }, chest: { yaw: 14, pitch: 26 }, head: { yaw: -5, pitch: 18 } })
  // coup à la tête : la tête part sur le côté
  const tete = pose(plie, { chest: { yaw: 14, pitch: 24 }, head: { yaw: 18, pitch: 12, roll: 10 } })
  return [
    { t: 0, pose: repos },
    { t: 0.12, pose: repos },
    { t: 0.34, pose: arme, ease: 'doux' },
    { t: 0.54, pose: frappe, ease: 'linear' },
    { t: 0.64, pose: glisse, ease: 'doux' },
    { t: 0.76, pose: tire, ease: 'doux' },
    { t: 0.9, pose: serre, ease: 'doux' },
    { t: 1.08, pose: serre },
    { t: 1.18, pose: plie, ease: 'out' },
    { t: 1.42, pose: plie },
    { t: 1.52, pose: tete, ease: 'out' },
    { t: 1.85, pose: tete },
  ]
}

export function defenseBatonHaut(c: Ctx): Clip {
  const d = c.depart
  // on rentre : bras gauche tendu vers le haut, main ouverte ; tête collée au bras ; coude droit en avant
  const entreeSansPaume: Pose = {
    hips: { pos: [0.04, 0.83, 0.74], yaw: 8 },
    chest: { yaw: 12, pitch: 10 },
    head: { yaw: -8, pitch: 12, roll: -12 },
    handL: { pos: [0.134, 1.828, 0.99], elbow: [-0.2, 0.5, 0.6], main: 'ouverte' },
    // coude droit remontant sous le menton de l'attaquant, la main près de la tempe
    handR: { pos: [-0.05, 1.68, 0.97], roll: 0, elbow: [0, -0.2, 1], ...POING },
    footL: { pos: [0.2, 0.08, 0.94], yaw: 8 },
    footR: heel(-0.12, 0.48, 22, -10),
  }
  // paume vers l'intérieur (vers la tête) : c'est la face de la paume qui regarde le milieu du corps
  const entree: Pose = { ...entreeSansPaume, handL: { ...entreeSansPaume.handL, roll: rollPourFace(entreeSansPaume, 'L', new Vector3(-1, 0, 0)) } }
  // en chemin, la main gauche monte par l'extérieur du visage (depuis une garde basse, elle le
  // traverserait). Trois segments : accélération (0,14 → 0,30), vitesse constante (→ 0,44),
  // freinage (→ 0,54), avec la même vitesse aux deux clés intermédiaires.
  const v = 1 / (0.16 / 3 + 0.14 + 0.1 / 3)
  const enChemin = (f: number): Pose => {
    const mi = mixPose(d, entree, f)
    return { ...mi, handL: { ...mi.handL, pos: [mi.handL.pos[0] + 0.12, mi.handL.pos[1], mi.handL.pos[2]], elbow: [1, 0.2, 0] } }
  }
  const monte1 = enChemin((v * 0.16) / 3)
  const monte2 = enChemin((v * 0.16) / 3 + v * 0.14)
  // après le coude, le poing droit redescend devant la poitrine
  const garde: Pose = pose(entree, { handR: { pos: [-0.02, 1.26, 0.95], roll: 0, elbow: [0, -1, 0], ...POING } })
  // le bras gauche passe par-dessus le bras armé : le coude sort vers l'extérieur…
  const passe: Pose = pose(garde, {
    head: { yaw: 8, pitch: 12, roll: -4 },
    handL: { pos: [0.32, 1.74, 1.0], elbow: [1, 0.2, -0.2], main: 'ouverte' },
  })
  // …l'avant-bras redescend à l'extérieur du bras armé…
  const dessus: Pose = pose(passe, {
    head: { yaw: 6, pitch: 12, roll: 0 },
    handL: { pos: [0.52, 1.24, 0.9], roll: 0, elbow: [1, 0.3, -0.3], main: 'ouverte' },
  })
  // …et remonte dessous : le bras armé est serré sous l'aisselle
  const enroule: Pose = pose(entree, {
    hips: { pos: [0.04, 0.83, 0.72], yaw: 12 },
    chest: { yaw: 16, pitch: 8 },
    head: { yaw: 0, pitch: 14, roll: 0 },
    handL: { pos: [0.2, 1.12, 0.98], roll: -60, elbow: [1, -1, -0.2], main: 'ouverte' },
    handR: { pos: [-0.14, 1.24, 0.9], roll: 0, elbow: [0.3, -1, 0], ...POING },
  })
  // genou droit dans les parties : la hanche pousse, la cuisse monte, le tibia pend sous le genou
  const genou: Pose = pose(enroule, {
    hips: { pos: [0.04, 0.85, 0.72], yaw: 8, pitch: -4 },
    chest: { yaw: 12, pitch: 0 },
    footR: { pos: [0.06, 0.4, 0.82], yaw: 10, pitch: 40 },
  })
  // coup de poing droit à la tête, bras armé toujours serré
  const poing: Pose = pose(enroule, {
    hips: { pos: [0.04, 0.83, 0.72], yaw: 14 },
    chest: { yaw: 20, pitch: 10 },
    handR: { pos: [0.02, 1.36, 1.14], roll: 60, elbow: [0.4, -0.6, 0], ...POING },
    footR: heel(-0.12, 0.5, 30, 15),
  })

  const brasLeve: Contact = {
    id: 'bras-leve',
    t: 0.54,
    jusqua: 0.56,
    type: 'blocage',
    de: { acteur: 'pratiquant', surface: 'avantBrasDosL' },
    sur: { acteur: 'attaquant', repere: 'avantBrasR' },
    tolerance: 0.05,
  }
  const coude: Contact = {
    id: 'coude',
    t: 0.54,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'coudeR' },
    sur: { acteur: 'attaquant', repere: 'menton' },
    tolerance: 0.05,
  }
  const enroulement: Contact = {
    id: 'enroulement',
    t: 0.9,
    jusqua: 1.85,
    type: 'saisie',
    de: { acteur: 'pratiquant', surface: 'avantBrasMusculaireL' },
    sur: { acteur: 'attaquant', repere: 'coudeR' },
    tolerance: 0.06,
  }
  // le bras armé est coincé sous l'aisselle
  const aisselle: Contact = {
    id: 'aisselle',
    t: 0.9,
    jusqua: 1.85,
    type: 'saisie',
    // la face qui touche dépend de la rotation de l'avant-bras : choisie plus bas
    de: { acteur: 'attaquant', surface: 'avantBrasDosR' },
    sur: { acteur: 'pratiquant', repere: 'aisselleL' },
    tolerance: 0.05,
  }
  const genouAuxParties: Contact = {
    id: 'genou',
    t: 1.18,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'genouR' },
    sur: { acteur: 'attaquant', repere: 'entrejambe' },
    tolerance: 0.06,
  }
  const coupTete: Contact = {
    id: 'tete',
    t: 1.52,
    type: 'frappe',
    de: { acteur: 'pratiquant', surface: 'phalangesR' },
    sur: { acteur: 'attaquant', repere: 'machoireL' },
    tolerance: 0.05,
  }
  const baton: Objet = { id: ID_BATON, type: 'baton', porteurs: [{ t: 0, acteur: 'attaquant', main: 'R' }] }

  const clip: Clip = {
    id: 'defense-baton-haut',
    titre: 'Défense contre coup de bâton par le haut',
    duree: 1.85,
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
          { t: 0.14, pose: d },
          { t: 0.3, pose: monte1, ease: 'in' },
          { t: 0.44, pose: monte2, ease: 'linear' },
          { t: 0.54, pose: entree, ease: 'out' },
          { t: 0.62, pose: garde, ease: 'doux' },
          { t: 0.66, pose: garde },
          { t: 0.73, pose: passe, ease: 'doux' },
          { t: 0.81, pose: dessus, ease: 'doux' },
          { t: 0.9, pose: enroule, ease: 'doux' },
          { t: 1.04, pose: enroule },
          { t: 1.18, pose: genou, ease: 'out' },
          { t: 1.34, pose: enroule },
          { t: 1.52, pose: poing, ease: 'linear' },
          { t: 1.85, pose: enroule },
        ],
      },
      {
        id: 'attaquant',
        label: 'Attaquant (bâton)',
        role: 'partenaire',
        placement: { pos: [0, 0, ATTAQUANT_Z], yaw: 180 },
        keys: attaquant(),
      },
    ],
    objets: [baton],
    contacts: [brasLeve, coude, enroulement, aisselle, genouAuxParties, coupTete],
    traces: [{ acteur: 'attaquant', membre: 'objet', objet: ID_BATON, couleur: '#f87171' }],
    etapes: [
      { t: 0, titre: 'L’attaque', texte: 'L’attaquant lève le bâton au-dessus de sa tête pour frapper vers le dessus de la nôtre.' },
      { t: 0.14, titre: 'On rentre', texte: 'Dès que le bâton monte, on rentre dans l’attaquant : près du corps, le bâton n’a plus de force.' },
      {
        t: 0.54,
        titre: 'Bras tendu, coude',
        texte:
          'Bras gauche tendu vers le haut, à l’intérieur du bras armé, main ouverte, paume vers l’intérieur, comme pour cisailler ; l’oreille collée au bras. En même temps, coup de coude droit en rentrant.',
      },
      { t: 0.64, titre: 'Le bâton glisse', texte: 'Le bras armé glisse sur le bras levé : le bâton part vers l’extérieur, loin de la tête.' },
      { t: 0.7, titre: 'Enrouler le bras', texte: 'Le bras gauche passe par-dessus le bras armé et le serre sous l’aisselle : le bâton ne peut plus revenir.' },
      { t: 1.06, titre: 'Frapper', texte: 'Bras toujours serré : genou dans les parties, puis coup à la tête, jusqu’à neutraliser.' },
    ],
    regles: [
      regle('bond', 'On rentre dans l’attaquant', 0.52, 0.56, (x) => {
        const p = x.scene(x.t).get('pratiquant')!.pose.hips.pos[2] - d.hips.pos[2]
        return { ok: p >= 0.35, detail: `avancée de ${Math.round(p * 100)} cm` }
      }),
      regle('bras-tendu', 'Bras gauche tendu vers le haut', 0.54, 0.64, (x) => {
        const j = x.scene(x.t).get('pratiquant')!.local
        const pli = (j.elbowL.clone().sub(j.shoulderL).angleTo(j.wristL.clone().sub(j.elbowL)) * 180) / Math.PI
        const haut = j.wristL.y > j.head.y + 0.15
        return { ok: pli < 30 && haut, detail: haut ? `coude plié de ${Math.round(pli)}°` : 'main pas assez haute' }
      }),
      regle('paume', 'Main ouverte, paume vers l’intérieur', 0.52, 0.64, (x) => {
        const j = x.scene(x.t).get('pratiquant')!.local
        const vers = surface(j, 'paumeL').normale.dot(new Vector3(-1, 0, 0).applyQuaternion(j.qChest))
        return { ok: j.mainL === 'ouverte' && vers > 0.5, detail: `paume tournée à ${Math.round((Math.acos(Math.max(-1, Math.min(1, vers))) * 180) / Math.PI)}° de l’intérieur` }
      }),
      regle('oreille', 'Oreille collée au bras levé', 0.54, 0.64, (x) => {
        const j = x.scene(x.t).get('pratiquant')!.local
        const e = distanceSegments(repere(j, 'oreilleL'), repere(j, 'oreilleL'), j.shoulderL, j.elbowL) - RAYON.bras
        return { ok: e <= 0.04, detail: `à ${Math.round(e * 100)} cm du bras` }
      }),
      contactAtteint(coude, 'Coup de coude droit en rentrant, au menton'),
      resteLoin(
        'baton-tete',
        'Le bâton ne touche pas la tête',
        0.4,
        1.0,
        (x) => {
          const sc = x.scene(x.t)
          const e = etatObjet(baton, sc, x.t)!
          return distancePointSegment(sc.get('pratiquant')!.monde.head, e.dangereux.a, e.dangereux.b) - RAYON.tete
        },
        0.05,
      ),
      regle('aisselle', 'Bras armé serré sous l’aisselle', 0.9, 1.85, (x) => {
        const sc = x.scene(x.t)
        const a = sc.get('attaquant')!.monde
        const e = distancePointSegment(repere(sc.get('pratiquant')!.monde, 'aisselleL'), a.elbowR, a.wristR) - RAYON.avantBras
        return { ok: e <= 0.04, detail: `avant-bras à ${Math.round(e * 100)} cm de l’aisselle` }
      }),
      mentonRentre('pratiquant', 0.6, 1.8),
      contactAtteint(genouAuxParties, 'Genou dans les parties'),
      contactAtteint(coupTete, 'Coup de poing à la tête, bras toujours serré'),
    ],
  }
  // chaque contact porte : le moteur ajuste la main ou le pied jusqu'à toucher
  let out = atteindre(clip, coude, 'handR')
  out = atteindre(out, brasLeve, 'handR', 'sur')
  // l'avant-bras gauche passe sous le coude armé, face musculaire contre lui
  const serrees = [0.9, 1.04, 1.18, 1.34, 1.52, 1.85]
  out = atteindre(out, enroulement, 'handL')
  out = presenterFaces(out, [{ contact: enroulement, face: 'musculaire', cles: serrees }])
  out = atteindre(out, enroulement, 'handL')
  out = atteindre(out, genouAuxParties, 'footR', 'de', { masque: [0, 1, 1] })
  out = atteindre(out, coupTete, 'handR')
  // le bâton : dressé quand le coup descend, puis il glisse vers l'extérieur ; bras serré, il pend derrière le défenseur
  out = orienterObjetAuxCles(out, 'attaquant', 'handR', [-0.6, -0.8, 0], [0.9, 1.08, 1.18, 1.42, 1.52, 1.85])
  // la face de l'avant-bras armé qui touche l'aisselle dépend de sa rotation : on la cherche une fois tout posé
  const face = faceVers(out, aisselle.t, { acteur: 'attaquant', cote: 'R' }, aisselle.sur)
  return { ...out, contacts: out.contacts?.map((x) => (x.id === aisselle.id ? { ...x, de: { ...x.de, surface: face } } : x)) }
}
