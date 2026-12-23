import type { Grade, Referentiel, UV } from '../types'

/*
 * FFK (FFKDA) — règlement CSDGE Krav Maga 2026/2027 (partie technique) et
 * règlementation générale 2026/2027. Exigences REFORMULÉES.
 * Les ceintures de couleur (kyu) n'ont pas de programme fédéral : contenu fixé par le professeur.
 */

const PDF_KM = 'https://www.ffkarate.fr/wp-content/uploads/2026/12/KRAV-MAGA_26-27_REGLEMENTATION_CSDGE_01.pdf'
const PDF_GENERAL = 'https://www.ffkarate.fr/wp-content/uploads/2026/11/REGLEMENTATION-GENERALE-2026-2027-13-11-26.pdf'

const NOTE_20 = 'Notée sur 20 ; acquise définitivement à partir de 10/20'

const kyu = (ordre: number, id: string, nom: string, couleur: string): Grade => ({
  id,
  ordre,
  nom,
  couleur,
  type: 'kyu',
  resume: 'Délivrée par le professeur du club. La FFK ne publie pas de programme fédéral pour les ceintures de couleur.',
  contenu: 'club',
  examen: { lieu: 'En club, par le professeur' },
  uvs: [],
})

const uv = (gradeId: string, n: number, titre: string, resume: string, exigences: UV['exigences'] = []): UV => ({
  id: `ffk2627-${gradeId}-uv${n}`,
  code: `UV${n}`,
  titre,
  resume,
  notation: NOTE_20,
  exigences,
})

const NOIRE = '#151515'
const LISERE_DAN = '#d4d4d4'

const dan = (n: number, resume: string, age: string, delai: string, uvs: UV[], examen: Grade['examen']): Grade => ({
  id: `dan-${n}`,
  ordre: 6 + n,
  nom: n === 1 ? '1er dan' : `${n}e dan`,
  couleur: NOIRE,
  liseré: LISERE_DAN,
  type: 'dan',
  resume,
  contenu: n === 1 ? 'detaille' : 'structure',
  prerequis: { age, delai },
  examen,
  pdf: PDF_KM,
  uvs,
})

const JURY = '3 juges'
const REUSSITE_6 = 'Moyenne générale : 60/120 ; pas de note éliminatoire'
const REUSSITE_4 = 'Moyenne générale : 40/80'

