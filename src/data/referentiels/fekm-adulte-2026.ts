import type { Grade, Referentiel, UV } from '../types'

/*
 * Programme adulte FEKM-RD, version des 22-25 août 2026.
 * Exigences REFORMULÉES (jamais recopiées) : se reporter aux PDF officiels.
 * Phase 0 : ceinture jaune détaillée ; les autres grades sont décrits UV par UV.
 */

const PDF = (nom: string) => `https://www.krav-maga.net/wp-content/uploads/sites/2/2026/09/PASSAGE-DE-GRADE-CEINTURE-${nom}.pdf`

const COMBAT_COULEUR = 'Combat 2 × 2 minutes avec 30 secondes de repos, jugé sur l’attitude (pas sur le vainqueur). Coups portés entre 18 et 40 ans, combat souple au-delà. Protections obligatoires.'

/** UV décrite seulement par son titre et un résumé (contenu détaillé à venir). */
const uv = (gradeId: string, n: number, titre: string, resume: string): UV => ({
  id: `fekm26-${gradeId}-uv${n}`,
  code: `UV${n}`,
  titre,
  resume,
  exigences: [],
})

const jaune: Grade = {
  id: 'jaune',
  ordre: 1,
  nom: 'Ceinture jaune',
  couleur: '#f5cf1d',
  type: 'ceinture',
  resume:
    'Les bases : coups donnés sans appel depuis la position neutre, garde et déplacements, premières défenses contre coups de poing et de pied, dégagements d’étranglements, chutes, sol et premières défenses contre le couteau.',
  contenu: 'detaille',
  examen: { lieu: 'En club' },
  pdf: PDF('JAUNE'),
  uvs: [
    {
      id: 'fekm26-jaune-uv1',
      code: 'UV1',
      titre: 'Techniques en position neutre',
      resume: 'Frapper sans geste préparatoire depuis une position naturelle, et premières défenses.',
      exigences: [
        { id: 'fekm26-jaune-uv1-a', texte: 'Coup de tête', techniques: ['position-neutre'] },
        { id: 'fekm26-jaune-uv1-b', texte: 'Coups de coude : neuf variantes, de face, sur le côté et vers l’arrière' },
        {
          id: 'fekm26-jaune-uv1-c',
          texte: 'Directs du poing, de la paume et des doigts en pique, sur place, en avançant et en reculant',
          techniques: ['position-neutre', 'direct-avant', 'direct-arriere', 'coup-de-paume'],
        },
        { id: 'fekm26-jaune-uv1-d', texte: 'Crochet', techniques: ['crochet'] },
        { id: 'fekm26-jaune-uv1-e', texte: 'Coups de marteau sur le côté ou vers l’arrière' },
        {
          id: 'fekm26-jaune-uv1-f',
          texte: 'Coups de genou (direct, circulaire) et coups de pied (direct, circulaire, de côté, direct vers l’arrière), sur place ou en avançant vers la cible',
          techniques: ['coup-de-genou-direct', 'coup-de-pied-direct', 'low-kick'],
        },
        {
          id: 'fekm26-jaune-uv1-g',
          texte: 'Stopper un agresseur qui avance par une poussée légère de la paume, sans le blesser',
          techniques: ['coup-de-paume'],
        },
        { id: 'fekm26-jaune-uv1-h', texte: 'Défense 360°, puis avec riposte simultanée', techniques: ['defense-360'] },
        { id: 'fekm26-jaune-uv1-i', texte: 'Contre un direct du poing : défense intérieure de la paume, puis parade avec riposte simultanée de l’autre main' },
        { id: 'fekm26-jaune-uv1-j', texte: 'Contre un coup de pied direct bas : blocage avec le pied puis riposte (agresseur de face ou de côté)' },
        { id: 'fekm26-jaune-uv1-k', texte: 'Contre un low-kick : blocage avec le tibia puis riposte, ou coup de pied direct aux parties' },
        {
          id: 'fekm26-jaune-uv1-l',
          texte: 'Contre un coup de pied circulaire au-dessus de la ceinture : défense de l’avant-bras et coup de pied direct',
          techniques: ['coup-de-pied-direct'],
        },
      ],
    },
    {
      id: 'fekm26-jaune-uv2',
      code: 'UV2',
      titre: 'Défenses contre saisies',
      resume: 'Se dégager des étranglements et prises de cou, puis riposter.',
      exigences: [
        {
          id: 'fekm26-jaune-uv2-a',
          texte: 'Étranglement de face : stopper l’agresseur avant la saisie, ôter une main en frappant de l’autre, ou crocheter les mains et frapper du genou',
          techniques: ['coup-de-genou-direct'],
        },
        { id: 'fekm26-jaune-uv2-b', texte: 'Prise de cou de côté avec l’avant-bras : frappe basse, contrôle d’un point sensible et bascule de l’agresseur vers l’arrière' },
        { id: 'fekm26-jaune-uv2-c', texte: 'Étranglement de côté' },
        { id: 'fekm26-jaune-uv2-d', texte: 'Étranglement par l’arrière, sur place ou en étant tiré : dégagement des mains en reculant en diagonale, frappes, demi-tour' },
      ],
    },
    {
      id: 'fekm26-jaune-uv3',
      code: 'UV3',
      titre: 'Chutes et roulades',
      exigences: [
        { id: 'fekm26-jaune-uv3-a', texte: 'Roulades avant et arrière, sur l’épaule droite et sur l’épaule gauche' },
        { id: 'fekm26-jaune-uv3-b', texte: 'Chutes amorties : avant, sur le côté et arrière' },
      ],
    },
    {
      id: 'fekm26-jaune-uv4',
      code: 'UV4',
      titre: 'Techniques en garde et de combat',
      resume: 'La garde, les déplacements et toutes les frappes de base, puis les premières défenses en garde.',
      exigences: [
        { id: 'fekm26-jaune-uv4-a', texte: 'Position de garde générale', techniques: ['garde'] },
        { id: 'fekm26-jaune-uv4-b', texte: 'Déplacements dans toutes les directions, et déplacements d’esquive qui cassent la distance', techniques: ['deplacements', 'garde'] },
        { id: 'fekm26-jaune-uv4-c', texte: 'Coups de tête et coups de coude en garde (circulaire, retombant, remontant, direct, descendant)' },
        {
          id: 'fekm26-jaune-uv4-d',
          texte: 'Directs du poing, de la paume et en pique au visage et à la gorge, sur place et en se déplaçant',
          techniques: ['direct-avant', 'direct-arriere', 'coup-de-paume'],
        },
        { id: 'fekm26-jaune-uv4-e', texte: 'Directs au corps, en attaque et en défense', techniques: ['direct-avant', 'direct-arriere'] },
        { id: 'fekm26-jaune-uv4-f', texte: 'Enchaîner tous les directs', type: 'enchainement', techniques: ['enchainement-directs'] },
        { id: 'fekm26-jaune-uv4-g', texte: 'Crochets à différentes hauteurs et distances', techniques: ['crochet'] },
        { id: 'fekm26-jaune-uv4-h', texte: 'Coups de marteau' },
        {
          id: 'fekm26-jaune-uv4-i',
          texte: 'Coups de genou et de pied en garde, puis tous les coups de pied en avançant en pas chassé',
          techniques: ['coup-de-genou-direct', 'coup-de-pied-direct', 'low-kick'],
        },
        {
          id: 'fekm26-jaune-uv4-j',
          texte: 'Enchaînements poing puis pied, et pied puis poing',
          type: 'enchainement',
          techniques: ['direct-avant', 'coup-de-pied-direct'],
        },
        { id: 'fekm26-jaune-uv4-k', texte: 'Shadow', type: 'exercice' },
        { id: 'fekm26-jaune-uv4-l', texte: 'Défenses contre coups de poing : parades intérieures avec riposte contre un direct (visage, corps), défense de l’avant-bras contre un crochet' },
        { id: 'fekm26-jaune-uv4-m', texte: 'Défenses contre coups de pied : direct aux parties ou au corps, low-kick, circulaire au-dessus de la ceinture' },
      ],
    },
    {
      id: 'fekm26-jaune-uv5',
      code: 'UV5',
      titre: 'Sol',
      resume: 'Objectif : ne jamais rester au sol.',
      exigences: [
        { id: 'fekm26-jaune-uv5-a', texte: 'Mouvements de base au sol : pontage et langouste' },
        { id: 'fekm26-jaune-uv5-b', texte: 'Face à un agresseur debout : position de défense sur le dos, déplacements au sol, se relever en passant par la position assise' },
        { id: 'fekm26-jaune-uv5-c', texte: 'Dans la garde : stabiliser, frapper et se relever (au-dessus) ; se protéger et se dégager (en dessous)' },
        { id: 'fekm26-jaune-uv5-d', texte: 'Position montée : stabiliser, frapper et se relever (au-dessus) ; renverser l’agresseur par pontage (en dessous)' },
      ],
    },
    {
      id: 'fekm26-jaune-uv6',
      code: 'UV6',
      titre: 'Armes blanches',
      resume: 'Premières réponses face à un couteau.',
      exigences: [
        { id: 'fekm26-jaune-uv6-a', texte: 'Utiliser des objets du quotidien comme armes ou boucliers ; règles de sécurité de base', type: 'theorie' },
        { id: 'fekm26-jaune-uv6-b', texte: 'Agresseur armé à portée : agir avant le départ de son attaque' },
        {
          id: 'fekm26-jaune-uv6-c',
          texte: 'Couteau de haut en bas : parade de l’avant-bras en 360° (avec ou sans riposte simultanée) ou coup de pied direct au buste',
          techniques: ['defense-360', 'coup-de-pied-direct'],
        },
        {
          id: 'fekm26-jaune-uv6-d',
          texte: 'Couteau de bas en haut : parade en 360° ou coup de pied direct au menton ou au buste',
          techniques: ['defense-360', 'coup-de-pied-direct'],
        },
      ],
    },
  ],
}

