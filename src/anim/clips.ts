import {
  add,
  GARDE_DEFAUT,
  gardeActive,
  gardePassive,
  gardeSemiPassive,
  hauteurTexte,
  pivot,
  pose,
  poseDepart,
  type GardeConfig,
} from './gardes'
import { chaine, mixPose, sequence } from './sample'
import type { ActorTrack, Clip, HandPose, Key, Pose, Step, Variante, Variantes, Vec3 } from './types'

/*
 * Clips de démonstration (poses clés écrites à la main), construits à partir de la
 * garde choisie : la frappe part de la position de départ (passive, semi-passive ou
 * active) et revient en garde active à la hauteur réglée.
 * Pratiquant en garde « orthodoxe » : pied gauche et main gauche devant.
 * Le miroir (bouton « Gaucher ») produit la garde inversée.
 *
 * À faire valider par un instructeur diplômé avant toute publication large.
 */

export { pose } from './gardes'

/** Garde active par défaut (poings à hauteur des épaules). */
export const GARDE: Pose = gardeActive(GARDE_DEFAUT.hauteur)

interface Ctx {
  cfg: GardeConfig
  /** Variantes choisies dans le lecteur. */
  v: Variantes
  /** Pose de départ. */
  depart: Pose
  /** Garde active de retour. */
  garde: Pose
}

function ctx(cfg: GardeConfig, v: Variantes = {}): Ctx {
  return { cfg, v, depart: poseDepart(cfg), garde: gardeActive(cfg.hauteur) }
}

/** Même garde, mais en partant déjà en garde active (pour la suite d'un enchaînement). */
function enGarde(c: Ctx): Ctx {
  return { cfg: { ...c.cfg, depart: 'active' }, v: c.v, depart: c.garde, garde: c.garde }
}

/** Poing fermé, poignet dans l'axe. */
const POING: Partial<HandPose> = { ouverte: 0, poignet: 0 }

// ---------------------------------------------------------------------------
// Textes qui dépendent de la garde
// ---------------------------------------------------------------------------

function texteDepart(c: Ctx, precision = ''): Step {
  const fin = precision ? ` ${precision}` : ''
  switch (c.cfg.depart) {
    case 'passive':
      return {
        t: 0,
        titre: 'Départ en position neutre',
        texte: `Mains basses, sans garde : le coup part sans geste préparatoire (« sans appel ») et le pied avant avance en même temps.${fin}`,
      }
    case 'semi-passive':
      return {
        t: 0,
        titre: 'Départ en garde semi-passive',
        texte: `Mains ouvertes devant la poitrine : la main se ferme pendant le trajet, sans armer.${fin}`,
      }
    default:
      return { t: 0, titre: 'Garde', texte: `Départ en garde active, poings ${hauteurTexte(c.cfg.hauteur)}, menton rentré.${fin}` }
  }
}

function texteRetour(c: Ctx, t: number, actif: string): Step {
  return {
    t,
    titre: 'Retour',
    texte: c.cfg.depart === 'active' ? actif : `${actif} On reste ensuite en garde active, poings ${hauteurTexte(c.cfg.hauteur)}.`,
  }
}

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
/** Crochet : patte tenue devant le visage, côté droit du partenaire, tournée vers le poing qui arrive. */
const PATTE_CROCHET = porteur({
  avance: 0.25,
  R: { pos: [-0.05, 1.45, 0.557], pad: [-0.569, -0.115, 0.814], elbow: [0.5, -1, 0] },
})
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

/** Couleur des trajectoires de pied (pivot du talon). */
const PIVOT = '#5eead4'

/** Pose intermédiaire du trajet, avec une rotation de poing donnée pour une main. */
function trajet(a: Pose, b: Pose, u: number, main: 'handL' | 'handR', roll: number): Pose {
  return avecRoll(mixPose(a, b, u), main, roll)
}

function avecRoll(p: Pose, main: 'handL' | 'handR', roll: number): Pose {
  return { ...p, [main]: { ...p[main], roll } }
}

// ---------------------------------------------------------------------------
// Clips
// ---------------------------------------------------------------------------

