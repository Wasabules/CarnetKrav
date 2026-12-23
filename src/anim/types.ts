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
 *
 * Les poses clés disent l'intention. Le mouvement réellement joué est calculé à partir d'elles
 * (mouvement.ts) : pieds plantés et vrais pas, bassin porté par les appuis, contacts déclarés
 * (`Clip.contacts`) atteints et tenus, membres qui se repoussent au lieu de se traverser.
 */
export type Vec3 = [number, number, number]

/** Forme de la main. */
export type FormeMain = 'poing' | 'ouverte' | 'saisie'

export interface HandPose {
  /** Position du poignet (repère acteur). Un contact déclaré dans le clip l'ajuste pour toucher juste. */
  pos: Vec3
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
  /** Normale d'une patte d'ours tenue par cette main (repère acteur). */
  pad?: Vec3
  /** Forme de la main (poing fermé par défaut). */
  main?: FormeMain
  /** Extension du poignet en degrés : positif = doigts vers le dos de la main (paume qui se présente). */
  poignet?: number
  /** Inclinaison du poignet : positif = côté pouce (radiale), négatif = côté auriculaire (cubitale). */
  inclinaison?: number
  /** Fermeture de la main (0 = doigts tendus, 1 = poing), calculée entre deux formes ; sinon déduite de `main`. */
  fermeture?: number
  /**
   * Clavicule : épaule montée (`hausse`, m) et avancée (`avance`, m) en plus de ce que le bras
   * entraîne déjà (l'épaule monte avec le bras, avance avec un bras qui se tend devant).
   */
  epaule?: { hausse?: number; avance?: number }
}

export interface FootPose {
  /** Position de la cheville (repère acteur). */
  pos: Vec3
  /** Orientation de la pointe du pied (0 = vers l'avant). */
  yaw?: number
  /** Talon levé : positif = pointe vers le bas. */
  pitch?: number
  /** Direction dans laquelle plie le genou (repère de l'acteur) ; par défaut, au-dessus des orteils. */
  genou?: Vec3
  /**
   * Coup de pied : en l'air, le pied prolonge la jambe, pointe tendue de cet angle (degrés ; 0 = pied à
   * angle droit du tibia). `yaw` dit alors vers où regarde le genou.
   */
  pointe?: number
  /** Part (0 à 1) de l'orientation du pied donnée par la jambe : calculée, progressive au décollage et à la pose. */
  suit?: number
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

/**
 * Pose clé. Le mouvement passe par les clés sans s'y arrêter ; il s'arrête quand deux clés de
 * suite sont identiques, ou quand il change de sens. Une main qui frappe (contact `frappe` à
 * l'instant de la clé) arrive à pleine vitesse.
 */
export interface Key {
  t: number
  pose: Pose
}

/**
 * Appui d'un pied à l'instant `t`. Entre deux appuis au même endroit, le pied reste planté (il peut
 * pivoter ou lever le talon) ; entre deux endroits différents, il fait un pas : il quitte le sol.
 */
export interface Appui {
  t: number
  pied: FootPose
  /** Pied en l'air à cet instant (coup de genou, coup de pied) : `pied.pos` est alors une cible libre. */
  enLair?: boolean
}

export type Role = 'pratiquant' | 'partenaire'

export interface ActorTrack {
  id: string
  label: string
  role: Role
  /** Placement de l'acteur dans la scène : position au sol et orientation. */
  placement: { pos: Vec3; yaw: number }
  keys: Key[]
  /**
   * Appuis des pieds, avec leur propre rythme (un pas ne tombe pas toujours sur une pose clé).
   * Un pied absent d'ici suit les poses clés.
   */
  appuis?: { footL?: Appui[]; footR?: Appui[] }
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
  porteurs: {
    t: number
    acteur: string
    main: 'L' | 'R'
    /** Bâton : distance entre son bout arrière et le poing qui le tient (m) ; par défaut, près du bout. */
    prise?: number
  }[]
}

/**
 * Contact prévu par la technique : frappe, blocage ou saisie. Le moteur le fait porter (la surface
 * vient sur la cible, peau contre peau, et y reste jusqu'à `jusqua`), puis vérifie et l'affiche.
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
  /** Le membre que le moteur ajuste : celui qui touche (`de`, par défaut) ou celui qui est touché. */
  bouge?: 'de' | 'sur'
  /** Durée (s) pendant laquelle le membre converge vers la cible avant le contact, puis s'en écarte après. */
  approche?: number
  retrait?: number
  /**
   * Saisie : côté du pouce (1 = vers la main de l'autre, -1 = vers son coude) et place de la paume
   * autour du membre tenu (degrés). Sans précision, le moteur choisit la prise la plus naturelle.
   */
  prise?: { sens?: 1 | -1; angle?: number }
  /**
   * Réaction de la cible après l'impact, dans le sens du coup : recul de la main qui tient la patte
   * (en mètres), ou de la tête / du buste touchés (en degrés).
   */
  recul?: { acteur: string; membre: 'handL' | 'handR' | 'tete' | 'buste'; amplitude: number }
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