const dan1 = dan(
  1,
  'Six épreuves : techniques de base face à un partenaire, enchaînement improvisé, travail en garde face à face, saisies et sol, armes (bâton, couteau) et assaut.',
  '14 ans minimum',
  'Ceinture marron et 3 saisons de licence FFK',
  [
    uv('dan-1', 1, 'Techniques de base (avec partenaire)', 'Depuis la posture neutre, enchaînements coup de pied direct + frappe de la main (poing, paume ou doigts), à gauche et à droite, partenaire de face, en diagonale puis de côté ; puis dans l’ordre inverse.', [
      {
        id: 'ffk2627-dan-1-uv1-a',
        texte: 'Dix enchaînements « coup de pied direct puis frappe directe de la main » (poing, paume, doigts tendus), à gauche et à droite',
        type: 'enchainement',
        techniques: ['position-neutre', 'coup-de-pied-direct', 'direct-avant', 'direct-arriere', 'coup-de-paume'],
      },
      {
        id: 'ffk2627-dan-1-uv1-b',
        texte: 'Les mêmes enchaînements dans l’ordre inverse : frappe de la main puis coup de pied direct',
        type: 'enchainement',
        techniques: ['direct-avant', 'direct-arriere', 'coup-de-paume', 'coup-de-pied-direct'],
      },
    ]),
    uv('dan-1', 2, 'Enchaînement improvisé (seul)', 'Jusqu’à 1 min 30 : déplacements, esquives et parades, frappes variées, au moins 8 coups de pied.', [
      { id: 'ffk2627-dan-1-uv2-a', texte: 'Enchaînement libre d’1 min 30 avec au moins 8 coups de pied variés', type: 'exercice', techniques: ['garde'] },
    ]),
    uv('dan-1', 3, 'Travail avec partenaire (face à face)', 'En garde libre, dix attaques dans un ordre fixé (directs, crochets, coups de pied bas et moyens) ; défenses et ripostes libres.', [
      {
        id: 'ffk2627-dan-1-uv3-a',
        texte: 'Attaquer et défendre sur dix techniques imposées : direct avant, direct arrière, crochets avant et arrière, coups de pied de face, circulaires bas et de côté',
        techniques: ['garde', 'direct-avant', 'direct-arriere', 'crochet', 'coup-de-pied-direct', 'low-kick'],
      },
    ]),
    uv('dan-1', 4, 'Programme imposé avec partenaire', 'Huit situations debout (étranglements, saisies, ceinturages) puis quatre au sol (monté, dans la garde, de côté) : dégagement et riposte.', [
      { id: 'ffk2627-dan-1-uv4-a', texte: 'Huit dégagements debout contre étranglements et saisies, avec riposte d’au moins deux frappes' },
      { id: 'ffk2627-dan-1-uv4-b', texte: 'Quatre dégagements au sol, sur le dos (agresseur à cheval, dans la garde ou sur le côté)' },
    ]),
    uv('dan-1', 5, 'Épreuve technique avec arme', 'Défenses de base, des deux côtés : 2 attaques au bâton, 2 attaques au couteau, 2 menaces au couteau.', [
      {
        id: 'ffk2627-dan-1-uv5-a',
        texte: 'Défenses contre bâton (de haut en bas, latéral) et couteau (attaques et menaces), main droite et main gauche',
        techniques: ['defense-baton-haut', 'defense-baton-circulaire'],
      },
    ]),
    uv('dan-1', 6, 'Épreuve de combat sans arme', 'Assaut de 2 minutes, jugé sur l’attitude et non sur le résultat. Protections et protège-dents obligatoires.', [
      { id: 'ffk2627-dan-1-uv6-a', texte: 'Assaut de 2 minutes', type: 'combat' },
    ]),
  ],
  { lieu: 'En club (si le professeur et deux jurés sont au moins 2e dan), en département ou en zone nationale', jury: JURY, reussite: REUSSITE_6 },
)

const dan2 = dan(
  2,
  'Même architecture qu’au 1er dan, avec des attaques sur quatre axes (diagonales avant, côtés), l’amenée au sol et un combat contre deux partenaires.',
  '17 ans minimum',
  '2 ans après le 1er dan',
  [
    uv('dan-2', 1, 'Techniques de base (avec partenaire)', 'Enchaînements imposés plus longs, finalisés par une frappe de coude.'),
    uv('dan-2', 2, 'Enchaînement improvisé (seul)', 'Déplacements, esquives, frappes variées et coups de pied.'),
    uv('dan-2', 3, 'Travail avec partenaire', 'Attaques sur quatre axes : diagonales avant et côtés.'),
    uv('dan-2', 4, 'Programme imposé avec partenaire', 'Dix situations debout (étranglements, saisies) avec riposte et amenée au sol, puis cinq situations au sol.'),
    uv('dan-2', 5, 'Épreuve technique avec arme', 'Bâton et couteau.'),
    uv('dan-2', 6, 'Épreuve de combat sans arme', 'Assaut souple : 1 min 30 contre un partenaire, puis 30 secondes contre deux, sans temps de repos.'),
  ],
  { lieu: 'Département ou zone nationale', jury: JURY, reussite: REUSSITE_6 },
)

