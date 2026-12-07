import { mixPose, sequence } from './sample'
import type { ActorTrack, Clip, FootPose, HandPose, Key, Pose, Vec3 } from './types'

/*
 * Clips de démonstration de la phase 0 (poses clés écrites à la main).
 * Pratiquant en garde « orthodoxe » : pied gauche et main gauche devant.
 * Le miroir (bouton « Gaucher ») produit la garde inversée.
 *
 * À faire valider par un instructeur diplômé avant toute publication large.
 */

type PoseOverride = {
  hips?: Partial<Pose['hips']>
  chest?: Partial<Pose['chest']>
  head?: Partial<NonNullable<Pose['head']>>
  handL?: Partial<HandPose>
  handR?: Partial<HandPose>
  footL?: Partial<FootPose>
  footR?: Partial<FootPose>
}

export function pose(base: Pose, o: PoseOverride = {}): Pose {
  return {
    hips: { ...base.hips, ...o.hips },
    chest: { ...base.chest, ...o.chest },
    head: { ...base.head, ...o.head },
    handL: { ...base.handL, ...o.handL },
    handR: { ...base.handR, ...o.handR },
    footL: { ...base.footL, ...o.footL },
    footR: { ...base.footR, ...o.footR },
  }
}

/** Hauteur de cheville qui garde la plante du pied au sol quand le talon se lève. */
function heel(x: number, z: number, pitch: number, yaw: number): FootPose {
  const p = (pitch * Math.PI) / 180
  return { pos: [x, 0.08 * Math.cos(p) + 0.13 * Math.sin(p), z], pitch, yaw }
}

// ---------------------------------------------------------------------------
// Pratiquant
// ---------------------------------------------------------------------------

/** Position de garde générale (garde orthodoxe). */
export const GARDE: Pose = {
  hips: { pos: [-0.01, 0.88, 0], yaw: -30 },
  chest: { yaw: -22, pitch: 8 },
  head: { yaw: 16, pitch: 8 },
  handL: { pos: [0.1, 1.46, 0.37], roll: 15, elbow: [0.15, -1, 0.35] },
  handR: { pos: [-0.1, 1.48, 0.22], roll: 15, elbow: [0.15, -1, 0.3] },
  footL: { pos: [0.12, 0.08, 0.24], yaw: -15 },
  footR: heel(-0.15, -0.22, 10, -40),
}

const GARDE_INSPIRE = pose(GARDE, {
  hips: { pos: [-0.01, 0.868, 0.005] },
  chest: { pitch: 9 },
  handL: { pos: [0.1, 1.45, 0.37] },
  handR: { pos: [-0.1, 1.47, 0.22] },
})

/** Direct du bras avant, à l'impact. */
const JAB_IMPACT = pose(GARDE, {
  hips: { pos: [0.0, 0.87, 0.05], yaw: -38 },
  chest: { yaw: -42, pitch: 8 },
  head: { yaw: 30, pitch: 10 },
  handL: { pos: [0.06, 1.47, 0.76], roll: 88, elbow: [0.4, -1, 0] },
  handR: { pos: [-0.08, 1.48, 0.25] },
  footR: heel(-0.15, -0.22, 14, -40),
})

/** Direct du bras arrière, à l'impact : rotation complète des hanches et pivot du pied arrière. */
const CROSS_IMPACT = pose(GARDE, {
  hips: { pos: [0.02, 0.86, 0.07], yaw: 5 },
  chest: { yaw: 25, pitch: 10 },
  head: { yaw: -20, pitch: 10 },
  handL: { pos: [0.08, 1.49, 0.27], roll: 10 },
  handR: { pos: [-0.04, 1.47, 0.74], roll: 88, elbow: [0.4, -1, 0] },
  footR: heel(-0.13, -0.2, 25, -5),
})

/** Uppercut du bras arrière : temps de charge (genoux fléchis, épaule arrière basse). */
const UPPERCUT_CHARGE = pose(GARDE, {
  hips: { pos: [-0.03, 0.82, 0.02], yaw: -40 },
  chest: { yaw: -30, pitch: 12, roll: 8 },
  head: { yaw: 22, pitch: 8 },
  handL: { pos: [0.1, 1.44, 0.36] },
  handR: { pos: [-0.13, 1.24, 0.22], roll: -55, elbow: [0.1, -1, -0.2] },
})

/** Uppercut du bras arrière, à l'impact : coude sous le poing, paume vers soi. */
const UPPERCUT_IMPACT = pose(GARDE, {
  hips: { pos: [0.01, 0.89, 0.06], yaw: 0 },
  chest: { yaw: 18, pitch: 4, roll: -4 },
  head: { yaw: -15, pitch: 10 },
  handL: { pos: [0.08, 1.49, 0.28], roll: 10 },
  handR: { pos: [-0.01, 1.52, 0.46], roll: -80, elbow: [0.1, -1, 0] },
  footR: heel(-0.13, -0.2, 20, -15),
})

