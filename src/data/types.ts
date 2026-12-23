/*
 * Modèle de données (voir reports/, section « Un arbre de programme versionné ») :
 *   Organisation → Référentiel (version datée) → Grade → UV / épreuve → Exigence
 * Chaque exigence pointe vers des techniques d'un catalogue commun, qui porte
 * les démonstrations 3D et les fiches pédagogiques.
 *
 * Règle : les textes officiels ne sont JAMAIS recopiés mot pour mot. Les exigences
 * sont reformulées et renvoient au PDF officiel de la version citée.
 */

export type OrgId = 'fekm' | 'ffk'

export interface Source {
  titre: string
  url: string
}

export interface Organisation {
  id: OrgId
  sigle: string
  nom: string
  statut: string
  description: string
  site: string
  /** Nom des grades après la ceinture noire. */
  gradesNoirs: string
  couleur: string
}

export type Statut = 'non_vu' | 'vu' | 'travaille' | 'maitrise'

export type TypeExigence = 'technique' | 'enchainement' | 'exercice' | 'combat' | 'theorie'

export interface Exigence {
  id: string
  /** Libellé reformulé (jamais le texte officiel mot pour mot). */
  texte: string
  type?: TypeExigence
  techniques?: string[]
  details?: string[]
}

export interface UV {
  id: string
  code: string
  titre: string
  resume?: string
  notation?: string
  exigences: Exigence[]
}

export interface Grade {
  id: string
  ordre: number
  nom: string
  /** Couleur de la ceinture (et couleur secondaire pour les barrettes / dargas). */
  couleur: string
  liseré?: string
  type: 'kyu' | 'ceinture' | 'dan' | 'darga'
  resume: string
  /** Détail du contenu : publié et repris, seulement structuré, ou laissé au club. */
  contenu: 'detaille' | 'structure' | 'club'
  prerequis?: { age?: string; delai?: string; autres?: string[] }
  examen?: { lieu?: string; reussite?: string; jury?: string }
  pdf?: string
  uvs: UV[]
}

export interface Jalon {
  theme: ThemeId
  grade: string
  note?: string
}

export type ThemeId =
  | 'frappes'
  | 'sol'
  | 'couteau'
  | 'baton'
  | 'arme-feu'
  | 'multiples'
  | 'tierce'
  | 'combat'
  | 'projections'

export interface Referentiel {
  id: string
  org: OrgId
  titre: string
  parcours: 'adulte' | 'enfants'
  version: { libelle: string; dateMaj: string; sources: Source[] }
  /** Messages importants affichés en tête de la frise. */
  notes: string[]
  /** Durée minimale de pratique publiée, affichée sur la frise. */
  reperesTemps?: { avant: string; texte: string }[]
  grades: Grade[]
  jalons: Jalon[]
  /** Catalogue « au choix » commun à tous les grades (ex. annexe I FFK). */
  catalogue?: { titre: string; resume: string; exigences: Exigence[] }
}

export type CategorieId =
  | 'fondamentaux'
  | 'frappes'
  | 'defenses-frappes'
  | 'degagements'
  | 'sol'
  | 'projections'
  | 'armes'
  | 'situations'
  | 'combat'

export interface Alias {
  org: OrgId | 'en'
  nom: string
}

export interface Technique {
  id: string
  nom: string
  categorie: CategorieId
  sousCategorie?: string
  alias: Alias[]
  resume: string
  /** Identifiant du clip 3D, si la démo existe. */
  clip?: string
  execution?: string[]
  pointsCles?: string[]
  erreurs?: string[]
  entrainement?: string[]
  securite?: string[]
  /** Techniques à connaître avant (parcours « partir de la base »). */
  prerequis?: string[]
  /** Descriptions publiques sur lesquelles s'appuie la fiche. */
  sources?: Source[]
  /** Contenu pédagogique validé par un instructeur diplômé. */
  valide: boolean
}

export interface Terme {
  id: string
  terme: string
  langue: 'fr' | 'he' | 'en'
  hebreu?: string
  translit?: string
  definition: string
  statut: 'verifie' | 'usage' | 'a-ecarter'
  source?: Source
  techniques?: string[]
}
