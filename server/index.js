import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import {
  GROCERY_BANNERS,
  LOCATION_PRESETS,
} from './data/montrealStores.js';
import {
  CATEGORIES,
  QUICK_STAPLES,
  SAMPLE_BASKETS,
} from './data/catalogPresets.js';
import {
  getWeeklyFlyersCatalog,
  searchFlippItems,
  getEpilysFlyerPages,
} from './services/flippService.js';
import {
  geocodeAddress,
  findNearestBranches,
  getDistanceMatrix,
  getRouteGeometry,
} from './services/geoService.js';
import {
  buildBasketOffersMatrix,
  optimizeShoppingPlan,
} from './services/optimizer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, region: 'Grand Montréal (Montréal, Rive-Sud, Rive-Nord)' });
});

// Métadonnées statiques : presets d'adresses, catégories, paniers rapides, bannières
app.get('/api/meta', (_req, res) => {
  res.json({
    region: 'Grand Montréal (Montréal, Rive-Sud, Rive-Nord)',
    locationPresets: LOCATION_PRESETS,
    categories: CATEGORIES,
    quickStaples: QUICK_STAPLES,
    sampleBaskets: SAMPLE_BASKETS,
    banners: Object.values(GROCERY_BANNERS),
  });
});

// Géocodage d'adresse (OpenStreetMap Nominatim)
app.get('/api/geocode', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ results: [] });
    const results = await geocodeAddress(q);
    res.json({ results });
  } catch (err) {
    console.error('[geocode]', err);
    res.status(500).json({ error: 'Impossible de géocoder cette adresse.' });
  }
});

// Succursales physiques les plus proches de l'adresse de départ
app.get('/api/stores', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const radiusKm = parseFloat(req.query.radiusKm || '15');
    const zone = req.query.zone ? String(req.query.zone) : undefined;

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'Coordonnées lat/lng requises.' });
    }

    const result = await findNearestBranches({ lat, lng, zone }, null, radiusKm);
    res.json(result);
  } catch (err) {
    console.error('[stores]', err);
    res.status(500).json({ error: 'Impossible de localiser les épiceries proches.' });
  }
});

// Circulaires hebdomadaires en direct (Flipp)
app.get('/api/flyers', async (req, res) => {
  try {
    const postalCode = String(req.query.postalCode || 'H2X1Y4');
    const forceRefresh = req.query.refresh === 'true';
    const data = await getWeeklyFlyersCatalog(postalCode, { forceRefresh });
    res.json(data);
  } catch (err) {
    console.error('[flyers]', err);
    res.status(502).json({
      error: 'Impossible de joindre le service des circulaires en ligne pour le moment.',
      details: err.message,
    });
  }
});

// Recherche en direct d'un produit dans toutes les circulaires
app.get('/api/search', async (req, res) => {
  try {
    const postalCode = String(req.query.postalCode || 'H2X1Y4');
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ items: [] });

    const items = await searchFlippItems(postalCode, q);
    res.json({ query: q, postalCode, count: items.length, items });
  } catch (err) {
    console.error('[search]', err);
    res.status(502).json({
      error: 'Erreur lors de la recherche dans les circulaires.',
      details: err.message,
    });
  }
});

// Pages en direct de la circulaire hebdomadaire Marché Épilys (Circulaires.com)
app.get('/api/epilys-flyer', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const data = await getEpilysFlyerPages({ forceRefresh });
    res.json(data);
  } catch (err) {
    console.error('[epilys-flyer]', err);
    res.status(502).json({
      error: 'Impossible de charger les pages de la circulaire Marché Épilys pour le moment.',
      details: err.message,
    });
  }
});

// Tracé routier réel (OSRM) pour un scénario choisi
app.post('/api/route', async (req, res) => {
  try {
    const { origin, stops } = req.body || {};
    if (!origin || !Array.isArray(stops) || stops.length === 0) {
      return res.status(400).json({ error: 'Origine et arrêts requis.' });
    }
    const waypoints = [origin, ...stops, origin];
    const geometry = await getRouteGeometry(waypoints);
    res.json({ geometry });
  } catch (err) {
    console.error('[route]', err);
    res.status(500).json({ error: 'Erreur lors du calcul de l’itinéraire.' });
  }
});

