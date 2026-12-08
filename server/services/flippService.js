import { GROCERY_BANNERS, normalizeBannerId } from '../data/montrealStores.js';
import { categorizeItem } from '../data/catalogPresets.js';
import { parseMeasure, formatUnitPrice } from './unitPrice.js';

/** Prix unitaire lisible d'après le nom et l'unité (sans le détail Flipp). */
function unitPriceLabelFor(name, price, unit, postText) {
  return formatUnitPrice(parseMeasure({ name, price, unit, postText }));
}

const FLIPP_BASE = 'https://backflipp.wishabi.com/flipp';
const CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes

const flyersCache = new Map();
const searchCache = new Map();

function sanitizePostalCode(postalCode = 'H2X1Y4') {
  const cleaned = String(postalCode || 'H2X1Y4')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (cleaned.length >= 6) return cleaned.slice(0, 6);
  if (cleaned.length >= 3) return `${cleaned.slice(0, 3)}1A1`;
  return 'H2X1Y4';
}

export function parseFlippPrice(rawItem) {
  const rawPrice = rawItem.current_price ?? rawItem.price;
  const preText = String(rawItem.pre_price_text || '').trim();
  const postText = String(rawItem.post_price_text || '').trim();

  let numericPrice = null;
  let multiQty = 1;

  // Check multi-buy in pre_price_text like "2/", "3 pour", "2 FOR"
  const preMatch = preText.match(/(\d+)\s*(\/|pour|for)/i);
  if (preMatch) {
    multiQty = Math.max(1, parseInt(preMatch[1], 10));
  }

  if (typeof rawPrice === 'number' && Number.isFinite(rawPrice) && rawPrice > 0) {
    numericPrice = rawPrice;
  } else if (typeof rawPrice === 'string') {
    const trimmed = rawPrice.trim();
    const multiStrMatch = trimmed.match(/(\d+)\s*(?:\/|pour|for)\s*\$?\s*(\d+(?:[.,]\d+)?)/i);
    if (multiStrMatch) {
      multiQty = Math.max(1, parseInt(multiStrMatch[1], 10));
      numericPrice = parseFloat(multiStrMatch[2].replace(',', '.'));
    } else {
      const singleMatch = trimmed.match(/(\d+(?:[.,]\d+)?)/);
      if (singleMatch) {
        numericPrice = parseFloat(singleMatch[1].replace(',', '.'));
      }
    }
  }

  if (!numericPrice || !Number.isFinite(numericPrice) || numericPrice <= 0 || numericPrice > 300) {
    return null;
  }

  const unitPrice = Number((numericPrice / multiQty).toFixed(2));

  // Normalize unit label
  let unit = 'unité';
  const combinedUnitText = `${postText} ${rawItem.name || ''}`.toLowerCase();
  if (/\/\s*lb|\blb\b|livre/i.test(postText)) {
    unit = '/lb';
  } else if (/\/\s*kg|\bkg\b/i.test(postText)) {
    unit = '/kg';
  } else if (/100\s*g/i.test(postText)) {
    unit = '/100g';
  } else if (/ch\.|ea\.|each|chaque/i.test(postText)) {
    unit = 'ch.';
  } else if (/\/\s*lb\b/i.test(combinedUnitText)) {
    unit = '/lb';
  }

  const formattedDisplay =
    multiQty > 1
      ? `${multiQty} / ${numericPrice.toFixed(2)} $ (${unitPrice.toFixed(2)} $ ch.)`
      : unit === 'unité'
        ? `${unitPrice.toFixed(2)} $`
        : `${unitPrice.toFixed(2)} $ ${unit}`;

  return {
    unitPrice,
    bundlePrice: numericPrice,
    bundleQty: multiQty,
    unit,
    displayPrice: formattedDisplay,
    preText,
    postText,
  };
}

function normalizeImageUrl(url) {
  if (!url) return null;
  return url.replace(/^http:\/\//i, 'https://');
}

function isPrimaryGroceryFlyer(flyer) {
  const cats = Array.isArray(flyer.categories) ? flyer.categories : [];
  if (!cats.includes('Groceries')) return false;

  const title = `${flyer.name || ''}`.toLowerCase();
  // Skip specialty non-weekly catalogs when choosing primary weekly flyer
  if (/holiday|noel|noël|dessert|recevoir|beauté|beaute|marques maison|insert/i.test(title)) {
    return false;
  }
  return true;
}

async function fetchJsonWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; PanierMalinMTL/1.0)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} pour ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Récupère les circulaires hebdomadaires actives pour un code postal du Grand Montréal
 * ainsi que les produits de chaque bannière majeure.
 */