const orange: Grade = {
  id: 'orange',
  ordre: 2,
  nom: 'Ceinture orange',
  couleur: '#f28c28',
  type: 'ceinture',
  resume: 'Arrivée de l’uppercut, des esquives du buste, du sprawl et de l’amenée au sol à deux jambes. Première épreuve de combat.',
  contenu: 'structure',
  examen: { lieu: 'En club' },
  pdf: PDF('ORANGE'),
  uvs: [
    {
      ...uv('orange', 1, 'Techniques en position neutre', 'Uppercut, coups de pied de défense vers l’avant et arrière en uppercut, coups de pied en pas glissés ; défenses contre coups de pied (direct, low-kick, circulaire).'),
      exigences: [
        { id: 'fekm26-orange-uv1-a', texte: 'Coup de poing en uppercut depuis la position neutre', techniques: ['uppercut', 'position-neutre'] },
      ],
    },
    uv('orange', 2, 'Défenses contre saisies', 'Dégagements d’étranglements et de saisies de poignets ; sprawl contre une tentative d’amenée au sol.'),
    uv('orange', 3, 'Chutes et roulades', 'Chutes arrière (volte-face, en hauteur), chute sur le côté en hauteur, roulade sans se relever.'),
    {
      ...uv('orange', 4, 'Techniques en garde et de combat', 'Coups de poing et de pied, défenses contre directs et coups de pied, esquives du buste avec riposte, amenée au sol à deux jambes.'),
      exigences: [{ id: 'fekm26-orange-uv4-a', texte: 'Uppercut en garde, intégré aux coups de poing de base', techniques: ['uppercut', 'enchainement-direct-direct-uppercut'] }],
    },
    uv('orange', 5, 'Sol', 'Défenses sur le dos quand l’agresseur tente de passer sur le côté ou se met à cheval.'),
    uv('orange', 6, 'Armes blanches', 'Défenses contre des attaques au couteau de haut en bas et de bas en haut.'),
    uv('orange', 7, 'Combat', COMBAT_COULEUR),
  ],
}

