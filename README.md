# PanierMalin MTL 🛒⛽

Application web d'optimisation de panier d'épicerie et de circulaires pour le **Grand Montréal (Montréal, Rive-Sud et Rive-Nord)**.

Elle récupère les circulaires de la semaine en direct sur Internet, localise les vraies succursales proches de votre adresse de départ, calcule les distances routières réelles et le coût d'essence, puis détermine mathématiquement s'il est plus rentable d'acheter tout votre panier dans **1 seul magasin** ou de le répartir dans **2, 3 ou 4+ magasins**.

## Fonctionnalités principales

- **Circulaires en direct (Flipp + Circulaires.com)** : fruits, légumes, viandes & poissons, produits laitiers et épicerie pour **16 bannières** du Grand Montréal :
  - Maxi, Super C, IGA, Metro, Provigo, Walmart, Adonis, Supermarché PA, Tigre Géant, Marchés Tradition, Kim Phat, Avril, Pasquier, Mayrand, **L'Intermarché Lagoria** (Flipp en direct) et **Marché Épilys** (pages de la circulaire en direct + saisie rapide de spéciaux).
- **308 succursales réelles vérifiées OpenStreetMap** (Montréal, Rive-Sud, Rive-Nord) avec sélection de succursale alternative et lien direct Google Maps.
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
