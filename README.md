# PanierMalin MTL 🛒⛽

Application web d'optimisation de panier d'épicerie et de circulaires pour le **Grand Montréal (Montréal, Rive-Sud et Rive-Nord)**.

Elle récupère les circulaires de la semaine en direct sur Internet, localise les vraies succursales proches de votre adresse de départ, calcule les distances routières réelles et le coût d'essence, puis compare toutes les combinaisons de magasins (1, 2, 3 ou 4+) pour trouver le trajet le moins cher (spéciaux + essence).

**Seuls les prix des circulaires sont utilisés** : aucun prix normal n'est estimé. Les articles du panier qui ne sont en spécial nulle part sont listés à part, sans prix (à vérifier en magasin ou sur le site de l'épicerie), et ne comptent pas dans le trajet. Le trajet recommandé est le moins cher parmi ceux qui obtiennent tous les spéciaux disponibles du panier ; les trajets plus courts qui en manquent sont affichés avec la liste de ce qui manque. Les magasins sont comparés au **prix unitaire** ($/kg, $/L ou $/unité), d'après le format de chaque offre (« 454 g », « 18 un. », « /lb »…) lu dans le détail Flipp ; pour additionner les articles avec l'essence, chaque article compte pour une quantité de référence (son format le plus courant). Le panier se compose à partir d'une **liste d'épicerie complète** (12 rayons, ~170 produits) ou en tapant n'importe quel article.

## Fonctionnalités principales

- **Circulaires en direct (Flipp + Circulaires.com)** : fruits, légumes, viandes & poissons, produits laitiers et épicerie pour **17 bannières** du Grand Montréal :
  - Maxi, Super C, IGA, Metro, Provigo, Walmart, Adonis, Supermarché PA, Tigre Géant, Marchés Tradition, Kim Phat, Avril, Pasquier, Mayrand, **L'Intermarché Lagoria** (Flipp en direct), **Marché Épilys** et **Marché Atlas** (pages de la circulaire en direct depuis Circulaires.com, prix lus automatiquement par l'API Claude + saisie manuelle pour compléter ou corriger).
- **309 succursales réelles vérifiées OpenStreetMap** (Montréal, Rive-Sud, Rive-Nord) avec sélection de succursale alternative et lien direct Google Maps.
- **Moteur d'optimisation exact multi-magasins + essence (TSP)** :
  - Compare toutes les combinaisons de 1, 2, 3 et 4+ magasins.
  - Calcule le circuit routier optimal aller-retour via **OSRM** (`Départ → Magasins → Départ`).
  - Prend en compte le prix de l'essence ($/L), la consommation du véhicule (L/100 km, avec raccourcis Électrique / Hybride / Berline / VUS) et optionnellement la valeur du temps ($/h).
  - Affiche un verdict clair (**Rentable / Équivalent / Non rentable**) et le gain net réel en dollars par rapport à un seul magasin.
- **Carte interactive Leaflet & partage Google Maps** :
  - Visualisation du tracé routier réel et de la liste d'achat par arrêt.
  - Export en un clic vers **Google Maps multi-arrêts** (aller-retour ou aller simple, en conservant les adresses civiques exactes) et partage de l'itinéraire complet + liste de courses.

## Démarrage rapide

```bash
npm install
npm run build
npm start
```

Ouvrez ensuite **http://localhost:3001** dans votre navigateur.

### Lecture automatique des circulaires en images (Épilys, Atlas)

Ces deux bannières publient leur circulaire en images (pas sur Flipp). Le serveur lit les prix sur les pages avec l'API Claude, une fois par nouvelle circulaire (résultat mis en cache dans `server/.cache/`). Il faut une clé API Anthropic, dans un fichier `.env` à la racine :

```bash
ANTHROPIC_API_KEY=sk-ant-...
```

Sans clé, l'application fonctionne normalement et la saisie manuelle des spéciaux reste disponible. Les prix lus automatiquement portent la mention « Lu automatiquement sur la circulaire » avec un lien vers la page, pour vérification.

## Tests

```bash
npm test
```

## Développement

```bash
# Terminal 1 — API Express (port 3001)
npm run dev:server

# Terminal 2 — Frontend Vite (port 5173 avec proxy /api)
npm run dev:client
```