const dan3 = dan(
  3,
  'Attaques venant de l’arrière, travail les yeux fermés, six types d’attaques au couteau et contrôles.',
  '21 ans minimum',
  '3 ans après le 2e dan',
  [
    uv('dan-3', 1, 'Techniques de base (avec partenaire)', 'Enchaînements de poings (direct avant, direct arrière, crochet…) finalisés.', [
      {
        id: 'ffk2627-dan-3-uv1-a',
        texte: 'Enchaînements direct avant – direct arrière, prolongés par d’autres frappes',
        type: 'enchainement',
        techniques: ['enchainement-directs', 'crochet'],
      },
    ]),
    uv('dan-3', 2, 'Enchaînement improvisé (seul)', 'Déplacements, esquives, frappes des membres supérieurs et inférieurs.'),
    uv('dan-3', 3, 'Travail avec partenaire', 'Attaques sur trois axes : diagonales arrière et derrière soi.'),
    uv('dan-3', 4, 'Programme imposé avec partenaire', 'Douze situations debout et six au sol (sur le dos, sur le ventre ou assis), yeux fermés au départ de chaque action.'),
    uv('dan-3', 5, 'Épreuve technique avec arme', 'Six types d’attaques au couteau, bâton.'),
    uv('dan-3', 6, 'Épreuve de combat sans et avec arme', 'Assaut à mains nues puis avec arme.'),
  ],
  { lieu: 'Département ou zone nationale', jury: JURY, reussite: REUSSITE_6 },
)

const dan4 = dan(
  4,
  'Quatre UV : techniques imposées, défense avec ou sans arme (dont assis, à genoux ou allongé), défense d’une tierce personne, combat.',
  '25 ans minimum',
  '4 ans après le 3e dan',
  [
    uv('dan-4', 1, 'Techniques imposées et enchaînement improvisé', 'Techniques à mains nues imposées puis enchaînement libre.'),
    uv('dan-4', 2, 'Techniques de défense avec ou sans arme', 'Dont des défenses en position assise, à genoux ou allongée.'),
    uv('dan-4', 3, 'Défense d’une tierce personne', 'Intervenir pour protéger quelqu’un d’autre.'),
    uv('dan-4', 4, 'Épreuve de combat', 'Assaut.'),
  ],
  { lieu: 'Département ou zone nationale', jury: JURY, reussite: REUSSITE_4 },
)

const dan5 = dan(
  5,
  'Quatre UV, dont la défense avec un bâton contre un couteau et la défense d’une tierce personne.',
  '30 ans minimum',
  '5 ans après le 4e dan',
  [
    uv('dan-5', 1, 'Techniques imposées et enchaînement improvisé', 'Techniques imposées puis enchaînement libre.'),
    uv('dan-5', 2, 'Techniques de défense avec arme', 'Défense avec un bâton.'),
    uv('dan-5', 3, 'Défense d’une tierce personne', 'Protéger quelqu’un d’autre.'),
    uv('dan-5', 4, 'Épreuve de combat', 'Assaut.'),
  ],
  { lieu: 'Région ou zone nationale', jury: JURY, reussite: REUSSITE_4 },
)

const dan6 = dan(
  6,
  'Travail avec partenaire, combat avec arme, prestation personnelle et entretien avec le jury.',
  '40 ans minimum',
  '6 ans après le 5e dan',
  [
    uv('dan-6', 1, 'Travail avec partenaire (sans arme)', 'Démonstration avec partenaire.'),
    uv('dan-6', 2, 'Épreuve de combat (avec arme)', 'Assaut avec arme.'),
    uv('dan-6', 3, 'Enchaînement improvisé et application', 'Prestation personnelle.'),
    uv('dan-6', 4, 'Entretien avec un jury', 'Échange sur la pratique et l’enseignement.'),
  ],
  { lieu: 'Commission nationale', jury: JURY },
)

const dan7 = dan(
  7,
  'Même architecture qu’au 6e dan : prestation personnelle et entretien.',
  '50 ans minimum',
  '7 ans après le 6e dan',
  [
    uv('dan-7', 1, 'Travail avec partenaire', 'Démonstration avec partenaire.'),
    uv('dan-7', 2, 'Épreuve de combat', 'Assaut.'),
    uv('dan-7', 3, 'Enchaînement improvisé et application', 'Prestation personnelle.'),
    uv('dan-7', 4, 'Entretien avec un jury', 'Échange sur la pratique et l’enseignement.'),
  ],
  { lieu: 'Commission nationale', jury: JURY },
)