// Optimisation complète du panier : Flipp live + OSM succursales + OSRM distances + TSP multi-magasins
app.post('/api/optimize', async (req, res) => {
  try {
    const {
      origin,
      basket = [],
      settings = {},
      excludedBanners = [],
      customStoreOverrides = {},
      customBannerDeals = [],
    } = req.body || {};

    if (!origin || !Number.isFinite(Number(origin.lat)) || !Number.isFinite(Number(origin.lng))) {
      return res.status(400).json({ error: 'Une adresse de départ valide est requise.' });
    }
    if (!Array.isArray(basket) || basket.length === 0) {
      return res.status(400).json({ error: 'Votre panier doit contenir au moins un article.' });
    }

    const postalCode = origin.postalCode || 'H2X1Y4';
    const radiusKm = Number(settings.radiusKm || 15);
    const excludedSet = new Set(excludedBanners);

    // 1. Charger les circulaires hebdomadaires + recherches Flipp par article + succursales proches en parallèle
    const [catalogResult, nearestResult, ...itemSearchResults] = await Promise.allSettled([
      getWeeklyFlyersCatalog(postalCode),
      findNearestBranches(
        { lat: Number(origin.lat), lng: Number(origin.lng), zone: origin.zone },
        null,
        radiusKm
      ),
      ...basket.map((item) => searchFlippItems(postalCode, item.query || item.label)),
    ]);

    const catalog =
      catalogResult.status === 'fulfilled'
        ? catalogResult.value
        : { items: [], flyers: [], source: 'indisponible' };

    const rawStores =
      nearestResult.status === 'fulfilled' ? nearestResult.value.stores : [];

    // Appliquer les filtres de bannières et les adresses personnalisées éventuelles
    const stores = rawStores
      .filter((s) => !excludedSet.has(s.bannerId))
      .map((s) => {
        const override = customStoreOverrides[s.bannerId];
        if (override && Number.isFinite(override.lat) && Number.isFinite(override.lng)) {
          return {
            ...s,
            branchName: override.branchName || s.branchName,
            address: override.address || s.address,
            lat: override.lat,
            lng: override.lng,
            googleMapsUrl: override.googleMapsUrl || s.googleMapsUrl,
            osmUrl: override.osmUrl || s.osmUrl,
            source: 'osm_selected',
          };
        }
        return s;
      });

    if (stores.length === 0) {
      return res.status(400).json({
        error: 'Aucun magasin disponible dans ce rayon ou toutes les bannières ont été exclues.',
      });
    }

    // Associer les résultats de recherche Flipp à chaque article du panier
    const offersByItemId = new Map();
    basket.forEach((item, idx) => {
      const searchRes = itemSearchResults[idx];
      const found = searchRes?.status === 'fulfilled' ? searchRes.value : [];
      offersByItemId.set(item.id, found);
    });

    // Normaliser les spéciaux personnalisés (ex: saisis depuis la circulaire imagée Marché Épilys)
    const normalizedCustomDeals = (Array.isArray(customBannerDeals) ? customBannerDeals : [])
      .filter((d) => d && d.bannerId && d.name && Number(d.price) > 0)
      .map((d) => ({
        id: d.id || `custom-${d.bannerId}-${Date.now()}`,
        bannerId: d.bannerId,
        bannerName: GROCERY_BANNERS[d.bannerId]?.name || d.bannerId,
        name: String(d.name).trim(),
        category: d.category || 'epicerie',
        price: Number(Number(d.price).toFixed(2)),
        displayPrice: `${Number(d.price).toFixed(2)} $`,
        unit: d.unit || 'unité',
        imageUrl: d.imageUrl || null,
        validTo: null,
        source: 'manual_flyer',
      }));

    // 2. Matrice des prix par article & bannière + matrice routière OSRM
    const enrichedBasket = buildBasketOffersMatrix(
      basket,
      stores,
      offersByItemId,
      [...normalizedCustomDeals, ...(catalog.items || [])]
    );

    const { distancesKm, durationsMin, routingSource } = await getDistanceMatrix(
      { lat: Number(origin.lat), lng: Number(origin.lng) },
      stores
    );

    // 3. Exécuter l'optimiseur exact multi-magasins (1, 2, 3, 4+ magasins)
    const optimization = optimizeShoppingPlan({
      enrichedBasket,
      stores,
      distancesKm,
      durationsMin,
      settings,
    });

    // 4. Précharger le tracé routier réel (OSRM) pour le Meilleur Choix Absolu
    let bestRouteGeometry = null;
    if (optimization.bestOverall?.stops?.length) {
      const waypoints = [
        { lat: Number(origin.lat), lng: Number(origin.lng) },
        ...optimization.bestOverall.stops.map((st) => ({ lat: st.lat, lng: st.lng })),
        { lat: Number(origin.lat), lng: Number(origin.lng) },
      ];
      bestRouteGeometry = await getRouteGeometry(waypoints);
    }

    res.json({
      origin,
      routingSource,
      osmBranchesUsed: nearestResult.status === 'fulfilled' ? nearestResult.value.osmUsed : false,
      flyersSource: catalog.source,
      storesEvaluated: stores.map((s, idx) => ({
        ...s,
        distanceFromHomeKm: distancesKm[0]?.[idx + 1] ?? s.straightLineKm,
        durationFromHomeMin: durationsMin[0]?.[idx + 1] ?? null,
      })),
      enrichedBasket,
      optimization,
      bestRouteGeometry,
    });
  } catch (err) {
    console.error('[optimize]', err);
    res.status(500).json({
      error: 'Erreur lors de l’optimisation du panier.',
      details: err.message,
    });
  }
});

// En production, servir le build Vite (`dist/`)
const distDir = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`PanierMalin MTL API lancée sur http://localhost:${PORT}`);
});