// ---------------------------------------------------------------------------
// Partenaire qui tient les pattes d'ours (placé en face, tourné de 180°)
// ---------------------------------------------------------------------------

const PARTENAIRE_Z = 1.3
const FACE: Vec3 = [0, 0, 1]

/** Partenaire en appui, pattes d'ours relevées. `avance` = pas en avant (m). */
function porteur(o: { L?: HandPose; R?: HandPose; avance?: number } = {}): Pose {
  const a = o.avance ?? 0
  return {
    hips: { pos: [0, 0.9, a], yaw: 0 },
    chest: { yaw: 0, pitch: 5 },
    head: { pitch: 6 },
    handL: o.L ?? { pos: [0.15, 1.44, 0.27 + a], roll: 0, pad: FACE, elbow: [0.4, -1, 0.1] },
    handR: o.R ?? { pos: [-0.15, 1.44, 0.27 + a], roll: 0, pad: FACE, elbow: [0.4, -1, 0.1] },
    footL: { pos: [0.15, 0.08, 0.09 + a], yaw: 8 },
    footR: { pos: [-0.15, 0.08, -0.09 + a], yaw: -12 },
  }
}

/** Cibles des pattes d'ours, exprimées dans le repère du partenaire. */
const PATTE_DIRECT_AVANT = porteur({ R: { pos: [-0.05, 1.49, 0.38], pad: FACE, elbow: [0.5, -1, 0] } })
const PATTE_DIRECT_ARRIERE = porteur({ L: { pos: [0.03, 1.49, 0.4], pad: FACE, elbow: [0.5, -1, 0] } })
const PATTE_UPPERCUT = porteur({
  avance: 0.35,
  L: { pos: [-0.03, 1.65, 0.76], pad: [0.245, -0.84, 0.49], elbow: [0.6, -1, -0.2] },
})

function partenaire(p: Pose, duree: number): ActorTrack {
  return {
    id: 'partenaire',
    label: 'Partenaire (pattes d’ours)',
    role: 'partenaire',
    placement: { pos: [0, 0, PARTENAIRE_Z], yaw: 180 },
    keys: [
      { t: 0, pose: p },
      { t: 0.2, pose: p },
      { t: duree, pose: p },
    ],
  }
}

function pratiquant(keys: Key[]): ActorTrack {
  return { id: 'pratiquant', label: 'Pratiquant', role: 'pratiquant', placement: { pos: [0, 0, 0], yaw: 0 }, keys }
}

// ---------------------------------------------------------------------------
// Clips
// ---------------------------------------------------------------------------

const garde: Clip = {
  id: 'garde',
  titre: 'Position de garde',
  duree: 2.4,
  acteurs: [
    pratiquant([
      { t: 0, pose: GARDE },
      { t: 1.2, pose: GARDE_INSPIRE },
      { t: 2.4, pose: GARDE },
    ]),
  ],
  etapes: [
    { t: 0, titre: 'Les pieds', texte: 'Pied avant orienté vers l’adversaire, pied arrière en diagonale, écartés d’environ la largeur des épaules. Talon arrière légèrement décollé.' },
    { t: 0.6, titre: 'Les jambes', texte: 'Genoux souples, poids réparti sur les deux jambes : on peut partir dans toutes les directions.' },
    { t: 1.2, titre: 'Les mains', texte: 'Mains ouvertes ou poings fermés à hauteur du visage, coudes près du corps pour couvrir les côtes.' },
    { t: 1.8, titre: 'La tête', texte: 'Menton rentré, épaules légèrement montées, regard sur l’adversaire.' },
  ],
}