const verte: Grade = {
  id: 'verte',
  ordre: 3,
  nom: 'Ceinture verte',
  couleur: '#2f9e55',
  type: 'ceinture',
  resume: 'Tranchants, swing, coups de pied sautés ; dégagements d’étreintes et de prises de cheveux ; contrôles du bras ; couteau en piqué.',
  contenu: 'structure',
  examen: { lieu: 'En club' },
  pdf: PDF('VERTE'),
  uvs: [
    uv('verte', 1, 'Techniques en position neutre', 'Tranchant de la main ou de l’avant-bras, coup de pied en gifle, coup de pied sauté en ciseau ; défenses contre coups de pied directs.'),
    uv('verte', 2, 'Défenses contre saisies', 'Dégagements de prises de cheveux et d’étreintes de face, de côté et par l’arrière.'),
    uv('verte', 3, 'Chutes et roulades', 'Roulade avant plombée (en distance et en hauteur), roulade sur le côté.'),
    uv('verte', 4, 'Techniques en garde et de combat', 'Swing, tranchants ; défenses contre le direct arrière, les enchaînements de directs, les coups bas et les coups de pied ; saisies et contrôles du bras.'),
    uv('verte', 5, 'Sol', 'Agresseur dans la garde qui plaque, position montée, position en croix.'),
    uv('verte', 6, 'Armes blanches', 'Maniement du couteau ; défenses contre attaques de haut en bas, de bas en haut et en piqué.'),
    uv('verte', 7, 'Combat', COMBAT_COULEUR),
  ],
}