export async function getWeeklyFlyersCatalog(postalCode, { forceRefresh = false } = {}) {
  const pc = sanitizePostalCode(postalCode);
  const cached = flyersCache.get(pc);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const flyersPayload = await fetchJsonWithTimeout(
    `${FLIPP_BASE}/flyers?locale=fr-ca&postal_code=${encodeURIComponent(pc)}`,
    12000
  );

  const allFlyers = Array.isArray(flyersPayload.flyers) ? flyersPayload.flyers : [];

  // Map each supported Grand Montreal banner to its best primary weekly flyer
  const selectedFlyersByBanner = new Map();

  for (const flyer of allFlyers) {
    const bannerId = normalizeBannerId(flyer.merchant);
    if (!bannerId) continue;

    const existing = selectedFlyersByBanner.get(bannerId);
    const primary = isPrimaryGroceryFlyer(flyer);

    if (!existing || (!existing._isPrimary && primary)) {
      selectedFlyersByBanner.set(bannerId, {
        flyerId: flyer.id,
        bannerId,
        bannerName: GROCERY_BANNERS[bannerId].name,
        merchantRaw: flyer.merchant,
        title: flyer.name || 'Circulaire hebdomadaire',
        validFrom: flyer.valid_from,
        validTo: flyer.valid_to,
        logo: normalizeImageUrl(flyer.merchant_logo || flyer.thumbnail_url),
        _isPrimary: primary,
      });
    }
  }

  const activeFlyers = Array.from(selectedFlyersByBanner.values());

  // Fetch full items for up to 12 major banners concurrently
  const flyerItemsResults = await Promise.allSettled(
    activeFlyers.map(async (f) => {
      const detail = await fetchJsonWithTimeout(
        `${FLIPP_BASE}/flyers/${f.flyerId}?locale=fr-ca`,
        10000
      );
      const rawItems = Array.isArray(detail.items) ? detail.items : [];
      return { flyer: f, rawItems };
    })
  );

  const allItems = [];
  const seenKeys = new Set();

  for (const result of flyerItemsResults) {
    if (result.status !== 'fulfilled') continue;
    const { flyer, rawItems } = result.value;

    for (const raw of rawItems) {
      if (!raw.name) continue;
      const parsedPrice = parseFlippPrice(raw);
      if (!parsedPrice) continue;

      const category = categorizeItem(raw.name);
      if (category === 'non_food') continue;

      const dedupeKey = `${flyer.bannerId}|${raw.name.toLowerCase().trim()}|${parsedPrice.unitPrice}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      allItems.push({
        id: `${flyer.bannerId}-${raw.id}`,
        flippId: raw.id,
        flyerId: flyer.flyerId,
        bannerId: flyer.bannerId,
        bannerName: flyer.bannerName,
        name: raw.name.trim(),
        brand: raw.brand || null,
        category,
        price: parsedPrice.unitPrice,
        bundlePrice: parsedPrice.bundlePrice,
        bundleQty: parsedPrice.bundleQty,
        unit: parsedPrice.unit,
        displayPrice: parsedPrice.displayPrice,
        unitPriceLabel: unitPriceLabelFor(raw.name, parsedPrice.unitPrice, parsedPrice.unit, parsedPrice.postText),
        originalPrice: raw.original_price || null,
        discountPercent: raw.discount || null,
        saleStory: raw.sale_story || null,
        imageUrl: normalizeImageUrl(raw.cutout_image_url || raw.clean_image_url),
        validFrom: raw.valid_from || flyer.validFrom,
        validTo: raw.valid_to || flyer.validTo,
        source: 'flipp_flyer',
      });
    }
  }

  // Sort by discount / fresh food relevance
  const categoryOrder = { fruits: 0, legumes: 1, viandes: 2, laitier: 3, epicerie: 4 };
  allItems.sort((a, b) => {
    const cDiff = (categoryOrder[a.category] ?? 9) - (categoryOrder[b.category] ?? 9);
    if (cDiff !== 0) return cDiff;
    const dDiff = (b.discountPercent || 0) - (a.discountPercent || 0);
    if (dDiff !== 0) return dDiff;
    return a.price - b.price;
  });

  const data = {
    postalCode: pc,
    fetchedAt: new Date().toISOString(),
    source: 'Flipp (données en direct)',
    flyers: activeFlyers.map(({ _isPrimary, ...rest }) => rest),
    items: allItems,
    stats: {
      totalFlyers: activeFlyers.length,
      totalItems: allItems.length,
      byCategory: {
        fruits: allItems.filter((i) => i.category === 'fruits').length,
        legumes: allItems.filter((i) => i.category === 'legumes').length,
        viandes: allItems.filter((i) => i.category === 'viandes').length,
        laitier: allItems.filter((i) => i.category === 'laitier').length,
        epicerie: allItems.filter((i) => i.category === 'epicerie').length,
      },
    },
  };

  flyersCache.set(pc, { fetchedAt: Date.now(), data });
  return data;
}

/**
 * Recherche en direct sur Flipp pour un terme donné (ex: "poitrine de poulet", "fraises")
 * afin de trouver toutes les offres correspondantes par bannière.
 */
export async function searchFlippItems(postalCode, query) {
  const pc = sanitizePostalCode(postalCode);
  const q = String(query || '').trim();
  if (!q) return [];

  const cacheKey = `${pc}|${q.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.items;
  }

  const payload = await fetchJsonWithTimeout(
    `${FLIPP_BASE}/items/search?locale=fr-ca&postal_code=${encodeURIComponent(pc)}&q=${encodeURIComponent(q)}`,
    10000
  );

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  const items = [];
  const seen = new Set();

  for (const raw of rawItems) {
    if (raw.item_type && raw.item_type !== 'flyer') continue;
    const bannerId = normalizeBannerId(raw.merchant_name);
    if (!bannerId) continue;

    const parsedPrice = parseFlippPrice(raw);
    if (!parsedPrice) continue;

    const category = categorizeItem(raw.name, raw._L1, raw._L2);
    if (category === 'non_food') continue;

    const dedupeKey = `${bannerId}|${(raw.name || '').toLowerCase().trim()}|${parsedPrice.unitPrice}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    items.push({
      id: `${bannerId}-${raw.flyer_item_id || raw.id}`,
      flippId: raw.flyer_item_id || raw.id,
      flyerId: raw.flyer_id,
      bannerId,
      bannerName: GROCERY_BANNERS[bannerId].name,
      name: (raw.name || '').trim(),
      category,
      price: parsedPrice.unitPrice,
      bundlePrice: parsedPrice.bundlePrice,
      bundleQty: parsedPrice.bundleQty,
      unit: parsedPrice.unit,
      displayPrice: parsedPrice.displayPrice,
      unitPriceLabel: unitPriceLabelFor(raw.name, parsedPrice.unitPrice, parsedPrice.unit, parsedPrice.postText),
      originalPrice: raw.original_price || null,
      discountPercent:
        raw.original_price && raw.original_price > parsedPrice.unitPrice
          ? Math.round(((raw.original_price - parsedPrice.unitPrice) / raw.original_price) * 100)
          : null,
      saleStory: raw.sale_story || null,
      imageUrl: normalizeImageUrl(raw.clean_image_url || raw.clipping_image_url),
      merchantLogo: normalizeImageUrl(raw.merchant_logo),
      validFrom: raw.valid_from,
      validTo: raw.valid_to,
      score: raw.score || 0,
      source: 'flipp_search',
    });
  }

  searchCache.set(cacheKey, { fetchedAt: Date.now(), items });
  return items;
}

/**
 * Bannières qui publient leur circulaire en images sur Circulaires.com (non indexées dans Flipp).
 * `sname` = identifiant de la bannière sur Circulaires.com, `str` = identifiant de succursale (repli).
 */
export const IMAGE_FLYER_SOURCES = {
  epilys: { sname: 'marche-epilys', str: '4490037' },
  atlas: { sname: 'marche-atlas', str: '4491549' },
};

const imageFlyerCache = new Map();
const CIRC_UA = { 'User-Agent': 'Mozilla/5.0 (compatible; PanierMalinMTL/1.0)' };

/**
 * Récupère en direct les pages de la circulaire hebdomadaire d'une bannière publiée
 * en images sur Circulaires.com (Marché Épilys, Marché Atlas...).
 */
export async function getImageFlyerPages(bannerId, { forceRefresh = false } = {}) {
  const source = IMAGE_FLYER_SOURCES[bannerId];
  if (!source) throw new Error(`Aucune circulaire en images pour la bannière « ${bannerId} »`);

  const cached = imageFlyerCache.get(bannerId);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const { sname, str } = source;
  const storePageUrl = `https://www.circulaires.com/${sname}/`;
  const fallbackIndexUrl = `https://circulaires.com/b/flyers.do?ref=circulaires.com&n=g&sname=${sname}&region=&str=${str}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  const get = async (url) => {
    const res = await fetch(url, { signal: controller.signal, headers: CIRC_UA });
    if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`);
    return res.text();
  };

  try {
    // 1) La page de la bannière pointe vers la circulaire active (str à jour)
    let indexUrl = fallbackIndexUrl;
    try {
      const storeHtml = await get(storePageUrl);
      const link = storeHtml.match(/href="(https:\/\/circulaires\.com\/b\/flyers\.do[^"]+)"/i)?.[1];
      if (link) indexUrl = link.replace(/&amp;/g, '&');
    } catch {
      // on garde l'URL de repli
    }

    // 2) Index de la circulaire -> lien vers la visionneuse + dates
    const html1 = await get(indexUrl);
    const viewerHref = html1.match(/href="(\.\/\?[^"]+)"/)?.[1]?.replace(/&amp;/g, '&');
    let validText = html1.match(/class="fdate"[^>]*>([^<]+)</i)?.[1]?.replace(/\s+/g, ' ').trim() || null;

    // 3) Visionneuse -> images des pages
    const pages = [];
    let viewerUrl = storePageUrl;
    if (viewerHref) {
      viewerUrl = `https://circulaires.com/b/${viewerHref.replace(/^\.\//, '')}`;
      const html2 = await get(viewerUrl);
      const validMatch = html2.match(/class="valide"[^>]*>([^<]+)</i)?.[1]?.trim();
      if (validMatch) validText = validMatch;

      const imgRe = new RegExp(`<img[^>]+src="(\./${sname}/[^"]+)"`, 'gi');
      const seen = new Set();
      for (const m of html2.matchAll(imgRe)) {
        const abs = `https://circulaires.com/b/${m[1].replace(/^\.\//, '')}`;
        if (!seen.has(abs)) {
          seen.add(abs);
          pages.push(abs);
        }
      }
    }

    const data = {
      bannerId,
      bannerName: GROCERY_BANNERS[bannerId]?.name || bannerId,
      source: 'Circulaires.com (en direct)',
      viewerUrl,
      validText: validText || 'Circulaire de la semaine',
      pages,
      fetchedAt: new Date().toISOString(),
    };

    imageFlyerCache.set(bannerId, { fetchedAt: Date.now(), data });
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/** Compatibilité : ancienne fonction dédiée à Épilys. */
export function getEpilysFlyerPages(options) {
  return getImageFlyerPages('epilys', options);
}

// --- Détails d'articles Flipp (format et unité de prix) ---------------------------------
// Le détail d'un article donne `price_text` (« /lb ») et `description` (« 454 g », « 18 un. »),
// absents des circulaires complètes. On ne le demande que pour les offres utiles au panier.
const itemDetailCache = new Map(); // id -> { fetchedAt, data }
const DETAIL_TTL_MS = 12 * 60 * 60 * 1000;

async function fetchItemDetail(id) {
  const cached = itemDetailCache.get(id);
  if (cached && Date.now() - cached.fetchedAt < DETAIL_TTL_MS) return cached.data;
  try {
    const payload = await fetchJsonWithTimeout(`${FLIPP_BASE}/items/${encodeURIComponent(id)}?locale=fr-ca`, 6000);
    const it = payload.item || payload;
    const data = {
      priceText: it.price_text || it.post_price_text || null,
      description: it.description || null,
    };
    itemDetailCache.set(id, { fetchedAt: Date.now(), data });
    return data;
  } catch {
    return null; // sans détail, on se rabat sur le nom de l'offre
  }
}

/** Détails de plusieurs articles Flipp (8 requêtes en parallèle au maximum). */
export async function getFlippItemDetails(ids, { concurrency = 8 } = {}) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  const result = new Map();
  let next = 0;
  const worker = async () => {
    while (next < unique.length) {
      const id = unique[next++];
      const detail = await fetchItemDetail(id);
      if (detail) result.set(id, detail);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, unique.length) }, worker));
  return result;
}