const directAvant: Clip = {
  id: 'direct-avant',
  titre: 'Direct du bras avant (jab)',
  duree: 1.2,
  acteurs: [
    pratiquant([
      { t: 0, pose: GARDE },
      { t: 0.25, pose: GARDE },
      { t: 0.34, pose: { ...mixPose(GARDE, JAB_IMPACT, 0.55), handL: { ...mixPose(GARDE, JAB_IMPACT, 0.55).handL, roll: 30 } }, ease: 'in' },
      { t: 0.42, pose: JAB_IMPACT, ease: 'out' },
      { t: 0.5, pose: JAB_IMPACT },
      { t: 0.75, pose: GARDE, ease: 'inOut' },
      { t: 1.2, pose: GARDE },
    ]),
    partenaire(PATTE_DIRECT_AVANT, 1.2),
  ],
  etapes: [
    { t: 0, titre: 'Garde', texte: 'Départ en garde, mains hautes, menton rentré.' },
    { t: 0.3, titre: 'Départ', texte: 'Le poing avant part en ligne droite, sans armer ni reculer le bras. L’épaule avant commence à tourner.' },
    { t: 0.42, titre: 'Impact', texte: 'Bras presque tendu, poing tourné paume vers le sol, épaule avant qui protège le menton. La main arrière reste collée au visage.' },
    { t: 0.6, titre: 'Retour', texte: 'Le poing revient en garde par le même chemin, aussi vite qu’il est parti.' },
  ],
  traces: [{ acteur: 'pratiquant', membre: 'handL' }],
}

const directArriere: Clip = {
  id: 'direct-arriere',
  titre: 'Direct du bras arrière (cross)',
  duree: 1.4,
  acteurs: [
    pratiquant([
      { t: 0, pose: GARDE },
      { t: 0.25, pose: GARDE },
      { t: 0.37, pose: { ...mixPose(GARDE, CROSS_IMPACT, 0.5), handR: { ...mixPose(GARDE, CROSS_IMPACT, 0.5).handR, roll: 30 } }, ease: 'in' },
      { t: 0.48, pose: CROSS_IMPACT, ease: 'out' },
      { t: 0.58, pose: CROSS_IMPACT },
      { t: 0.88, pose: GARDE, ease: 'inOut' },
      { t: 1.4, pose: GARDE },
    ]),
    partenaire(PATTE_DIRECT_ARRIERE, 1.4),
  ],
  etapes: [
    { t: 0, titre: 'Garde', texte: 'Départ en garde, poids réparti sur les deux jambes.' },
    { t: 0.3, titre: 'Rotation', texte: 'Le pied arrière pivote sur l’avant du pied, talon vers l’extérieur. Les hanches puis les épaules tournent vers l’avant.' },
    { t: 0.48, titre: 'Impact', texte: 'Le poing arrière arrive en ligne droite, paume vers le sol. Le poids passe sur la jambe avant ; la main avant revient protéger le visage.' },
    { t: 0.7, titre: 'Retour', texte: 'Les hanches ramènent le bras en garde : on ne laisse pas le bras tendu.' },
  ],
  traces: [{ acteur: 'pratiquant', membre: 'handR' }],
}

const uppercut: Clip = {
  id: 'uppercut',
  titre: 'Uppercut du bras arrière',
  duree: 1.6,
  acteurs: [
    pratiquant([
      { t: 0, pose: GARDE },
      { t: 0.25, pose: GARDE },
      { t: 0.55, pose: UPPERCUT_CHARGE, ease: 'inOut' },
      { t: 0.68, pose: mixPose(UPPERCUT_CHARGE, UPPERCUT_IMPACT, 0.5), ease: 'in' },
      { t: 0.78, pose: UPPERCUT_IMPACT, ease: 'out' },
      { t: 0.88, pose: UPPERCUT_IMPACT },
      { t: 1.15, pose: GARDE, ease: 'inOut' },
      { t: 1.6, pose: GARDE },
    ]),
    partenaire(PATTE_UPPERCUT, 1.6),
  ],
  etapes: [
    { t: 0, titre: 'Garde', texte: 'Départ en garde, à courte distance de la cible.' },
    { t: 0.55, titre: 'Charge', texte: 'Les genoux fléchissent et l’épaule arrière descend légèrement. Le poing reste près du corps, sans partir vers l’arrière.' },
    { t: 0.78, titre: 'Impact', texte: 'Les jambes poussent et les hanches tournent : le poing monte vers le menton, coude sous le poing, paume tournée vers soi.' },
    { t: 1.0, titre: 'Retour', texte: 'Retour immédiat en garde, main avant restée collée au visage pendant toute la frappe.' },
  ],
  traces: [{ acteur: 'pratiquant', membre: 'handR' }],
}

const enchainementDirects = sequence(
  'enchainement-directs',
  'Enchaînement direct avant – direct arrière',
  [directAvant, directArriere],
  0.45,
)

const enchainementTrois = sequence(
  'enchainement-direct-direct-uppercut',
  'Enchaînement direct avant – direct arrière – uppercut',
  [directAvant, directArriere, uppercut],
  0.45,
)

export const CLIPS: Record<string, Clip> = Object.fromEntries(
  [garde, directAvant, directArriere, uppercut, enchainementDirects, enchainementTrois].map((c) => [c.id, c]),
)

export function getClip(id: string): Clip | undefined {
  return CLIPS[id]
}
