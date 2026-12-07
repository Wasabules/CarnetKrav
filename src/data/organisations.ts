import type { CategorieId, Organisation, OrgId, ThemeId } from './types'

export const ORGANISATIONS: Record<OrgId, Organisation> = {
  fekm: {
    id: 'fekm',
    sigle: 'FEKM-RD',
    nom: 'Fédération Européenne de Krav Maga – Richard Douieb',
    statut: 'Association loi 1901, sans agrément ni délégation ministérielle',
    description:
      'Premier réseau historique en France (fondé en 1997 par Richard Douieb). Publie un programme détaillé pour chaque ceinture, réédité chaque fin août. Au-delà de la ceinture noire, ses grades s’appellent « darga ».',
    site: 'https://www.krav-maga.net/le-krav-maga/programmes-techniques/',
    gradesNoirs: 'darga',
    couleur: '#e4572e',
  },
  ffk: {
    id: 'ffk',
    sigle: 'FFK (FFKDA)',
    nom: 'Fédération Française de Karaté et Disciplines Associées',
    statut: 'Fédération agréée, seule délégataire du Krav Maga (arrêté du 22 décembre 2025)',
    description:
      'Seule fédération reconnue par l’État pour le Krav Maga, et seule habilitée à délivrer des « dans ». Les ceintures de couleur sont délivrées par le professeur ; le programme fédéral ne commence qu’au 1er dan.',
    site: 'https://www.ffkarate.fr/krav-maga/',
    gradesNoirs: 'dan',
    couleur: '#2e86de',
  },
}

export const THEMES: Record<ThemeId, { nom: string; couleur: string }> = {
  frappes: { nom: 'Frappes de base', couleur: '#94a3b8' },
  sol: { nom: 'Sol', couleur: '#a3e635' },
  couteau: { nom: 'Couteau', couleur: '#f87171' },
  baton: { nom: 'Bâton', couleur: '#fbbf24' },
  'arme-feu': { nom: 'Arme à feu', couleur: '#c084fc' },
  multiples: { nom: 'Plusieurs agresseurs', couleur: '#38bdf8' },
  tierce: { nom: 'Défense d’un tiers', couleur: '#2dd4bf' },
  combat: { nom: 'Combat', couleur: '#fb923c' },
  projections: { nom: 'Projections', couleur: '#f472b6' },
}

export const CATEGORIES: Record<CategorieId, { nom: string; description: string }> = {
  fondamentaux: { nom: 'Fondamentaux', description: 'Positions, gardes, déplacements, chutes.' },
  frappes: { nom: 'Frappes', description: 'Coups de poing, de paume, de coude, de pied, de genou.' },
  'defenses-frappes': { nom: 'Défenses contre frappes', description: 'Parades, défenses intérieures et extérieures, 360°.' },
  degagements: { nom: 'Dégagements', description: 'Saisies, étranglements, étreintes.' },
  sol: { nom: 'Sol', description: 'Mouvements de base au sol, défenses, se relever.' },
  projections: { nom: 'Projections', description: 'Fauchages, projections de hanche et d’épaule.' },
  armes: { nom: 'Armes', description: 'Couteau, bâton, arme à feu, objets usuels.' },
  situations: { nom: 'Situations', description: 'Plusieurs agresseurs, défense d’un tiers, espaces réduits.' },
  combat: { nom: 'Combat', description: 'Shadow, enchaînements, assauts.' },
}