const bleue: Grade = {
  id: 'bleue',
  ordre: 4,
  nom: 'Ceinture bleue',
  couleur: '#2563eb',
  type: 'ceinture',
  resume: 'Projections et fauchages, défenses contre coups de pied avancés, saisies de vêtements, défenses contre le bâton.',
  contenu: 'structure',
  examen: { lieu: 'En club' },
  pdf: PDF('BLEUE'),
  uvs: [
    uv('bleue', 1, 'Techniques en position neutre', 'Tranchant intérieur de l’avant-bras ; défense contre un direct venant du côté et contre un coup de pied circulaire.'),
    uv('bleue', 2, 'Défenses contre saisies', 'Dégagements de saisies de vêtements : de face à une ou deux mains, et de dos.'),
    uv('bleue', 3, 'Chutes et roulades', 'Chute amortie sur les avant-bras.'),
    uv('bleue', 4, 'Techniques en garde et de combat', 'Coup de talon de haut en bas ; défenses contre coups de pied de côté, circulaire et retourné ; fauchages, projections de hanche et d’épaule, crochetages.'),
    uv('bleue', 5, 'Sol', 'Dégagements au sol : agresseur dans la garde, étranglements en position montée ou de côté, guillotine.'),
    {
      ...uv('bleue', 6, 'Armes blanches', 'Couteau : esquives, parades et contrôle du bras armé. Bâton : défenses contre coups de haut en bas, circulaires, en revers et bas.'),
      exigences: [
        { id: 'fekm26-bleue-uv6-a', texte: 'Bâton : défenses contre coups de haut en bas et circulaires', techniques: ['defense-baton-haut', 'defense-baton-circulaire'] },
      ],
    },
    uv('bleue', 7, 'Combat', 'Combat au corps à corps (tête, coudes, genoux), puis combat 2 × 2 minutes.'),
  ],
}

const marron: Grade = {
  id: 'marron',
  ordre: 5,
  nom: 'Ceinture marron',
  couleur: '#7a4a2a',
  type: 'ceinture',
  resume: 'Plusieurs agresseurs, attaques inconnues à l’avance, travail au sol avancé, et première UV consacrée aux armes à feu.',
  contenu: 'structure',
  examen: { lieu: 'En club' },
  pdf: PDF('MARRON'),
  uvs: [
    uv('marron', 1, 'Techniques en position neutre', 'Enchaînements de coups de pied, coups de pied sautés avec élan ; plusieurs agresseurs qui encerclent le défenseur.'),
    uv('marron', 2, 'Défenses contre saisies', 'Prise de cou de côté, double Nelson, étreintes.'),
    uv('marron', 3, 'Chutes et roulades', 'Révision de toutes les chutes et roulades depuis la ceinture jaune.'),
    uv('marron', 4, 'Techniques en garde et de combat', 'Coups de pied sautés ; défenses et ripostes contre des attaques inconnues à l’avance.'),
    uv('marron', 5, 'Sol', 'Défenseur au sol face à un agresseur debout, prise de cou, clé de bras, contrôle sur le côté.'),
    uv('marron', 6, 'Armes blanches', 'Couteau venant d’angles différents, défenseur assis ou allongé ; défenses contre le bâton ; contrôles.'),
    uv('marron', 7, 'Armes à feu', 'Menaces d’arme de poing : de face, sur le côté, à l’arrière de la tête, dans le dos.'),
    uv('marron', 8, 'Combat', COMBAT_COULEUR),
  ],
}