/** Les trois gardes, de la plus discrète à la plus prête. */
function garde(c: Ctx): Clip {
  const passive = gardePassive()
  const semi = gardeSemiPassive()
  const active = c.garde
  const inspire = pose(active, {
    hips: { pos: add(active.hips.pos, [0, -0.012, 0.005]) },
    chest: { pitch: (active.chest.pitch ?? 0) + 1 },
    handL: { pos: add(active.handL.pos, [0, -0.01, 0]) },
    handR: { pos: add(active.handR.pos, [0, -0.01, 0]) },
  })
  return {
    id: 'garde',
    titre: 'Position de garde',
    duree: 4.4,
    reglages: ['hauteur'],
    acteurs: [
      pratiquant([
        { t: 0, pose: passive },
        { t: 0.8, pose: passive },
        { t: 1.5, pose: semi, ease: 'inOut' },
        { t: 2.3, pose: semi },
        { t: 3.0, pose: active, ease: 'inOut' },
        { t: 3.7, pose: inspire },
        { t: 4.4, pose: active },
      ]),
    ],
    etapes: [
      {
        t: 0,
        titre: 'Garde passive (position neutre)',
        texte: 'Debout, détendu, pieds à largeur des hanches, mains basses. C’est la situation de surprise : rien n’annonce qu’on est prêt.',
      },
      {
        t: 1.1,
        titre: 'Garde semi-passive',
        texte: 'Petit pas en avant du pied gauche, poids sur l’avant des pieds. Mains ouvertes devant la poitrine, paumes vers l’avant : on se protège sans paraître agressif.',
      },
      {
        t: 2.7,
        titre: 'Garde active',
        texte: `Poings fermés ${hauteurTexte(c.cfg.hauteur)}, coudes près du corps pour couvrir les côtes. Pied arrière en diagonale, talon légèrement décollé, genoux souples.`,
      },
      { t: 3.5, titre: 'La tête', texte: 'Menton rentré, regard sur l’adversaire. La hauteur des poings dépend des clubs : réglez-la comme on vous l’enseigne.' },
    ],
  }
}

function directAvant(c: Ctx): Clip {
  const g = c.garde
  const impact = pose(g, {
    hips: { pos: [0.0, 0.87, 0.06], yaw: -40 },
    chest: { yaw: -46, pitch: 8 },
    head: { yaw: 33, pitch: 10 },
    // roll réglé pour que la ligne des jointures soit horizontale (paume vers le sol)
    handL: { pos: [0.06, 1.47, 0.76], roll: 100, elbow: [0.4, -1, 0], ...POING },
    handR: { pos: add(g.handR.pos, [0.02, 0, 0.03]) },
    footL: pivot(g.footL, -18, 0),
    footR: pivot(g.footR, -34, 22),
  })
  return {
    id: 'direct-avant',
    titre: 'Direct du bras avant (jab)',
    duree: 1.2,
    reglages: ['depart', 'hauteur'],
    acteurs: [
      pratiquant([
        { t: 0, pose: c.depart },
        { t: 0.25, pose: c.depart },
        { t: 0.34, pose: trajet(c.depart, impact, 0.55, 'handL', 30), ease: 'in' },
        { t: 0.42, pose: impact, ease: 'out' },
        { t: 0.5, pose: impact },
        { t: 0.75, pose: g, ease: 'inOut' },
        { t: 1.2, pose: g },
      ]),
      partenaire(PATTE_DIRECT_AVANT, 1.2),
    ],
    etapes: [
      texteDepart(c),
      {
        t: 0.3,
        titre: 'Départ',
        texte: 'Le poing avant part en premier, en ligne droite, sans armer. Le pied arrière pousse dans le sol (talon qui se lève) pour lancer le corps vers l’avant.',
      },
      {
        t: 0.42,
        titre: 'Impact',
        texte: 'La hanche et l’épaule avant ont tourné vers la cible pour allonger le coup. Bras presque tendu, paume vers le sol, menton derrière l’épaule avant ; l’autre main reste en garde.',
      },
      texteRetour(c, 0.6, 'Le poing revient en garde par le même chemin, aussi vite qu’il est parti.'),
    ],
    traces: [{ acteur: 'pratiquant', membre: 'handL' }],
  }
}

function directArriere(c: Ctx): Clip {
  const g = c.garde
  const impact = pose(g, {
    hips: { pos: [0.03, 0.86, 0.08], yaw: 12 },
    chest: { yaw: 30, pitch: 10 },
    head: { yaw: -24, pitch: 10 },
    handL: { pos: add(g.handL.pos, [-0.02, 0.02, -0.1]), roll: 10 },
    handR: { pos: [-0.04, 1.47, 0.75], roll: 95, elbow: [0.4, -1, 0], ...POING },
    footL: pivot(g.footL, -12, 0),
    footR: pivot(g.footR, 6, 34),
  })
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
        { t: 0.41, pose: avecRoll(chaine(c.depart, impact, { pieds: 0.95, bassin: 0.85, buste: 0.7, bras: 0.45 }), 'handR', 40), ease: 'linear' },
        { t: 0.48, pose: impact, ease: 'out' },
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
  }
}

