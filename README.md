# Carnet Krav

Carnet personnel pour apprendre le Krav Maga en partant de la base : les cursus des fédérations grade par grade, une frise
chronologique par fédération, les techniques expliquées et montrées en 3D, un glossaire et le suivi de sa progression.

Site statique (GitHub Pages), utilisable sur téléphone, installable comme une application et utilisable hors ligne. Aucune donnée ne
quitte l'appareil : la progression est enregistrée dans le navigateur (export et import en fichier JSON).

> Application **non officielle**, sans lien avec les fédérations citées. Elle ne délivre aucun grade. Les fiches et les animations
> doivent être validées par un instructeur diplômé.

## Contenu actuel (phase 0)

- **Cursus** : FEKM-RD adulte 2026 (jaune → 5e darga) et FFK Krav Maga 2026/2027 (ceintures de club, 1er → 7e dan). Frise des grades
  avec les grands thèmes (sol, couteau, bâton, arme à feu…) et les délais publiés ; page par grade avec ses UV, ses exigences
  reformulées, les conditions d'examen et le lien vers le PDF officiel.
- **Recherche** par mot, fédération, ceinture, catégorie et type de résultat.
- **Techniques** : catalogue commun avec le nom de chaque technique dans chaque cursus et le grade où elle apparaît.
- **Démos 3D** : garde, déplacements, direct du bras avant (jab : sur place, en avançant, en reculant), direct du bras arrière
  (cross), crochet du bras avant, uppercut, low kick et deux enchaînements, avec un partenaire. Sur chaque frappe, la main opposée se
  colle au visage ou, pour le sparring, se « coiffe » (réglage « Main opposée »). Garde réglable (départ passif, semi-passif ou actif ; poings de la
  poitrine au visage). Les frappes montrent le pivot des pieds, la rotation des hanches et des épaules (axes affichés) et
  l'orientation du poing ; le crochet se règle poing vertical (« pinte ») ou horizontal (« montre »). Lecture image par image,
  ralenti, six caméras dont un gros plan sur les poings, version gaucher, trajectoires du poing et du talon.
- **Deux défenses contre un coup de bâton** (démos pilotes, à faire valider) : par le haut (bras tendu à l'intérieur du bras armé,
  oreille collée au bras, coup de coude ou direct, bras armé serré sous l'aisselle, genou, poing, désarmement et sortie) et sur le côté vers la tête (blocage des
  deux avant-bras, muscles devant, saisie du poignet, poing qui remonte au visage).