const NOIRE = '#151515'
const LISERE_DARGA = '#c9a227'
const EXAMEN_NOIRE = {
  lieu: 'Examens nationaux par zone (Nord / Sud), rattrapages régionaux',
  reussite: 'Rattrapage possible s’il reste au plus 1 UV ou 3 sous-UV à valider',
}

const darga = (n: number, id: string, resume: string, uvs: UV[], pdf: string, extra?: Partial<Grade>): Grade => ({
  id,
  ordre: 5 + n,
  nom: n === 1 ? 'Ceinture noire 1re darga' : `Ceinture noire ${n}e darga`,
  couleur: NOIRE,
  liseré: LISERE_DARGA,
  type: 'darga',
  resume,
  contenu: 'structure',
  examen: EXAMEN_NOIRE,
  pdf,
  uvs,
  ...extra,
})

const noire1 = darga(
  1,
  'noire-1',
  'Changement de logique : frappes sans appel, shadow codifié, défenses contre attaques inconnues, armes blanches à deux contre un, armes à feu et combat.',
  [
    uv('noire-1', 1, 'Frappes sans appel', 'Frappes depuis la position neutre sur un partenaire.'),
    uv('noire-1', 2, 'Shadow codifié (3 minutes)', '13 techniques imposées dans l’ordre, puis shadow improvisé ; au moins 20 coups de pied variés.'),
    uv('noire-1', 3, 'Défenses contre attaques pieds-poings depuis la garde', 'Défenses et ripostes contre des attaques non annoncées.'),
    uv('noire-1', 4, 'Défenses contre saisies / sol', 'Dégagements debout et au sol ; interrogation sur le programme sol des ceintures précédentes.'),
    uv('noire-1', 5, 'Armes blanches', 'Dont deux partenaires qui attaquent en même temps, l’un au bâton, l’autre au couteau.'),
    uv('noire-1', 6, 'Armes à feu', 'Menaces d’arme de poing sous différents angles.'),
    uv('noire-1', 7, 'Combat', 'Combat 2 × 2 minutes.'),
  ],
  PDF('NOIRE-1ERE-DARGA'),
  { prerequis: { delai: '6 années de pratique minimum' } },
)

const noire2 = darga(
  2,
  'noire-2',
  'Défense contre deux agresseurs armés, protection d’un groupe menacé, combat souple contre deux partenaires.',
  [
    uv('noire-2', 1, 'Frappes sans appel', 'Frappes depuis la position neutre.'),
    uv('noire-2', 2, 'Shadow codifié (3 minutes)', 'Techniques imposées puis shadow improvisé ; au moins 20 coups de pied.'),
    uv('noire-2', 3, 'Défenses contre attaques pieds-poings depuis la garde', 'Attaques non annoncées.'),
    uv('noire-2', 4, 'Défenses contre saisies / sol', 'Dégagements debout et au sol.'),
    uv('noire-2', 5, 'Armes blanches', 'Deux contre un : bâton et couteau en même temps.'),
    uv('noire-2', 6, 'Armes à feu', 'Dont la protection d’un groupe menacé par une arme.'),
    uv('noire-2', 7, 'Combat', 'Combat, puis combat souple de 2 minutes contre deux partenaires.'),
  ],
  PDF('NOIRE-2EME-DARGA'),
)

const noire3 = darga(
  3,
  'noire-3',
  'Frappes depuis la garde, dégagements les yeux fermés, menaces au fusil, défense d’un tiers attaqué au couteau.',
  [
    uv('noire-3', 1, 'Frappes depuis la position de garde', 'Frappes enchaînées depuis la garde.'),
    uv('noire-3', 2, 'Shadow codifié (3 minutes)', 'Techniques imposées puis shadow improvisé.'),
    uv('noire-3', 3, 'Défenses contre attaques pieds-poings depuis la garde', 'Attaques non annoncées.'),
    uv('noire-3', 4, 'Défenses contre saisies / contrôle / sol', 'Dont dégagements les yeux fermés contre des saisies non annoncées.'),
    uv('noire-3', 5, 'Armes blanches', 'Dont la défense d’un tiers attaqué au couteau.'),
    uv('noire-3', 6, 'Armes à feu', 'Menaces au fusil et au pistolet sous tous les angles, assis ou contre un mur.'),
    uv('noire-3', 7, 'Combat', 'Combat, puis combat souple contre deux partenaires.'),
  ],
  PDF('NOIRE-3EME-DARGA'),
)