function uppercut(c: Ctx): Clip {
  const g = c.garde
  const charge = pose(g, {
    hips: { pos: [-0.03, 0.82, 0.02], yaw: -42 },
    chest: { yaw: -32, pitch: 12, roll: 8 },
    head: { yaw: 24, pitch: 8 },
    handL: { pos: add(g.handL.pos, [0, -0.02, -0.01]) },
    handR: { pos: [-0.13, Math.min(1.24, g.handR.pos[1] - 0.1), 0.22], roll: -55, elbow: [0.1, -1, -0.2], ...POING },
    footR: pivot(g.footR, -44, 6),
  })
  const impact = pose(g, {
    hips: { pos: [0.02, 0.9, 0.06], yaw: 8 },
    chest: { yaw: 22, pitch: 4, roll: -4 },
    head: { yaw: -18, pitch: 10 },
    handL: { pos: add(g.handL.pos, [-0.02, 0.02, -0.09]), roll: 10 },
    handR: { pos: [-0.01, 1.52, 0.46], roll: -80, elbow: [0.1, -1, 0], ...POING },
    footR: pivot(g.footR, 0, 28),
  })
  return {
    id: 'uppercut',
    titre: 'Uppercut du bras arrière',
    duree: 1.6,
    reglages: ['depart', 'hauteur'],
    acteurs: [
      pratiquant([
        { t: 0, pose: c.depart },
        { t: 0.25, pose: c.depart },
        { t: 0.55, pose: charge, ease: 'inOut' },
        { t: 0.65, pose: chaine(charge, impact, { pieds: 0.6, bassin: 0.5, buste: 0.3, bras: 0.18 }), ease: 'in' },
        { t: 0.72, pose: chaine(charge, impact, { pieds: 0.95, bassin: 0.9, buste: 0.75, bras: 0.6 }), ease: 'linear' },
        { t: 0.78, pose: impact, ease: 'out' },
        { t: 0.88, pose: impact },
        { t: 1.15, pose: g, ease: 'inOut' },
        { t: 1.6, pose: g },
      ]),
      partenaire(PATTE_UPPERCUT, 1.6),
    ],
    etapes: [
      texteDepart(c, 'On est à courte distance de la cible.'),
      {
        t: 0.55,
        titre: 'Charge',
        texte: 'Les genoux fléchissent et l’épaule arrière descend légèrement. Le poing reste près du corps, sans partir vers l’arrière.',
      },
      {
        t: 0.65,
        titre: 'Poussée',
        texte: 'Le pied arrière pousse et pivote, talon vers l’extérieur ; les hanches tournent et remontent. C’est cette poussée des jambes qui fait monter le poing.',
      },
      {
        t: 0.78,
        titre: 'Impact',
        texte: 'Le poing monte vers le menton, coude sous le poing, paume tournée vers soi. Hanches et épaules ont tourné face à la cible.',
      },
      texteRetour(c, 1.0, 'Retour immédiat en garde ; la main avant est restée en protection pendant toute la frappe.'),
    ],
    traces: [
      { acteur: 'pratiquant', membre: 'handR' },
      { acteur: 'pratiquant', membre: 'footR', couleur: PIVOT },
    ],
  }
}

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

/** Variante choisie, ou la première option si rien (ou une valeur inconnue) n'est demandé. */
function variante(c: Ctx, v: Variante): string {
  const id = c.v[v.id]
  return v.options.some((o) => o.id === id) ? id : v.options[0].id
}

