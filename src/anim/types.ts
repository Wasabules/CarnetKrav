/**
 * Format des animations : des poses clés interpolées (approche « GrappleMap »).
 *
 * Toutes les positions sont en mètres, dans le repère de l'acteur :
 *   +Y vers le haut, +Z vers l'avant (là où regarde l'acteur), +X vers SA GAUCHE.
 * Les angles sont en degrés.
 *   - yaw   : rotation autour de Y (positif = tourne vers sa gauche)
 *   - pitch : rotation autour de X (positif = penche vers l'avant / pointe vers le bas)
 *   - roll  : rotation autour de Z (positif = s'incline vers sa droite)
 *
 * Les mains et les pieds sont des cibles : bras et jambes sont résolus par
 * cinématique inverse à deux segments (épaule-coude-poignet, hanche-genou-cheville).
 * Une cible peut être accrochée à un repère d'un autre acteur (`sur`) : elle suit alors
 * ce repère quand l'autre bouge (saisie, blocage, frappe sur une cible précise).
 */
export type Vec3 = [number, number, number]

/**
 * Courbe d'avancement entre deux clés. `inOut` (cubique) part et arrive lentement mais triple la
 * vitesse moyenne au milieu : bon pour un coup sec. `doux` (sinusoïde, ×1,6 au milieu) convient
 * aux déplacements du corps entier (bond, pas).
 */
export type Ease = 'linear' | 'inOut' | 'out' | 'in' | 'doux'

/** Forme de la main. */
export type FormeMain = 'poing' | 'ouverte' | 'saisie'

/** Cible exprimée par rapport à un repère du corps d'un autre acteur (voir corps.ts). */
export interface Attache {
  acteur: string
  /** Nom du repère, par ex. « poignetR », « machoireL », « avantBrasR ». */
  repere: string
}

export interface HandPose {
  /**
   * Position du poignet (repère acteur). Avec `sur`, c'est un décalage (repère acteur)
   * par rapport au repère visé.
   */
  pos: Vec3
  sur?: Attache
  /**
   * Rotation de l'avant-bras, mesurée comme en anatomie (par rapport au bras, pas au buste) :
   * 0 = position neutre, pouce du côté opposé au coude (« tenir une pinte » quand le coude est plié),
   * + = pronation (paume vers le sol, jusqu'à ~90°), − = supination (paume vers le haut).
   */
  roll?: number
  /**
   * Direction indicative du coude dans le repère du buste : [extérieur, haut, avant]. Si l'épaule
   * ne permet pas cette place, le coude prend la place permise la plus proche (jamais à l'envers).
   */
  elbow?: Vec3
  /**
   * Rotation du bras dans l'épaule, en degrés (+ = externe : avant-bras qui s'ouvre vers
   * l'extérieur ; − = interne). Prioritaire sur `elbow`. La scène la calcule à chaque clé et
   * l'interpole entre les clés : le coude ne bascule jamais d'un coup.
   */
  rotation?: number
  /** Normale d'une patte d'ours tenue par cette main (repère acteur). */
  pad?: Vec3
  /** Forme de la main (poing fermé par défaut). */
  main?: FormeMain
  /** Extension du poignet en degrés : positif = doigts vers le dos de la main (paume qui se présente). */
  poignet?: number
  /** Inclinaison du poignet : positif = côté pouce (radiale), négatif = côté auriculaire (cubitale). */
  inclinaison?: number
  /** Clavicule : épaule montée (`hausse`, m) et avancée (`avance`, m), par ex. pour protéger le cou. */
  epaule?: { hausse?: number; avance?: number }
}

export interface FootPose {
  /** Position de la cheville (repère acteur). */
  pos: Vec3
  /** Orientation de la pointe du pied (0 = vers l'avant). */
  yaw?: number
  /** Talon levé : positif = pointe vers le bas. */
  pitch?: number
}