const noire4 = darga(
  4,
  'noire-4',
  'Tout le travail de frappe repris depuis la garde inversée.',
  [
    uv('noire-4', 1, 'Frappes depuis la garde contraire', 'Frappes depuis la garde inversée.'),
    uv('noire-4', 2, 'Shadow codifié (3 minutes)', 'Techniques imposées puis shadow improvisé ; au moins 20 coups de pied.'),
    uv('noire-4', 3, 'Défenses contre attaques pieds-poings', 'Attaques non annoncées.'),
    uv('noire-4', 4, 'Saisies / contrôles / sol', 'Dégagements et contrôles.'),
    uv('noire-4', 5, 'Armes blanches', 'Défenses avancées contre couteau et bâton.'),
    uv('noire-4', 6, 'Armes à feu', 'Menaces sous tous les angles.'),
    uv('noire-4', 7, 'Combat', 'Combat, puis combat souple contre deux partenaires.'),
  ],
  PDF('NOIRE-4EME-DARGA'),
)

const noire5 = darga(
  5,
  'noire-5',
  'Révision d’au moins 30 minutes de tout le cursus, toutes armes et tous angles.',
  [
    uv('noire-5', 1, 'Révisions', 'Révision d’au moins 30 minutes de tout le programme : pieds-poings, couteau, bâton, chaîne, menaces au couteau, au pistolet et au fusil.'),
    uv('noire-5', 2, 'Shadow codifié (3 minutes)', 'Au moins 20 coups de pied variés.'),
    uv('noire-5', 3, 'Défenses contre attaques pieds-poings', 'Attaques non annoncées.'),
    uv('noire-5', 4, 'Saisies / contrôles / sol', 'Dégagements et contrôles.'),
    uv('noire-5', 5, 'Armes blanches', 'Dont traverser rapidement une foule.'),
    uv('noire-5', 6, 'Armes à feu', 'Menaces sous tous les angles.'),
    uv('noire-5', 7, 'Combat', 'Combat.'),
  ],
  PDF('NOIRE-5EME-DARGA'),
)

export const FEKM_ADULTE_2026: Referentiel = {
  id: 'fekm-adulte-2026',
  org: 'fekm',
  titre: 'Programme adulte FEKM-RD',
  parcours: 'adulte',
  version: {
    libelle: 'Version 2026',
    dateMaj: 'Mises à jour des 22, 23 et 25 août 2026',
    sources: [{ titre: 'Programmes techniques FEKM-RD (PDF par ceinture)', url: 'https://www.krav-maga.net/le-krav-maga/programmes-techniques/' }],
  },
  notes: [
    'Le programme est réédité chaque fin août : vérifiez la date de la version suivie par votre club.',
    'Aucun délai officiel n’est publié entre les ceintures de couleur, ni d’âge minimum adulte.',
    'Une darga n’est pas un dan : la FEKM n’affiche aucune équivalence.',
  ],
  reperesTemps: [{ avant: 'noire-1', texte: '6 ans de pratique minimum avant la ceinture noire' }],
  grades: [jaune, orange, verte, bleue, marron, noire1, noire2, noire3, noire4, noire5],
  jalons: [
    { theme: 'frappes', grade: 'jaune' },
    { theme: 'sol', grade: 'jaune', note: 'UV sol dès la jaune' },
    { theme: 'couteau', grade: 'jaune', note: 'Parades 360° et coup de pied' },
    { theme: 'combat', grade: 'orange', note: 'Première UV combat' },
    { theme: 'multiples', grade: 'orange' },
    { theme: 'projections', grade: 'bleue', note: 'Fauchages et projections' },
    { theme: 'baton', grade: 'bleue' },
    { theme: 'arme-feu', grade: 'marron', note: 'UV dédiée' },
    { theme: 'tierce', grade: 'noire-2', note: 'Protection d’un groupe' },
  ],
}
