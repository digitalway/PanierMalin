import { GROCERY_BANNERS, normalizeBannerId } from '../data/montrealStores.js';
import { categorizeItem } from '../data/catalogPresets.js';

const FLIPP_BASE = 'https://backflipp.wishabi.com/flipp';
const CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes

const flyersCache = new Map();
const searchCache = new Map();
let epilysFlyerCache = null;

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
 * Récupère en direct les pages de la circulaire hebdomadaire de Marché Épilys
 * depuis Circulaires.com (Épilys publie sa circulaire en images chaque semaine).
 */
export async function getEpilysFlyerPages({ forceRefresh = false } = {}) {
  if (!forceRefresh && epilysFlyerCache && Date.now() - epilysFlyerCache.fetchedAt < CACHE_TTL_MS) {
    return epilysFlyerCache.data;
  }

  const indexUrl =
    'https://circulaires.com/b/flyers.do?ref=circulaires.com&n=&sname=marche-epilys&region=&str=4490037';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const res1 = await fetch(indexUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PanierMalinMTL/1.0)' },
    });
    if (!res1.ok) throw new Error(`HTTP ${res1.status}`);
    const html1 = await res1.text();

    const viewerHref = html1.match(/href="(\.\/\?[^"]+)"/)?.[1];
    const dateRange = html1.match(/class="fdate"[^>]*>([^<]+)</i)?.[1]?.trim() || null;

    let pages = [];
    let validText = dateRange;
    let viewerUrl = indexUrl;

    if (viewerHref) {
      viewerUrl = `https://circulaires.com/b/${viewerHref.replace(/^\.\//, '')}`;
      const res2 = await fetch(viewerUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PanierMalinMTL/1.0)' },
      });
      if (res2.ok) {
        const html2 = await res2.text();
        const validMatch = html2.match(/class="valide"[^>]*>([^<]+)</i)?.[1]?.trim();
        if (validMatch) validText = validMatch;

        const imgMatches = [...html2.matchAll(/<img[^>]+src="(\.\/marche-epilys\/[^"]+)"/gi)];
        const seen = new Set();
        for (const m of imgMatches) {
          const rel = m[1].replace(/^\.\//, '');
          const abs = `https://circulaires.com/b/${rel}`;
          if (!seen.has(abs)) {
            seen.add(abs);
            pages.push(abs);
          }
        }
      }
    }

    const data = {
      bannerId: 'epilys',
      bannerName: 'Marché Épilys',
      source: 'Circulaires.com (en direct)',
      viewerUrl,
      validText: validText || 'Circulaire de la semaine',
      pages,
      fetchedAt: new Date().toISOString(),
    };

    epilysFlyerCache = { fetchedAt: Date.now(), data };
    return data;
  } finally {
    clearTimeout(timer);
  }
}