export interface Pose {
  hips: { pos: Vec3; yaw?: number; pitch?: number; roll?: number }
  /** Orientation du buste, exprimée dans le repère de l'acteur (pas relative au bassin). */
  chest: { yaw?: number; pitch?: number; roll?: number }
  /** Orientation de la tête, relative au buste. */
  head?: { yaw?: number; pitch?: number; roll?: number }
  handL: HandPose
  handR: HandPose
  footL: FootPose
  footR: FootPose
}

export interface Key {
  t: number
  pose: Pose
  /** Courbe d'accélération du segment qui ARRIVE sur cette clé. */
  ease?: Ease
}

export type Role = 'pratiquant' | 'partenaire'

export interface ActorTrack {
  id: string
  label: string
  role: Role
  /** Placement de l'acteur dans la scène : position au sol et orientation. */
  placement: { pos: Vec3; yaw: number }
  keys: Key[]
}

export interface Step {
  t: number
  titre: string
  texte: string
}

export type Membre = 'handL' | 'handR' | 'footL' | 'footR'

export interface Trace {
  acteur: string
  membre: Membre | 'objet'
  /** Pour `membre: 'objet'` : l'objet dont on suit l'extrémité. */
  objet?: string
  /** Couleur de la trajectoire (par défaut : celle des poings). */
  couleur?: string
}

/** Objet tenu (arme, patte…). Il suit la main de son porteur, qui peut changer (désarmement). */
export interface Objet {
  id: string
  type: 'baton' | 'couteau' | 'pistolet'
  /** Porteurs successifs : à partir de `t`, l'objet est dans telle main de tel acteur. */
  porteurs: { t: number; acteur: string; main: 'L' | 'R' }[]
}

/**
 * Contact prévu par la technique : frappe, blocage ou saisie. Le moteur vérifie qu'il a
 * bien lieu (bonne surface, bon endroit), l'affiche et peut faire réagir la cible.
 */
export interface Contact {
  id: string
  t: number
  type: 'frappe' | 'blocage' | 'saisie'
  /** Ce qui touche : surface nommée du corps (voir corps.ts), par ex. « phalangesL ». */
  de: { acteur: string; surface: string }
  /** Ce qui est touché : repère du corps (« machoireR ») ou patte d'ours (« patteR »). */
  sur: { acteur: string; repere: string }
  /** Fin du contact (saisie, blocage maintenu) ; par défaut, contact bref à l'instant `t`. */
  jusqua?: number
  /** Distance maximale tolérée entre les deux (m). */
  tolerance?: number
  /** Recul de la cible (patte, tête) après l'impact, en mètres. */
  recul?: { acteur: string; membre: 'handL' | 'handR'; amplitude: number }
}

export interface Clip {
  id: string
  titre: string
  duree: number
  acteurs: ActorTrack[]
  /** Étapes commentées pour le mode pas à pas. */
  etapes: Step[]
  /** Trajectoires à dessiner (ex. poing qui frappe). */
  traces?: Trace[]
  /** Réglages de garde qui changent ce clip (affichés dans le lecteur). */
  reglages?: ('depart' | 'hauteur')[]
  /**
   * Cadrage des caméras pour ce clip : `hauteur` monte la visée (en mètres), `recul` éloigne la
   * caméra (facteur). Pour les techniques qui se passent haut (bâton levé au-dessus de la tête).
   */
  cadrage?: { hauteur?: number; recul?: number }
  /** Façons de faire qui varient selon les écoles (ex. orientation du poing au crochet). */
  variantes?: Variante[]
  objets?: Objet[]
  contacts?: Contact[]
  /** Points clés vérifiés par le moteur et affichés pendant la lecture (voir regles.ts). */
  regles?: import('./regles').Regle[]
}

/** Choix d'exécution proposé dans le lecteur ; la première option est celle par défaut. */
export interface Variante {
  id: string
  label: string
  options: { id: string; label: string; titre: string }[]
}

/** Variantes choisies, par identifiant de variante. */
export type Variantes = Record<string, string>
