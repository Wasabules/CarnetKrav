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
- **Démos 3D** : garde, direct du bras avant (jab), direct du bras arrière (cross), crochet du bras avant, uppercut et deux
  enchaînements, avec un partenaire qui tient les pattes d'ours. Garde réglable (départ passif, semi-passif ou actif ; poings de la
  poitrine au visage). Les frappes montrent le pivot des pieds, la rotation des hanches et des épaules (axes affichés) et
  l'orientation du poing ; le crochet se règle poing vertical (« pinte ») ou horizontal (« montre »). Lecture image par image,
  ralenti, six caméras dont un gros plan sur les poings, version gaucher, trajectoires du poing et du talon.
- **Glossaire** (français, hébreu translittéré, termes à écarter) et **progression** (statut par exigence et par technique).

## Développement

```bash
npm install
npm run dev          # serveur local
npm test             # tests (biomécanique des poses, intégrité des données, recherche)
npm run build        # vérification de types + build de production dans dist/
```

Captures de contrôle des pages et des poses 3D (Chrome installé localement) :

```bash
npm run build && npx vite preview --port 4173 &
npm run snap                       # toutes les captures, dans snaps/
npm run snap -- http://localhost:4173/ uppercut   # seulement celles dont le nom contient « uppercut »
```

Les pages acceptent des paramètres utiles pour vérifier une pose : `#/techniques/uppercut?t=0.78&cam=profil&miroir=1`
(aussi `depart=passive|semi-passive|active`, `h=0…1` pour la hauteur des poings, `poing=vertical|horizontal` pour le crochet,
`axes=0` pour masquer les axes de rotation).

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
| `src/anim/` | Moteur d'animation : poses clés, cinématique inverse (bras, jambes), interpolation, miroir gaucher, enchaînements |
| `src/three/` | Rendu 3D (React Three Fiber) : mannequin, lecteur, caméras |
| `src/progress/` | Progression dans le `localStorage`, export et import |
| `src/pages/`, `src/components/` | Interface |

### Mettre à jour un programme

Chaque référentiel est daté (`version`) et cite ses sources. Quand une fédération publie une nouvelle version, créer un nouveau fichier
dans `src/data/referentiels/` plutôt que modifier l'ancien, puis l'ajouter à `REFERENTIELS` dans `src/data/index.ts`. Les exigences
sont **reformulées**, jamais copiées : le texte officiel reste accessible par le lien vers le PDF.

### Ajouter une animation

Une animation (`Clip`) est une suite de poses clés par acteur. Une pose donne la position des mains et des pieds (la cinématique
inverse calcule coudes et genoux), l'orientation du bassin, du buste et de la tête.

Repère de l'acteur : +Y vers le haut, +Z vers l'avant, +X vers **sa gauche** ; angles en degrés. Les poses sont écrites pour un
droitier en garde gauche ; la version gaucher est calculée par symétrie. Voir `src/anim/clips.ts` (garde, jab, cross, crochet, uppercut) et
les tests de `tests/anim.test.ts`, qui vérifient la longueur des segments, l'allonge, la position des coudes, le pivot sur l'avant
du pied, l'ordre de la chaîne de rotation et l'orientation du poing.

## Licence et sources

Les programmes cités appartiennent à leurs fédérations (FEKM-RD : krav-maga.net ; FFK : ffkarate.fr). Cette application ne reproduit
pas leurs documents et renvoie vers les versions officielles.