/** Crochet du bras avant : pivot du pied avant, hanches et épaules tournent d'un bloc. */
function crochet(c: Ctx): Clip {
  const g = c.garde
  // vertical (« pinte ») : le poing garde presque l'orientation de la garde, sans tourner l'avant-bras
  const vertical = variante(c, VARIANTE_POING_CROCHET) === 'vertical'
  const roll = vertical ? 0 : 85
  const impact = pose(g, {
    hips: { pos: [0.0, 0.87, 0.03], yaw: -52 },
    chest: { yaw: -62, pitch: 6 },
    head: { yaw: 50, pitch: 10 },
    handL: { pos: [0.15, 1.43, 0.6], roll, elbow: [1, 0.15, 0], ...POING },
    handR: { pos: add(g.handR.pos, [0.01, 0.01, 0.0]) },
    footL: pivot(g.footL, -65, 12),
    footR: pivot(g.footR, -46, 14),
  })
  // le coude monte à hauteur du poing, le poing décrit un arc court (sans armer vers l'arrière)
  const arc = pose(chaine(c.depart, impact, { pieds: 0.9, bassin: 0.8, buste: 0.65, bras: 0 }), {
    handL: { pos: [0.27, 1.42, 0.5], roll: vertical ? 5 : 55, elbow: [1, 0.1, -0.2], ...POING },
  })
  return {
    id: 'crochet',
    titre: 'Crochet du bras avant',
    duree: 1.3,
    reglages: ['depart', 'hauteur'],
    variantes: [VARIANTE_POING_CROCHET],
    acteurs: [
      pratiquant([
        { t: 0, pose: c.depart },
        { t: 0.25, pose: c.depart },
        { t: 0.33, pose: chaine(c.depart, arc, { pieds: 0.55, bassin: 0.45, buste: 0.3, bras: 0.35 }), ease: 'in' },
        { t: 0.39, pose: arc, ease: 'linear' },
        { t: 0.45, pose: impact, ease: 'out' },
        { t: 0.53, pose: impact },
        { t: 0.8, pose: g, ease: 'inOut' },
        { t: 1.3, pose: g },
      ]),
      partenaire(PATTE_CROCHET, 1.3),
    ],
    etapes: [
      texteDepart(c, 'Distance courte : le crochet ne se donne pas de loin.'),
      {
        t: 0.3,
        titre: 'Le pied avant',
        texte: 'Le pied avant pivote sur l’avant du pied, talon vers l’extérieur, et le genou avant tourne vers l’intérieur. Les hanches lancent la rotation.',
      },
      {
        t: 0.39,
        titre: 'Le coude monte',
        texte: 'Le coude monte à hauteur du poing, sans armer vers l’arrière. Hanches et épaules tournent d’un bloc ; le bras reste plié et verrouillé.',
      },
      {
        t: 0.45,
        titre: 'Impact',
        texte: vertical
          ? 'Bras plié à environ 90°, avant-bras parallèle au sol. Poing vertical, pouce en haut et paume tournée vers soi, comme si on tenait une pinte : le poignet reste dans l’axe. L’autre main reste en garde.'
          : 'Bras plié à environ 90°, coude à hauteur du poing. Poing horizontal, paume vers le sol, comme si on regardait sa montre. L’autre main reste en garde.',
      },
      texteRetour(c, 0.65, 'Le bras revient en garde par le même chemin, coude serré contre le corps.'),
    ],
    traces: [
      { acteur: 'pratiquant', membre: 'handL' },
      { acteur: 'pratiquant', membre: 'footL', couleur: PIVOT },
    ],
  }
}

function enchainementDirects(c: Ctx): Clip {
  const clip = sequence(
    'enchainement-directs',
    'Enchaînement direct avant – direct arrière',
    [directAvant(c), directArriere(enGarde(c))],
    0.45,
  )
  return { ...clip, reglages: ['depart', 'hauteur'] }
}

function enchainementTrois(c: Ctx): Clip {
  const clip = sequence(
    'enchainement-direct-direct-uppercut',
    'Enchaînement direct avant – direct arrière – uppercut',
    [directAvant(c), directArriere(enGarde(c)), uppercut(enGarde(c))],
    0.45,
  )
  return { ...clip, reglages: ['depart', 'hauteur'] }
}

// ---------------------------------------------------------------------------
// Accès aux clips
// ---------------------------------------------------------------------------

const BUILDERS: Record<string, (c: Ctx) => Clip> = {
  garde,
  'direct-avant': directAvant,
  'direct-arriere': directArriere,
  uppercut,
  crochet,
  'enchainement-directs': enchainementDirects,
  'enchainement-direct-direct-uppercut': enchainementTrois,
}

export const CLIP_IDS = Object.keys(BUILDERS)

const cache = new Map<string, Clip>()

/** Clip construit pour une garde donnée (garde par défaut si rien n'est précisé). */
export function getClip(id: string, cfg: GardeConfig = GARDE_DEFAUT, v: Variantes = {}): Clip | undefined {
  const build = BUILDERS[id]
  if (!build) return undefined
  const hauteur = Math.round(Math.min(1, Math.max(0, cfg.hauteur)) * 100) / 100
  const variantes = Object.entries(v)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, x]) => `${k}=${x}`)
    .join('&')
  const key = `${id}|${cfg.depart}|${hauteur}|${variantes}`
  let clip = cache.get(key)
  if (!clip) {
    clip = build(ctx({ depart: cfg.depart, hauteur }, v))
    if (cache.size > 300) cache.clear()
    cache.set(key, clip)
  }
  return clip
}

/** Clips construits avec la garde par défaut. */
export const CLIPS: Record<string, Clip> = Object.fromEntries(CLIP_IDS.map((id) => [id, getClip(id)!]))