- **Points clés vérifiés** sous chaque démo (menton rentré, main en garde, pivot, coude, face de blocage, bâton loin de la tête…),
  **impacts** visibles (éclair, flèche dans le sens du coup, recul de la patte d'ours) et **ralenti à l'impact**.
- **Glossaire** (français, hébreu translittéré, termes à écarter) et **progression** (statut par exigence et par technique).

## Développement

```bash
npm install
npm run dev          # serveur local
npm test             # tests (biomécanique des poses, intégrité des données, recherche)
npm run build        # vérification de types, mouvements préparés et build de production dans dist/
```

Captures de contrôle des pages et des poses 3D (Chrome installé localement) :

```bash
npm run build && npx vite preview --port 4173 &
npm run snap                       # toutes les captures, dans snaps/
npm run snap -- http://localhost:4173/ uppercut   # seulement celles dont le nom contient « uppercut »
```

Les pages acceptent des paramètres utiles pour vérifier une pose : `#/techniques/uppercut?t=0.8&cam=profil&miroir=1`
(aussi `depart=passive|semi-passive|active`, `h=0…1` pour la hauteur des poings, `poing=vertical|horizontal` pour le crochet,
`protection=visage|coiffe` pour la main opposée, `deplacement=place|avance|recule` pour le jab, `entree=coude|poing` pour le bâton par
le haut, `axes=0` pour masquer les axes de rotation).

**Atelier** (page cachée `#/atelier`) : pour régler une technique clé par clé. On choisit l'acteur, la clé et l'effecteur (main,
pied, bassin), on le déplace à la souris, on règle les angles (rotation de l'avant-bras, poignet, coude, buste, tête) ; le contrôle
complet du clip et les points clés se mettent à jour en direct, et « Copier » donne la pose ou toutes les clés en TypeScript.
Paramètres : `#/atelier?clip=crochet&acteur=pratiquant&cle=3&eff=handL&cam=profil`.

## Déploiement sur GitHub Pages

1. Créer un dépôt GitHub et y pousser la branche `main`.
2. Dans *Settings → Pages*, choisir la source **GitHub Actions**.
3. Le workflow `.github/workflows/deploy.yml` lance les tests, construit le site avec le bon chemin de base (`/<nom-du-dépôt>/`) et le
   publie à chaque push sur `main`.

Les dossiers `sources/` (PDF officiels), `research_notes/` et `reports/` sont exclus par `.gitignore` : ils restent en local.

## Organisation du code

| Dossier | Rôle |
| --- | --- |
| `src/data/` | Fédérations, référentiels versionnés (`referentiels/`), catalogue de techniques, glossaire, index de recherche |
| `src/anim/` | Moteur d'animation (voir ci-dessous) |
| `src/anim/techniques/` | Une technique animée par fichier, et le registre `index.ts` |
| `src/three/` | Rendu 3D (React Three Fiber) : mannequin, objets, impacts, points clés, lecteur, caméras |
| `src/progress/` | Progression dans le `localStorage`, export et import |
| `src/pages/`, `src/components/` | Interface |

### Mettre à jour un programme

Chaque référentiel est daté (`version`) et cite ses sources. Quand une fédération publie une nouvelle version, créer un nouveau fichier
dans `src/data/referentiels/` plutôt que modifier l'ancien, puis l'ajouter à `REFERENTIELS` dans `src/data/index.ts`. Les exigences
sont **reformulées**, jamais copiées : le texte officiel reste accessible par le lien vers le PDF.

### Le moteur d'animation (`src/anim/`)

On écrit des poses clés ; le moteur en fait un mouvement qu'un corps peut faire. Il est calculé une fois par clip, à 100 images par
seconde (`mouvement.ts`) :

1. **Courbes** (`courbes.ts`) : le geste passe par les clés sans s'y arrêter ; une frappe garde sa vitesse jusqu'à l'impact.
2. **Appuis** (`pieds.ts`) : un pied posé ne glisse pas. Il pivote sur l'avant du pied, ou il fait un vrai pas (lever, vol, pose).
3. **Bassin** (`bassin.ts`) : le corps est porté par les jambes. À chaque instant, la poussée du sol doit tomber dans les pieds, même
   quand on accélère ; le bassin anticipe donc les pas et les frappes.
4. **Contacts** (`contacts.ts`) : frappes, blocages et saisies portent vraiment, et les membres s'écartent au lieu de se traverser.

| Fichier | Rôle |
| --- | --- |
| `types.ts` | Format des clips : acteurs, poses clés, appuis, étapes, contacts, objets, règles |
| `skeleton.ts` | Squelette et cinématique inverse ; rotation de l'avant-bras mesurée comme en anatomie (+ pronation, − supination) |
| `epaule.ts` | Mobilité réelle de l'épaule et du coude : un coude demandé à un endroit impossible va à la place permise la plus proche, et il ne se verrouille jamais |
| `corps.ts` | Modèle du corps : volumes (les mêmes pour le dessin et les collisions), masses, repères (menton, foie, poignet…), surfaces (phalanges, face musculaire de l'avant-bras…), limites articulaires |
| `sample.ts`, `sequence.ts` | Interpolation des clés, miroir gaucher ; mise bout à bout de plusieurs clips |
| `scene.ts` | Tous les acteurs à un instant donné : mouvement joué, ou poses écrites (`voulu`) ; analyse des contacts, trajectoires |
| `objets.ts`, `collisions.ts` | Bâton, couteau, pistolet d'entraînement ; volumes qui se traversent |
| `regles.ts` | Points clés pédagogiques vérifiables (menton rentré, pivot, face de blocage, objet loin de la tête…) |
| `controles.ts`, `bilan.ts` | Contrôle complet du mouvement joué, toutes les 10 ms : articulations, sol, pieds qui glissent, équilibre en mouvement, adhérence, collisions, contacts, portée, vitesses, points clés |
| `charger.ts`, `mouvement.worker.ts`, `paquet.ts` | Obtenir le mouvement sans bloquer la page : fichier préparé à la construction du site pour les réglages courants, sinon calcul dans un autre fil |
| `edition.ts` | Modifications de clés et export TypeScript (atelier) |

L'effort au sol est mesuré sur ±30 ms (soit environ 10 Hz, l'ordre de grandeur du filtrage en analyse du mouvement) : des secousses
plus brèves ne comptent pas. Un écart de 3 cm hors des pieds est toléré.

### Ajouter une animation

Une animation (`Clip`) est une suite de poses clés par acteur. Une pose donne la position des mains et des pieds (la cinématique
inverse calcule coudes et genoux), l'orientation du bassin, du buste et de la tête, la forme de la main et la rotation de
l'avant-bras. Quand un pied bouge à d'autres instants que le reste du corps, ses poses au sol s'écrivent à part, dans `appuis`.

Repère de l'acteur : +Y vers le haut, +Z vers l'avant, +X vers **sa gauche** ; angles en degrés. Les poses sont écrites pour un
droitier en garde gauche ; la version gaucher est calculée par symétrie.

1. Créer `src/anim/techniques/<technique>.ts` (voir `crochet.ts` pour une frappe, `defense-baton-circulaire.ts` pour deux acteurs et
   un objet) et l'ajouter au registre `index.ts`. Pour une technique qui se passe haut, `cadrage` monte et recule les caméras.
2. Déclarer les **contacts** (qui touche quoi, à quel instant, jusqu'à quand) : le moteur amène la surface sur la cible et l'y
   tient. Déclarer les **règles** (points clés) : elles sont vérifiées et affichées.
3. Régler les poses dans l'atelier, puis coller l'export dans le fichier.
4. Ajouter un fichier d'une ligne dans `tests/demos/`, puis `npm test` : la démo passe au contrôle complet pour toutes les gardes et
   en gaucher. `tests/fautes.test.ts` vérifie que les contrôles voient bien les fautes (pied qui glisse, déséquilibre, bras qui
   traverse…).

## Licence et sources

Les programmes cités appartiennent à leurs fédérations (FEKM-RD : krav-maga.net ; FFK : ffkarate.fr). Cette application ne reproduit
pas leurs documents et renvoie vers les versions officielles.
