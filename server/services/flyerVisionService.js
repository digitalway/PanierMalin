/**
 * Extraction automatique des spéciaux des circulaires publiées en images
 * (Marché Épilys, Marché Atlas...) grâce à la vision de Claude (API Anthropic).
 *
 * - Une extraction par circulaire : le résultat est mis en cache sur disque et
 *   n'est refait que lorsque les pages de la circulaire changent (nouvelle semaine).
 * - Sans identifiants Anthropic (ANTHROPIC_API_KEY ou `ant auth login`), la
 *   fonctionnalité se désactive simplement : la saisie manuelle reste disponible.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

import { GROCERY_BANNERS } from '../data/montrealStores.js';
import { getImageFlyerPages, IMAGE_FLYER_SOURCES } from './flippService.js';
import { parseMeasure, formatUnitPrice } from './unitPrice.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_FILE = path.resolve(__dirname, '..', '.cache', 'flyer-vision.json');

const MODEL = process.env.FLYER_VISION_MODEL || 'claude-opus-5-5';
const CATEGORIES = ['fruits', 'legumes', 'viandes', 'laitier', 'epicerie', 'non_food'];
const UNITS = ['unité', '/lb', '/kg', '/100g'];

const DealSchema = z.object({
  name: z.string(),
  price: z.number(),
  bundleQty: z.number().int(),
  unit: z.enum(UNITS),
  originalPrice: z.number().nullable(),
  category: z.enum(CATEGORIES),
});
const PageSchema = z.object({ deals: z.array(DealSchema) });

const SYSTEM_PROMPT = `Tu lis des pages de circulaires d'épicerie québécoises (en français) et tu en extrais chaque spécial avec son prix, pour un comparateur de prix.

Pour chaque produit qui affiche un prix sur la page :
- name : le nom du produit en français tel qu'un client le chercherait, avec la marque et le format s'ils sont indiqués (ex. « Poitrine de poulet halal », « Huile d'olive Atlas 1 L »).
- price : le prix payé, tel qu'affiché. Pour une offre multiple comme « 2 / 5 $ » ou « 3 pour 10 $ », price est le total (5 ou 10) et bundleQty la quantité (2 ou 3). Sinon bundleQty vaut 1. Un prix comme « 99¢ » vaut 0.99.
- unit : « /lb » ou « /kg » ou « /100g » quand le prix est au poids ; « unité » sinon. Si le prix est donné à la fois au lb et au kg, garde le prix au lb.
- originalPrice : le prix régulier s'il est affiché (« ord. », « rég. », prix barré), sinon null.
- category : fruits, legumes, viandes (viandes, volailles, poissons, charcuteries), laitier (lait, fromages, yogourts, oeufs, beurre), epicerie (tout autre aliment ou boisson), non_food (produits non alimentaires).

Ne rapporte que ce qui est lisible sur la page : si un prix ou un nom est illisible, ignore ce produit plutôt que de deviner. N'invente aucun produit. Si la page ne contient aucun prix (couverture, coordonnées), renvoie une liste vide.`;

// --- État en mémoire + cache disque -------------------------------------------------

let diskCache = null; // { [bannerId]: { pagesKey, validText, extractedAt, items } }
const status = new Map(); // bannerId -> { state, error, startedAt }
const inflight = new Map(); // bannerId -> Promise
const currentPagesKey = new Map(); // bannerId -> clé des pages de la circulaire en cours

function loadDiskCache() {
  if (diskCache) return diskCache;
  try {
    diskCache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
  } catch {
    diskCache = {};
  }
  return diskCache;
}

function saveDiskCache() {
  fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(diskCache, null, 2), 'utf8');
}

let client = null;
let clientError = null;
function getClient() {
  if (client || clientError) return client;
  try {
    // Résout ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN ou le profil `ant auth login`
    client = new Anthropic();
  } catch (err) {
    clientError = err;
  }
  return client;
}

// --- Extraction ----------------------------------------------------------------------

async function downloadAsBase64(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PanierMalinMTL/1.0)' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`);
  const contentType = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
  const mediaType = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(contentType)
    ? contentType
    : 'image/jpeg';
  const data = Buffer.from(await res.arrayBuffer()).toString('base64');
  return { mediaType, data };
}

async function extractPage(anthropic, bannerName, pageUrl, pageNumber) {
  const image = await downloadAsBase64(pageUrl);

  const response = await anthropic.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    // Repli automatique sur un autre modèle si la requête est refusée par un filtre de sécurité
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: {
      effort: 'medium',
      format: betaZodOutputFormat(PageSchema),
    },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: image.mediaType, data: image.data },
          },
          {
            type: 'text',
            text: `Page ${pageNumber} de la circulaire de la semaine de ${bannerName}. Extrais tous les spéciaux avec leur prix.`,
          },
        ],
      },
    ],
  });

  if (response.stop_reason === 'refusal') {
    throw new Error(`Extraction refusée pour la page ${pageNumber}.`);
  }
  if (response.stop_reason === 'max_tokens') {
    console.warn(`[flyer-vision] Page ${pageNumber} de ${bannerName} tronquée (max_tokens).`);
  }
  return response.parsed_output?.deals || [];
}

/** Convertit un spécial extrait en article de catalogue (même forme que les articles Flipp). */
export function toCatalogItem(bannerId, flyer, deal, pageNumber, index) {
  const bundleQty = Math.max(1, Math.round(Number(deal.bundleQty) || 1));
  const bundlePrice = Number(deal.price);
  if (!Number.isFinite(bundlePrice) || bundlePrice <= 0 || bundlePrice > 300) return null;
  const name = String(deal.name || '').trim();
  if (!name || deal.category === 'non_food') return null;

  const unitPrice = Number((bundlePrice / bundleQty).toFixed(2));
  const unit = UNITS.includes(deal.unit) ? deal.unit : 'unité';
  const displayPrice =
    bundleQty > 1
      ? `${bundleQty} / ${bundlePrice.toFixed(2)} $ (${unitPrice.toFixed(2)} $ ch.)`
      : unit === 'unité'
        ? `${unitPrice.toFixed(2)} $`
        : `${unitPrice.toFixed(2)} $ ${unit}`;
  const originalPrice =
    Number.isFinite(deal.originalPrice) && deal.originalPrice > unitPrice ? deal.originalPrice : null;

  return {
    id: `${bannerId}-vision-p${pageNumber}-${index}`,
    flyerId: null,
    bannerId,
    bannerName: GROCERY_BANNERS[bannerId]?.name || bannerId,
    name,
    brand: null,
    category: CATEGORIES.includes(deal.category) ? deal.category : 'epicerie',
    price: unitPrice,
    bundlePrice,
    bundleQty,
    unit,
    displayPrice,
    unitPriceLabel: formatUnitPrice(parseMeasure({ name, price: unitPrice, unit })),
    originalPrice,
    discountPercent: originalPrice
      ? Math.round(((originalPrice - unitPrice) / originalPrice) * 100)
      : null,
    saleStory: null,
    imageUrl: null,
    flyerPageUrl: flyer.pages[pageNumber - 1] || null,
    validFrom: null,
    validTo: null,
    validText: flyer.validText,
    source: 'vision_flyer',
  };
}