export const FFK_2026_2027: Referentiel = {
  id: 'ffk-2026-2027',
  org: 'ffk',
  titre: 'Grades Krav Maga FFK',
  parcours: 'adulte',
  version: {
    libelle: 'Saison 2026/2027',
    dateMaj: 'Règlement CSDGE Krav Maga 2026/2027 et règlementation générale du 13 novembre 2026',
    sources: [
      { titre: 'Règlement CSDGE Krav Maga 2026/2027 (partie technique)', url: PDF_KM },
      { titre: 'Règlementation générale CSDGE 2026/2027', url: PDF_GENERAL },
    ],
  },
  notes: [
    'Ceintures de couleur : contenu fixé par chaque professeur. Ajoutez le programme de votre club pour le suivre ici (bientôt).',
    'Seule la FFK peut délivrer des dans (article L.212-5 du Code du sport).',
    'Aucune défense contre arme à feu n’est au programme des dans : les armes autorisées sont le bâton et le couteau.',
  ],
  grades: [
    kyu(1, 'blanche', 'Ceinture blanche', '#f4f4f4'),
    kyu(2, 'jaune', 'Ceinture jaune', '#f5cf1d'),
    kyu(3, 'orange', 'Ceinture orange', '#f28c28'),
    kyu(4, 'verte', 'Ceinture verte', '#2f9e55'),
    kyu(5, 'bleue', 'Ceinture bleue', '#2563eb'),
    kyu(6, 'marron', 'Ceinture marron', '#7a4a2a'),
    dan1,
    dan2,
    dan3,
    dan4,
    dan5,
    dan6,
    dan7,
  ],
  jalons: [
    { theme: 'frappes', grade: 'dan-1' },
    { theme: 'sol', grade: 'dan-1', note: '4 situations au sol' },
    { theme: 'couteau', grade: 'dan-1' },
    { theme: 'baton', grade: 'dan-1' },
    { theme: 'combat', grade: 'dan-1', note: 'Assaut de 2 minutes' },
    { theme: 'multiples', grade: 'dan-2', note: 'Combat contre deux' },
    { theme: 'projections', grade: 'dan-2', note: 'Amenée au sol' },
    { theme: 'tierce', grade: 'dan-4' },
  ],
  catalogue: {
    titre: 'Programme technique de référence (annexe I)',
    resume:
      'Catalogue dans lequel sont choisies les démonstrations techniques à tous les dans : positions, déplacements, défenses, percussions, coups de poing et coups de pied. Critères : puissance, vitesse, équilibre, transfert du poids, contrôle de la distance et des coups.',
    exigences: [
      { id: 'ffk2627-annexe-positions', texte: 'Positions : neutre, fentes avant et arrière, position équilibrée de combat', techniques: ['position-neutre', 'garde'] },
      { id: 'ffk2627-annexe-deplacements', texte: 'Déplacements : pas en avant et en arrière, pas glissé, pas chassé, pivots sur le pied avant ou arrière', techniques: ['deplacements', 'garde'] },
      { id: 'ffk2627-annexe-defenses', texte: 'Dix défenses : balayages, défenses hautes, de l’extérieur vers l’intérieur et inversement, tranchant, paume, défense double, défense brossée' },
      { id: 'ffk2627-annexe-percussions', texte: 'Percussions : revers du poing, tranchant de la main, marteau, coudes, paume', techniques: ['coup-de-paume'] },
      {
        id: 'ffk2627-annexe-poings',
        texte: 'Coups de poing : bras avant, bras arrière (inverse à la jambe avancée), en poursuite, en esquivant, crochet, remontant, double…',
        techniques: ['direct-avant', 'direct-arriere', 'crochet', 'uppercut'],
      },
      { id: 'ffk2627-annexe-pieds', texte: 'Coups de pied : de face, circulaire, latéral, croissants, vers l’arrière, écrasant, sauté, balayages, coup de genou…', techniques: ['coup-de-pied-direct', 'low-kick', 'coup-de-genou-direct'] },
    ],
  },
}
