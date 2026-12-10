import type { Technique } from './types'

/*
 * Catalogue commun de techniques. Le contenu pédagogique (exécution, points clés,
 * erreurs, exercices) est une première rédaction à faire valider par un instructeur
 * diplômé : `valide: false` l'indique dans l'interface.
 */
export const TECHNIQUES: Technique[] = [
  {
    id: 'position-neutre',
    nom: 'Position neutre',
    categorie: 'fondamentaux',
    sousCategorie: 'Positions',
    alias: [
      { org: 'fekm', nom: 'Position neutre' },
      { org: 'ffk', nom: 'Posture neutre (sans garde)' },
      { org: 'en', nom: 'Passive stance' },
    ],
    resume:
      'Position debout naturelle, bras le long du corps, sans garde : celle dans laquelle on est surpris dans la rue. Souvent appelée « garde passive » en club. Les « coups donnés sans appel » partent de là : choisissez le départ « Passive » dans les démos 3D.',
    pointsCles: [
      'Ne rien laisser paraître : la réaction part sans geste préparatoire.',
      'Genoux déverrouillés pour pouvoir partir immédiatement.',
    ],
    valide: false,
  },
  {
    id: 'garde',
    nom: 'Position de garde',
    categorie: 'fondamentaux',
    sousCategorie: 'Positions',
    clip: 'garde',
    alias: [
      { org: 'fekm', nom: 'Position de garde générale' },
      { org: 'ffk', nom: 'Position équilibrée de combat / garde libre' },
      { org: 'en', nom: 'Fighting stance' },
    ],
    resume:
      'La position de départ de presque toutes les techniques debout. En club, on distingue souvent la garde passive (position neutre), semi-passive (mains ouvertes) et active (poings fermés).',
    execution: [
      'Pieds écartés d’environ la largeur des épaules, pied gauche devant pour un droitier.',
      'Pied avant tourné vers l’adversaire, pied arrière en diagonale, talon arrière légèrement décollé.',
      'Genoux souples, poids réparti sur les deux jambes.',
      'Garde active : poings fermés, coudes près du corps, menton rentré. Selon les clubs, les poings se placent à hauteur des épaules ou du visage.',
      'Garde semi-passive : pieds légèrement décalés, mains ouvertes devant la poitrine, paumes vers l’avant.',
    ],
    pointsCles: [
      'Le corps est légèrement de trois quarts : moins de cibles exposées, mais les deux mains restent utilisables.',
      'On doit pouvoir avancer, reculer et pivoter sans réajuster les pieds.',
      'Réglez la hauteur des poings dans la démo 3D comme on vous l’enseigne : toutes les frappes partent de cette garde et y reviennent.',
      'La garde semi-passive protège le visage sans paraître agressive : elle laisse une chance de calmer la situation.',
    ],
    erreurs: [
      'Pieds sur une même ligne (comme sur une poutre) : on perd l’équilibre latéral.',
      'Jambes tendues : on devient lent et facile à déséquilibrer.',
      'Mains qui descendent avec la fatigue.',
      'Menton levé.',
    ],
    entrainement: [
      'Devant un miroir : prendre la garde, fermer les yeux, la reprendre, vérifier.',
      'Déplacements en garde (avant, arrière, côtés) sans croiser les pieds, 3 × 1 minute.',
      'Un partenaire pousse doucement l’épaule dans toutes les directions : on doit rester stable.',
    ],
    valide: false,
  },
  {
    id: 'direct-avant',
    nom: 'Direct du bras avant',
    categorie: 'frappes',
    sousCategorie: 'Coups de poing',
    clip: 'direct-avant',
    prerequis: ['garde'],
    alias: [
      { org: 'fekm', nom: 'Coup direct de poing (bras avant)' },
      { org: 'ffk', nom: 'Coup de poing du bras avant / coup de poing avant direct' },
      { org: 'en', nom: 'Jab' },
    ],
    resume:
      'Le coup de poing le plus rapide et le plus utilisé : il mesure la distance, ouvre les enchaînements et peut arrêter un agresseur qui avance.',
    execution: [
      'Partir de la garde, sans geste préparatoire.',
      'Le poing avant part en ligne droite vers la cible ; l’épaule avant tourne légèrement.',
      'À l’impact, le bras est presque tendu (sans verrouiller le coude) et le poing tourné paume vers le sol.',
      'Revenir en garde par le même chemin, aussi vite.',
    ],
    pointsCles: [
      'Ligne droite : le coude reste vers le bas, il ne s’écarte pas sur le côté.',
      'L’épaule avant monte et protège le menton ; la main arrière reste en garde.',
      'Le pied arrière pousse dans le sol et la hanche avant tourne légèrement : c’est ce qui donne de l’allonge et du poids au coup.',
      'On frappe avec les deux premières phalanges (index et majeur).',
      'Le poing tourne en fin de trajet pour arriver paume vers le sol ; le poignet reste droit, dans l’axe de l’avant-bras.',
      'Le retour est aussi important que l’aller.',
    ],
    erreurs: [
      'Armer le bras vers l’arrière avant de frapper : l’adversaire le voit venir.',
      'Baisser la main arrière pendant la frappe.',
      'Tendre complètement le bras et verrouiller le coude (risque de blessure à vide).',
      'Laisser le bras tendu après l’impact.',
    ],
    entrainement: [
      'Shadow : 3 × 1 minute de directs, en variant le rythme (simple, double).',
      'Sur pattes d’ours : le partenaire présente la patte, on frappe dès qu’elle apparaît.',
      'Sur place, puis en avançant et en reculant d’un pas.',
      'Variante au corps : fléchir les genoux plutôt que de baisser le poing.',
    ],
    securite: [
      'Échauffer poignets et épaules avant de frapper.',
      'Sur sac ou pattes d’ours, porter des gants ou des bandes.',
    ],
    valide: false,
  },
  {
    id: 'direct-arriere',
    nom: 'Direct du bras arrière',
    categorie: 'frappes',
    sousCategorie: 'Coups de poing',
    clip: 'direct-arriere',
    prerequis: ['garde', 'direct-avant'],
    alias: [
      { org: 'fekm', nom: 'Coup direct de poing (bras arrière)' },
      { org: 'ffk', nom: 'Coup de poing avec le bras inverse à la jambe avancée / coup de poing arrière direct' },
      { org: 'en', nom: 'Cross' },
    ],
    resume:
      'Le coup de poing puissant de base : toute la rotation du corps, du pied arrière à l’épaule, passe dans le poing.',
    execution: [
      'Partir de la garde.',
      'Pivoter sur l’avant du pied arrière, talon vers l’extérieur.',
      'Les hanches tournent, puis les épaules : le poing arrière part en ligne droite.',
      'À l’impact, poing tourné paume vers le sol, poids passé sur la jambe avant.',
      'Revenir en garde en ramenant les hanches.',
    ],
    pointsCles: [
      'La puissance vient du sol : pied, hanches, épaules, bras, dans cet ordre.',
      'Le pied arrière pivote sur l’avant du pied, talon vers l’extérieur, et le genou arrière tourne vers l’intérieur : sans ce pivot, les hanches ne peuvent pas tourner.',
      'La main avant revient protéger le visage pendant la frappe.',
      'Comme pour le direct avant, le poing tourne en fin de trajet (paume vers le sol à l’impact), poignet droit.',
      'Le menton reste rentré derrière l’épaule qui frappe.',
    ],
    erreurs: [
      'Frapper seulement avec le bras, sans tourner les hanches.',
      'Garder le talon arrière au sol : la rotation est bloquée.',
      'Se pencher vers l’avant au lieu de tourner : on perd l’équilibre.',
      'Laisser tomber la main avant.',
    ],
    entrainement: [
      'Lent d’abord : décomposer pied, hanches, épaules, bras, puis accélérer.',
      'Shadow : alterner direct avant et direct arrière, 3 × 1 minute.',
      'Sur pattes d’ours ou sac : séries de 10, en revenant en garde à chaque fois.',
    ],
    securite: ['Gants obligatoires sur sac : le direct arrière est le coup le plus traumatisant pour le poignet.'],
    valide: false,
  },
  {
    id: 'uppercut',
    nom: 'Uppercut',
    categorie: 'frappes',
    sousCategorie: 'Coups de poing',
    clip: 'uppercut',
    prerequis: ['garde', 'direct-arriere'],
    alias: [
      { org: 'fekm', nom: 'Coup de poing en uppercut' },
      { org: 'ffk', nom: 'Coup de poing remontant' },
      { org: 'en', nom: 'Uppercut' },
    ],
    resume:
      'Coup de poing remontant, de bas en haut, utilisé à courte distance : sous le menton ou au corps quand l’adversaire est proche.',
    execution: [
      'Partir de la garde, à courte distance.',
      'Fléchir légèrement les genoux et baisser un peu l’épaule du bras qui frappe.',
      'Pousser sur les jambes et tourner les hanches : le poing monte en ligne courte vers le menton.',
      'À l’impact, coude sous le poing, paume tournée vers soi.',
      'Revenir immédiatement en garde.',
    ],
    pointsCles: [
      'Le poing ne part pas vers l’arrière ni vers le bas avant de monter : la charge se fait avec les jambes.',
      'Le pied arrière pousse et pivote (talon vers l’extérieur), les hanches tournent et remontent : le poing monte avec le corps.',
      'Le bras reste plié (environ 90°) : ce n’est pas un coup à distance.',
      'Paume tournée vers soi à l’impact, poignet dans l’axe de l’avant-bras.',
      'L’autre main protège le visage pendant toute la frappe.',
    ],
    erreurs: [
      'Baisser le poing jusqu’à la ceinture pour prendre de l’élan : le coup est télégraphié.',
      'Tendre le bras : le coup perd sa puissance et la garde s’ouvre.',
      'Frapper trop loin de la cible.',
    ],
    entrainement: [
      'Shadow à courte distance : uppercut du bras arrière, puis du bras avant.',
      'Pattes d’ours tenues à plat, vers le bas, à hauteur de menton.',
      'Enchaînement direct avant – direct arrière – uppercut.',
    ],
    securite: ['À l’entraînement avec partenaire, frappes au corps uniquement et contrôlées.'],
    valide: false,
  },
  {
    id: 'enchainement-directs',
    nom: 'Enchaînement direct avant – direct arrière',
    categorie: 'combat',
    sousCategorie: 'Enchaînements',
    clip: 'enchainement-directs',
    prerequis: ['direct-avant', 'direct-arriere'],
    alias: [
      { org: 'fekm', nom: 'Enchaînement de tous les directs' },
      { org: 'ffk', nom: 'Coup de poing direct avant puis direct arrière enchaîné' },
      { org: 'en', nom: 'Jab – cross (1-2)' },
    ],
    resume:
      'L’enchaînement de base : le direct avant mesure la distance et masque la vue, le direct arrière arrive dans la foulée.',
    pointsCles: [
      'Le direct arrière part pendant le retour du direct avant.',
      'Garder le rythme : « un-deux », pas « un… deux ».',
    ],
    entrainement: ['Shadow, puis pattes d’ours : séries de 10 enchaînements.', 'Même chose en avançant d’un pas.'],
    valide: false,
  },
  {
    id: 'enchainement-direct-direct-uppercut',
    nom: 'Enchaînement direct avant – direct arrière – uppercut',
    categorie: 'combat',
    sousCategorie: 'Enchaînements',
    clip: 'enchainement-direct-direct-uppercut',
    prerequis: ['enchainement-directs', 'uppercut'],
    alias: [{ org: 'en', nom: 'Jab – cross – uppercut' }],
    resume:
      'Exercice d’entraînement classique qui combine les trois coups de poing de base : deux à distance, un à courte distance.',
    entrainement: ['Sur pattes d’ours, le partenaire avance pour l’uppercut.', 'Shadow : 5 enchaînements, 20 secondes de repos, 5 séries.'],
    valide: false,
  },
  {
    id: 'crochet',
    nom: 'Crochet',
    categorie: 'frappes',
    sousCategorie: 'Coups de poing',
    prerequis: ['garde'],
    alias: [
      { org: 'fekm', nom: 'Crochet' },
      { org: 'ffk', nom: 'Coup de poing en crochet (circulaire)' },
      { org: 'en', nom: 'Hook' },
    ],
    clip: 'crochet',
    resume: 'Coup de poing circulaire, bras plié, qui frappe sur le côté de la cible. Toute sa puissance vient du pivot du pied et de la rotation des hanches.',
    execution: [
      'Depuis la garde, à courte distance.',
      'Le pied avant pivote sur l’avant du pied (talon vers l’extérieur) et lance la rotation des hanches.',
      'Le coude monte à hauteur du poing ; le bras reste plié à environ 90°.',
      'Hanches, épaules et bras tournent d’un bloc ; le poing frappe le côté de la cible.',
      'Retour en garde par le même chemin.',
    ],
    pointsCles: [
      'Le bras est verrouillé : c’est la rotation du corps qui porte le coup, pas le bras qui balaie.',
      'Poing vertical, pouce en haut et paume vers soi, « comme si on tenait une pinte » : le poignet reste dans l’axe de l’avant-bras, ce qui le protège à mains nues. Certaines écoles tournent le poing paume vers le sol (« comme si on regardait sa montre ») : suivez la consigne de votre instructeur, la démo 3D montre les deux.',
      'Pas d’armé vers l’arrière : le poing part de la garde.',
      'L’autre main reste collée au visage.',
    ],
    erreurs: [
      'Ouvrir le bras en grand (coup « en balancier ») : lent et visible.',
      'Pied avant bloqué au sol : le genou se tord et le coup perd sa puissance.',
      'Baisser la main arrière pendant la frappe.',
    ],
    entrainement: [
      'Shadow lent en regardant le pied avant pivoter, puis à vitesse réelle.',
      'Pattes d’ours : le partenaire présente la patte de côté, 3 séries de 10 de chaque côté.',
    ],
    valide: false,
  },
  {
    id: 'coup-de-paume',
    nom: 'Coup de paume',
    categorie: 'frappes',
    sousCategorie: 'Frappes main ouverte',
    alias: [
      { org: 'fekm', nom: 'Coup direct de paume' },
      { org: 'ffk', nom: 'Attaque avec la paume' },
      { org: 'en', nom: 'Palm strike' },
    ],
    resume: 'Frappe directe avec le talon de la main, doigts tirés vers l’arrière : moins de risque de se blesser la main qu’avec le poing. Démo 3D à venir.',
    valide: false,
  },
  {
    id: 'coup-de-pied-direct',
    nom: 'Coup de pied direct',
    categorie: 'frappes',
    sousCategorie: 'Coups de pied',
    alias: [
      { org: 'fekm', nom: 'Coup de pied direct' },
      { org: 'ffk', nom: 'Coup de pied de face' },
      { org: 'en', nom: 'Front kick' },
    ],
    resume: 'Coup de pied vers l’avant, genou levé puis jambe qui se détend, souvent aux parties génitales en self-défense. Démo 3D à venir.',
    valide: false,
  },
  {
    id: 'coup-de-genou-direct',
    nom: 'Coup de genou direct',
    categorie: 'frappes',
    sousCategorie: 'Coups de genou',
    alias: [
      { org: 'fekm', nom: 'Coup de genou direct' },
      { org: 'ffk', nom: 'Coup de genou' },
      { org: 'en', nom: 'Straight knee' },
    ],
    resume: 'Coup de genou montant vers l’avant, à très courte distance, souvent en tirant l’adversaire vers soi. Démo 3D à venir.',
    valide: false,
  },
  {
    id: 'defense-baton-circulaire',
    nom: 'Défense contre coup de bâton circulaire',
    categorie: 'armes',
    sousCategorie: 'Bâton',
    clip: 'defense-baton-circulaire',
    prerequis: ['garde', 'uppercut'],
    alias: [
      { org: 'fekm', nom: 'Défense contre coup de bâton circulaire ou en revers, au-dessus de la ceinture' },
      { org: 'ffk', nom: 'Défense contre bâton, attaque latérale' },
      { org: 'en', nom: 'Stick defense against a horizontal swing' },
    ],
    resume:
      'Contre un coup de bâton porté sur le côté, vers la tête : on rentre dans l’attaquant, les deux avant-bras contre son bras armé, on saisit le poignet et on remonte le poing vers le visage. La démo suit la façon dont la technique est enseignée dans un club ; à faire valider par votre instructeur.',
    execution: [
      'Dès que le bâton est armé, on rentre dans l’attaquant, vers la main qui tient le bâton.',
      'Les deux avant-bras montent ensemble, muscles orientés vers l’avant : le gauche contre l’avant-bras armé, près du poignet ; le droit contre le haut du bras.',
      'La main gauche saisit le poignet armé.',
      'Le poing droit remonte vers le visage de l’attaquant, sans lâcher le poignet ; on continue jusqu’à neutraliser.',
    ],
    pointsCles: [
      'Partir tôt : près de la main, le bâton n’a presque pas de vitesse ; au bout du bâton, il frappe le plus fort.',
      'Bloquer le bras, pas le bâton.',
      'Présenter la face musculaire des avant-bras (côté paume) : les muscles amortissent, l’arête de l’os casse.',
      'Menton rentré pendant tout le contact.',
    ],
    erreurs: [
      'Reculer ou attendre : on se retrouve au bout du bâton.',
      'Bloquer le bâton lui-même : il s’enroule autour du bras et touche la tête.',
      'Présenter l’arête de l’avant-bras (cubitus) : c’est l’os qui encaisse.',
      'Lâcher le poignet pour frapper : le bâton revient.',
    ],
    entrainement: [
      'Bâton en mousse, attaque lente et annoncée, puis de plus en plus rapide.',
      'Des deux côtés : attaquant droitier et gaucher, coup circulaire et revers.',
    ],
    securite: ['Bâton en mousse ou rembourré à l’entraînement, protections d’avant-bras conseillées.'],
    valide: false,
  },
  {
    id: 'defense-baton-haut',
    nom: 'Défense contre coup de bâton par le haut',
    categorie: 'armes',
    sousCategorie: 'Bâton',
    clip: 'defense-baton-haut',
    prerequis: ['garde', 'defense-baton-circulaire'],
    alias: [
      { org: 'fekm', nom: 'Défense contre coup de bâton de haut en bas' },
      { org: 'ffk', nom: 'Défense contre bâton, attaque de haut en bas' },
      { org: 'en', nom: 'Stick defense against an overhead strike' },
    ],
    resume:
      'Contre un coup de bâton porté de haut en bas vers la tête : on rentre dans l’attaquant, le bras gauche tendu à l’intérieur du bras armé, l’oreille collée au bras, coup de coude en même temps ; puis on serre le bras armé sous l’aisselle et on frappe. La démo suit la façon dont la technique est enseignée dans un club ; à faire valider par votre instructeur.',
    execution: [
      'Dès que le bâton monte, on rentre dans l’attaquant.',
      'Le bras gauche se tend vers le haut, à l’intérieur du bras armé, main ouverte, paume vers l’intérieur, comme pour cisailler ; le coude remonte, l’oreille se colle au bras.',
      'En même temps, coup de coude droit en rentrant, et la hanche s’engage.',
      'Le bras armé glisse sur le bras levé : le bâton part vers l’extérieur, loin de la tête.',
      'Le bras gauche passe par-dessus le bras armé et le serre sous l’aisselle.',
      'Bras toujours serré, on frappe : genou dans les parties, coups à la tête, jusqu’à neutraliser.',
    ],
    pointsCles: [
      'Partir tôt : on intercepte le bras quand le bâton monte, avant qu’il prenne de la vitesse.',
      'Bras tendu et coude haut : le bras armé glisse dessus vers l’extérieur, comme sur un toit.',
      'La tête reste collée au bras levé : elle est protégée par le bras.',
      'Se coller à l’attaquant : au corps à corps, le bâton n’a plus de force.',
      'Serrer fort sous l’aisselle : le bras armé ne doit plus pouvoir revenir.',
    ],
    erreurs: [
      'Bras plié ou trop bas : le bâton passe par-dessus et touche la tête.',
      'Tête décollée du bras : elle se retrouve sur le trajet du bâton.',
      'Rester à distance : on prend le bout du bâton.',
      'Serrer trop bas (le poignet seul) : l’attaquant dégage son bras.',
    ],
    entrainement: [
      'Bâton en mousse, attaque lente et annoncée, puis de plus en plus rapide.',
      'Travailler l’entrée seule (bras tendu, oreille collée, coude) avant d’ajouter l’enroulement et les frappes.',
    ],
    securite: ['Bâton en mousse ou rembourré à l’entraînement ; coups de genou et de coude simulés sur le partenaire.'],
    valide: false,
  },
  {
    id: 'defense-360',
    nom: 'Défense 360°',
    categorie: 'defenses-frappes',
    sousCategorie: 'Défenses extérieures',
    alias: [
      { org: 'fekm', nom: '360°' },
      { org: 'en', nom: '360° defense / outside defense' },
    ],
    resume:
      'Série de sept défenses de l’avant-bras qui couvrent toutes les attaques circulaires, de haut en bas et de bas en haut. Base des défenses contre couteau. Démo 3D à venir.',
    valide: false,
  },
]

export const TECHNIQUES_BY_ID: Record<string, Technique> = Object.fromEntries(TECHNIQUES.map((t) => [t.id, t]))

/** Parcours « partir de la base » proposé sur la page d'accueil. */
export const PARCOURS_BASE = [
  'garde',
  'direct-avant',
  'direct-arriere',
  'enchainement-directs',
  'crochet',
  'uppercut',
  'enchainement-direct-direct-uppercut',
]