async function runExtraction(bannerId, { force = false } = {}) {
  const anthropic = getClient();
  if (!anthropic) {
    status.set(bannerId, {
      state: 'disabled',
      error: 'Identifiants Anthropic absents (ANTHROPIC_API_KEY ou `ant auth login`).',
    });
    return getCachedEntry(bannerId);
  }

  const flyer = await getImageFlyerPages(bannerId);
  if (!flyer.pages.length) {
    status.set(bannerId, { state: 'no_pages', error: null });
    return getCachedEntry(bannerId);
  }

  const pagesKey = flyer.pages.join('|');
  currentPagesKey.set(bannerId, pagesKey);
  const cache = loadDiskCache();
  if (!force && cache[bannerId]?.pagesKey === pagesKey) {
    status.set(bannerId, { state: 'done', error: null });
    return cache[bannerId];
  }

  status.set(bannerId, { state: 'running', error: null, startedAt: new Date().toISOString() });
  const bannerName = GROCERY_BANNERS[bannerId]?.name || bannerId;
  console.log(`[flyer-vision] Extraction de ${flyer.pages.length} page(s) pour ${bannerName}...`);

  const results = await Promise.allSettled(
    flyer.pages.map((url, i) => extractPage(anthropic, bannerName, url, i + 1))
  );

  const items = [];
  const seen = new Set();
  const errors = [];
  results.forEach((r, i) => {
    if (r.status !== 'fulfilled') {
      errors.push(r.reason?.message || String(r.reason));
      return;
    }
    r.value.forEach((deal, j) => {
      const item = toCatalogItem(bannerId, flyer, deal, i + 1, j);
      if (!item) return;
      const key = `${item.name.toLowerCase()}|${item.price}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push(item);
    });
  });

  if (errors.length === results.length) {
    const err = results[0].reason;
    const noCredentials = err instanceof Anthropic.CredentialsError;
    const badCredentials = err instanceof Anthropic.AuthenticationError;
    status.set(bannerId, {
      at: Date.now(),
      state: noCredentials || badCredentials ? 'disabled' : 'error',
      error: noCredentials
        ? 'Aucune clé API Anthropic configurée (ANTHROPIC_API_KEY dans .env ou `ant auth login`).'
        : badCredentials
          ? 'Clé API Anthropic invalide.'
          : errors[0],
    });
    console.error(`[flyer-vision] Échec pour ${bannerName}:`, errors[0]);
    return getCachedEntry(bannerId);
  }

  // Ne pas mettre en cache une extraction partielle : elle sera refaite au prochain essai
  const entry = {
    pagesKey: errors.length ? `${pagesKey}#partiel` : pagesKey,
    validText: flyer.validText,
    extractedAt: new Date().toISOString(),
    model: MODEL,
    items,
  };
  cache[bannerId] = entry;
  saveDiskCache();
  status.set(bannerId, {
    state: errors.length ? 'partial' : 'done',
    error: errors.length ? `${errors.length} page(s) non lue(s) : ${errors[0]}` : null,
  });
  console.log(`[flyer-vision] ${items.length} spéciaux extraits pour ${bannerName}.`);
  return entry;
}

// --- API publique ---------------------------------------------------------------------

/** Entrée du cache, sauf si elle appartient à une circulaire précédente (autre semaine). */
function getCachedEntry(bannerId) {
  const entry = loadDiskCache()[bannerId];
  if (!entry) return null;
  const current = currentPagesKey.get(bannerId);
  if (current && entry.pagesKey.replace(/#partiel$/, '') !== current) return null;
  return entry;
}

/** Lance (une seule fois à la fois) l'extraction d'une bannière en arrière-plan. */
export function ensureImageFlyerExtraction(bannerId, { force = false } = {}) {
  if (!IMAGE_FLYER_SOURCES[bannerId]) return Promise.resolve(null);
  if (inflight.has(bannerId)) return inflight.get(bannerId);
  // Sans clé valide, inutile de réessayer à chaque requête : on attend 10 minutes
  const st = status.get(bannerId);
  if (!force && st?.state === 'disabled' && Date.now() - (st.at || 0) < 10 * 60 * 1000) {
    return Promise.resolve(getCachedEntry(bannerId));
  }
  const p = runExtraction(bannerId, { force })
    .catch((err) => {
      status.set(bannerId, { state: 'error', error: err.message });
      console.error(`[flyer-vision] ${bannerId}:`, err.message);
      return getCachedEntry(bannerId);
    })
    .finally(() => inflight.delete(bannerId));
  inflight.set(bannerId, p);
  return p;
}

/** Lance l'extraction de toutes les circulaires en images (sans attendre). */
export function ensureAllImageFlyerExtractions() {
  for (const bannerId of Object.keys(IMAGE_FLYER_SOURCES)) {
    ensureImageFlyerExtraction(bannerId);
  }
}

/** Spéciaux déjà extraits (cache), toutes bannières confondues. N'attend jamais une extraction. */
export function getExtractedImageFlyerItems() {
  return Object.keys(IMAGE_FLYER_SOURCES).flatMap((id) => getCachedEntry(id)?.items || []);
}

/** État de l'extraction pour une bannière (affiché dans l'interface). */
export function getImageFlyerExtractionStatus(bannerId) {
  const entry = getCachedEntry(bannerId);
  const st = status.get(bannerId) || { state: entry ? 'done' : 'idle', error: null };
  return {
    state: st.state,
    error: st.error || null,
    itemCount: entry?.items?.length || 0,
    extractedAt: entry?.extractedAt || null,
    extractedValidText: entry?.validText || null,
  };
}
