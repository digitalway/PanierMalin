import { categorizeItem } from '../data/catalogPresets.js';
import { parseMeasure, formatUnitPrice, formatAmount } from './unitPrice.js';

function normalizeText(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'de', 'du', 'des', 'le', 'la', 'les', 'au', 'aux', 'en', 'et', 'ou', 'avec', 'sans', 'pour', 'par', 'un', 'une',
]);

function tokenize(str = '') {
  return normalizeText(str)
    .split(' ')
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

// Mots qui introduisent une saveur ou un ingrédient : « croissant AU beurre », « nouilles AUX oeufs »
const FLAVOR_MARKERS = new Set(['au', 'aux', 'saveur', 'saveurs', 'gout', 'avec', 'garni', 'garnie']);

/** Le mot `token` n'apparaît dans `words` que comme saveur/ingrédient (après « au », « aux », « à la »...). */
function onlyAsFlavor(words, token) {
  const stem = token.length > 4 ? token.slice(0, -1) : token;
  const positions = words.map((w, i) => (w === token || w.startsWith(stem) ? i : -1)).filter((i) => i >= 0);
  if (!positions.length) return false;
  return positions.every((i) => {
    const prev = words[i - 1];
    const prev2 = words[i - 2];
    return FLAVOR_MARKERS.has(prev) || prev === 'a' || ((prev === 'la' || prev === 'l') && prev2 === 'a');
  });
}

// Expressions dont le premier mot change de sens : « beurre » ≠ « beurre d'arachide »
const COMPOUND_TERMS = [
  'beurre d arachide', 'beurre de noix', 'beurre d amande', 'lait de coco', 'lait d amande', 'lait d avoine',
  'lait de soya', 'pain de viande', 'creme glacee', 'creme sure', 'creme fouettee', 'fromage a la creme',
  'sucre a la creme', 'pommes de terre', 'pomme de terre', 'eau de javel', 'noix de coco', 'pate a tarte',
  'oeufs de paques', 'jus de tomate', 'sauce tomate', 'pate de tomate', 'beurre vegetal',
].map((t) => t.split(' '));

// Mots qui font de l'offre un AUTRE produit que l'article cherché (« lait » ≠ « lait au chocolat »,
// « beurre » ≠ « croissants tout beurre »), sauf si l'article cherché contient lui-même ce mot.
const DERIVED_PRODUCT_WORDS = [
  'chocolat', 'creme', 'cremeur', 'glacee', 'glace', 'poule', 'coco', 'gateau', 'croissant', 'muffin', 'biscuit',
  'tarte', 'pouding', 'frappe', 'aromatise', 'glacage', 'melange', 'sauce', 'soupe', 'bouillon', 'croustille',
  'barre', 'cereale', 'jus', 'nectar', 'confiture', 'yogourt', 'pizza', 'raviolis', 'dumpling', 'nouilles', 'sirop',
  'tisane', 'boisson', 'biere', 'vin', 'croquette', 'panee', 'pane', 'assaisonne', 'marine', 'fume', 'farci',
  'plateau', 'burger', 'pepite', 'saucisse', 'pain', 'beigne', 'compote', 'vinaigrette', 'trempette', 'tartinade',
  'evapore', 'condense',
].map((w) => w.normalize('NFD').replace(/[̀-ͯ]/g, ''));

function containsDerivedWord(offerWords, queryWords) {
  return DERIVED_PRODUCT_WORDS.some(
    (dw) =>
      !queryWords.some((qw) => qw.startsWith(dw) || dw.startsWith(qw)) &&
      offerWords.some((ow) => ow === dw || (dw.length >= 4 && ow.startsWith(dw)))
  );
}

function round2(n) {
  return Number((Number(n) || 0).toFixed(2));
}

/**
 * Évalue la pertinence d'une offre de circulaire par rapport à un article du panier.
 */
export function scoreOfferRelevance(basketItem, offer) {
  const queryTokens = tokenize(basketItem.query || basketItem.label);
  const offerNorm = normalizeText(offer.name);
  const offerTokens = tokenize(offer.name);

  if (!queryTokens.length || !offerTokens.length) return 0;

  let matchedTokens = 0;
  for (const qt of queryTokens) {
    const stem = qt.length > 4 ? qt.slice(0, -1) : qt; // tolère pluriel simple
    if (offerTokens.some((ot) => ot === qt || ot.startsWith(stem) || (ot.length >= 4 && qt.startsWith(ot)))) {
      matchedTokens++;
    }
  }

  // Tous les mots de l'article doivent être présents : « poitrine de poulet » ≠ « pilons de poulet »
  if (matchedTokens < queryTokens.length) return 0;

  let score = 100;

  const queryNorm = normalizeText(basketItem.query || basketItem.label);
  const queryWords = queryNorm.split(' ');
  const offerWords = offerNorm.split(' ');

  // « beurre » trouvé seulement dans « croissant AU beurre » : c'est une saveur, pas le produit
  if (queryTokens.some((qt) => onlyAsFlavor(offerWords, qt) && !onlyAsFlavor(queryWords, qt))) {
    score -= 100;
  }

  // « lait » ≠ « lait au chocolat », « beurre » ≠ « croissants tout beurre » (nom français seulement)
  const offerFrenchWords = normalizeText(String(offer.name || '').split('|')[0]).split(' ');
  if (containsDerivedWord(offerFrenchWords, queryWords)) {
    score -= 100;
  }

  // « beurre » ≠ « beurre d'arachide », « lait » ≠ « lait de coco », « pommes » ≠ « pommes de terre »
  for (const compound of COMPOUND_TERMS) {
    const phrase = compound.join(' ');
    if (offerNorm.includes(phrase) && !queryNorm.includes(phrase) && queryTokens.includes(compound[0])) {
      score -= 100;
      break;
    }
  }

  // Bonus si correspondance de phrase complète
  if (offerNorm.includes(normalizeText(basketItem.query || basketItem.label))) {
    score += 25;
  }

  // Bonus ou pénalité de catégorie
  const expectedCat = basketItem.category && basketItem.category !== 'all'
    ? basketItem.category
    : categorizeItem(basketItem.query || basketItem.label);

  if (expectedCat && expectedCat !== 'epicerie' && offer.category) {
    if (offer.category === expectedCat) {
      score += 20;
    } else if (expectedCat === 'fruits' || expectedCat === 'legumes') {
      // Éviter "yogourt aux fraises", "jus d'orange", "croustilles" quand on cherche le fruit/légume frais
      score -= 80;
    } else if (expectedCat === 'viandes' && offer.category === 'epicerie') {
      // Éviter "bouillon de poulet", "soupe au poulet", "nouilles au poulet"
      if (/\b(bouillon|soupe|nouille|ramen|sauce|chips|craquelin|chat|chien)\b/i.test(offerNorm)) {
        score -= 90;
      } else {
        score -= 35;
      }
    }
  }

  // Toujours pénaliser nourriture pour animaux ou articles non alimentaires
  if (/\b(chat|chien|animal|litiere|savon|shampoo|detergent)\b/i.test(offerNorm)) {
    score -= 100;
  }

  return score;
}

/**
 * Offres pertinentes (score ≥ 55) pour chaque article du panier, dans les bannières des magasins proches.
 * @returns {Map<string, object[]>} itemId -> offres (avec `relevance`)
 */
export function collectRelevantOffers(basketItems, stores, offersByItemId, catalogItems = []) {
  const storeBannerIds = new Set(stores.map((s) => s.bannerId));
  const result = new Map();
  for (const item of basketItems) {
    const seen = new Set();
    const relevant = [];
    for (const offer of [...(offersByItemId.get(item.id) || []), ...catalogItems]) {
      if (!storeBannerIds.has(offer.bannerId)) continue;
      const key = `${offer.bannerId}|${offer.flippId || offer.id || offer.name}|${offer.price}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // Si l'utilisateur a ajouté cet item précis de la circulaire, lui donner un score maximal
      const isExactSelected = item.selectedOfferId && offer.id === item.selectedOfferId;
      const relevance = isExactSelected ? 200 : scoreOfferRelevance(item, offer);
      if (relevance >= 55) relevant.push({ ...offer, relevance });
    }
    result.set(item.id, relevant);
  }
  return result;
}

function medianOf(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const DEFAULT_REFERENCE = { mass: 1, volume: 1, count: 1 }; // 1 kg, 1 L, 1 unité

/**
 * Construit la matrice des prix par article du panier et par bannière, au PRIX UNITAIRE.
 *
 * - Chaque offre est ramenée à un prix au kg, au litre ou à l'unité (selon son format).
 * - Les magasins sont comparés sur ce prix unitaire, jamais sur le prix du paquet.
 * - Pour additionner les articles avec l'essence, chaque article a une quantité de référence
 *   (le format le plus courant parmi les offres, ex. 454 g de beurre) ; `price` = coût de
 *   cette quantité au prix unitaire du magasin.
 * - Aucun prix inventé : un magasin sans spécial pour l'article n'a pas d'offre.
 *
 * @param {Map<string, {priceText, description}>} [options.itemDetails] détails Flipp par flippId
 */
export function buildBasketOffersMatrix(basketItems, stores, offersByItemId, catalogItems = [], options = {}) {
  const itemDetails = options.itemDetails || new Map();
  const relevantByItem = collectRelevantOffers(basketItems, stores, offersByItemId, catalogItems);

  return basketItems.map((item) => {
    const quantity = Math.max(1, Number(item.quantity) || 1);
    const queryTokens = tokenize(item.query || item.label);
    const itemCat = item.category && item.category !== 'all'
      ? item.category
      : categorizeItem(item.query || item.label);

    // 1. Mesurer chaque offre pertinente (format, prix unitaire)
    const measured = relevantByItem
      .get(item.id)
      .map((offer) => {
        const detail = offer.flippId ? itemDetails.get(String(offer.flippId)) : null;
        const measure = parseMeasure(
          { ...offer, priceText: detail?.priceText || offer.postText, description: detail?.description },
          { queryTokens }
        );
        return measure ? { ...offer, measure, detailDescription: detail?.description || null } : null;
      })
      .filter(Boolean);

    // 2. Dimension de comparaison de l'article : celle du plus grand nombre de bannières
    //    (à égalité : poids, puis volume, puis unités). Les offres d'une autre dimension ne se comparent pas.
    const bannersByDim = { mass: new Set(), volume: new Set(), count: new Set() };
    for (const o of measured) {
      if (o.measure.dimension !== 'count' || o.measure.sizeKnown) bannersByDim[o.measure.dimension].add(o.bannerId);
    }
    const dimension = ['mass', 'volume', 'count'].reduce((best, d) =>
      bannersByDim[d].size > bannersByDim[best].size ? d : best
    , 'mass');
    const anyKnown = bannersByDim[dimension].size > 0;
    const comparable = measured.filter((o) =>
      anyKnown
        ? o.measure.dimension === dimension && (dimension !== 'count' || o.measure.sizeKnown)
        : o.measure.dimension === 'count' // aucun format connu : prix à l'article
    );

    // 3. Quantité de référence : format médian des offres emballées, sinon 1 kg / 1 L / 1 unité
    const packSizes = comparable.filter((o) => o.measure.size).map((o) => o.measure.size);
    const referenceAmount = packSizes.length ? medianOf(packSizes) : DEFAULT_REFERENCE[dimension];

    // 4. Meilleure offre (prix unitaire le plus bas) par bannière
    const offersByBanner = {};
    for (const store of stores) {
      if (offersByBanner[store.bannerId]) continue;
      const best = comparable
        .filter((c) => c.bannerId === store.bannerId)
        .sort((a, b) => {
          const aHigh = a.relevance >= 100 ? 1 : 0;
          const bHigh = b.relevance >= 100 ? 1 : 0;
          if (aHigh !== bHigh) return bHigh - aHigh;
          return a.measure.perBase - b.measure.perBase;
        })[0];
      if (!best) continue;

      offersByBanner[store.bannerId] = {
        bannerId: store.bannerId,
        bannerName: store.bannerName,
        // Coût de la quantité de référence au prix unitaire de ce magasin (sert au calcul du trajet)
        price: round2(best.measure.perBase * referenceAmount),
        unitPrice: Number(best.measure.perBase.toFixed(4)),
        unitPriceLabel: formatUnitPrice(best.measure),
        unitPriceApprox: best.measure.approx,
        packageSize: best.measure.size ? formatAmount(best.measure.size, dimension) : null,
        soldByWeight: best.measure.soldByWeight,
        displayPrice: best.displayPrice,
        unit: best.unit,
        matchedName: best.name,
        imageUrl: best.imageUrl || null,
        originalPrice: best.originalPrice || null,
        discountPercent: best.discountPercent || null,
        validTo: best.validTo || null,
        isFlyerDeal: true,
        source: best.source,
      };
    }

    const allPrices = Object.values(offersByBanner).map((o) => o.price);
    const minPrice = allPrices.length ? Math.min(...allPrices) : null;
    const maxPrice = allPrices.length ? Math.max(...allPrices) : null;

    return {
      id: item.id,
      label: item.label,
      query: item.query || item.label,
      category: itemCat,
      quantity,
      offersByBanner,
      flyerDealsCount: Object.keys(offersByBanner).length,
      hasFlyerDeal: allPrices.length > 0,
      comparison: {
        dimension,
        referenceAmount,
        referenceLabel: formatAmount(referenceAmount, dimension),
        // Aucun format connu : comparaison au prix de l'article, faute de mieux
        byPackage: !anyKnown,
      },
      bestPrice: minPrice === null ? null : round2(minPrice),
      worstPrice: maxPrice === null ? null : round2(maxPrice),
      // Les « substitutions » comparaient des prix de paquets de produits différents : retirées
      alternatives: [],
    };
  });
}

/**
 * Résout exactement le problème du voyageur de commerce (TSP) pour une boucle
 * Départ (0) -> [storeIndices...] -> Départ (0).
 * Comme |storeIndices| <= 5, le calcul par permutations exactes prend < 0.1 ms.
 */
export function solveExactTSP(storeIndices, distancesKm, durationsMin) {
  if (storeIndices.length === 0) {
    return { orderedIndices: [], totalDistanceKm: 0, totalDrivingMin: 0 };
  }
  if (storeIndices.length === 1) {
    const idx = storeIndices[0];
    return {
      orderedIndices: [idx],
      totalDistanceKm: round2(distancesKm[0][idx] + distancesKm[idx][0]),
      totalDrivingMin: round2(durationsMin[0][idx] + durationsMin[idx][0]),
    };
  }

  let bestDistance = Infinity;
  let bestDuration = Infinity;
  let bestOrder = null;

  const used = Array(storeIndices.length).fill(false);
  const current = [];

  function permute(prevNode, accDist, accDur) {
    if (accDist >= bestDistance) return; // branch-and-bound pruning

    if (current.length === storeIndices.length) {
      const returnDist = accDist + distancesKm[prevNode][0];
      if (returnDist < bestDistance) {
        bestDistance = returnDist;
        bestDuration = accDur + durationsMin[prevNode][0];
        bestOrder = [...current];
      }
      return;
    }

    for (let i = 0; i < storeIndices.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      const nextNode = storeIndices[i];
      current.push(nextNode);
      permute(
        nextNode,
        accDist + distancesKm[prevNode][nextNode],
        accDur + durationsMin[prevNode][nextNode]
      );
      current.pop();
      used[i] = false;
    }
  }

  permute(0, 0, 0);

  return {
    orderedIndices: bestOrder || storeIndices,
    totalDistanceKm: round2(bestDistance),
    totalDrivingMin: round2(bestDuration),
  };
}

function generateCombinations(arr, k) {
  const result = [];
  function helper(start, combo) {
    if (combo.length === k) {
      result.push([...combo]);
      return;
    }
    for (let i = start; i <= arr.length - (k - combo.length); i++) {
      combo.push(arr[i]);
      helper(i + 1, combo);
      combo.pop();
    }
  }
  helper(0, []);
  return result;
}

/**
 * Moteur principal d'optimisation :
 * Compare TOUTES les combinaisons de 1, 2, 3, ..., maxStores magasins
 * en incluant le coût réel d'essence (trajet optimal TSP) et optionnellement la valeur du temps.
 * Détermine exactement s'il est rentable de diviser son panier ou d'acheter tout chez un seul magasin.
 */
/**
 * Choisit le meilleur trajet en se basant UNIQUEMENT sur les prix des circulaires.
 *
 * - Les articles du panier qui ne sont en spécial dans aucun magasin proche ne sont pas
 *   comptés : ils sont listés à part, sans prix (le client vérifie lui-même).
 * - Pour que les trajets soient comparables, ils doivent obtenir les mêmes articles :
 *   on évalue toutes les combinaisons de magasins, et on recommande, parmi celles qui
 *   obtiennent TOUS les spéciaux disponibles, celle dont le coût (circulaires + essence
 *   [+ temps]) est le plus bas. Les combinaisons qui manquent des spéciaux sont classées
 *   après, avec la liste de ce qu'elles manquent.
 */
export function optimizeShoppingPlan({
  enrichedBasket,
  stores,
  distancesKm,
  durationsMin,
  settings = {},
}) {
  const gasPricePerLitre = Math.max(0, Number(settings.gasPricePerLitre ?? 1.65));
  const consumptionPer100Km = Math.max(0, Number(settings.consumptionPer100Km ?? 8.5));
  const timeValuePerHour = Math.max(0, Number(settings.timeValuePerHour ?? 0));
  const extraStopMinutes = Math.max(0, Number(settings.extraStopMinutes ?? 12));
  const requestedMaxStores = Math.max(1, Number(settings.maxStores ?? 4));

  const settingsUsed = {
    gasPricePerLitre,
    consumptionPer100Km,
    timeValuePerHour,
    extraStopMinutes,
    maxStores: requestedMaxStores,
  };

  // Articles en spécial dans au moins un magasin proche, et articles sans aucun spécial
  const dealItems = enrichedBasket.filter((item) => Object.keys(item.offersByBanner || {}).length > 0);
  const noDealItems = enrichedBasket
    .filter((item) => Object.keys(item.offersByBanner || {}).length === 0)
    .map((item) => ({ id: item.id, label: item.label, quantity: item.quantity, category: item.category }));

  const emptyResult = (headline, explanation) => ({
    bestOverall: null,
    bestByStoreCount: {},
    topAlternatives: [],
    summary: {
      headline,
      explanation,
      dealItemsCount: dealItems.length,
      noDealItems,
      evaluatedCombinations: 0,
      settingsUsed,
    },
  });

  if (!dealItems.length || !stores.length) {
    return emptyResult(
      'Aucun article de votre panier n’est en circulaire cette semaine',
      'Aucun magasin proche n’a ces articles en spécial. Vérifiez leurs prix normaux directement en magasin ou sur le site des épiceries.'
    );
  }

  // Seuls les magasins qui ont au moins un spécial du panier peuvent faire partie d'un trajet utile
  const candidateNodes = stores
    .map((store, i) => ({ store, node: i + 1 }))
    .filter(({ store }) => dealItems.some((item) => item.offersByBanner[store.bannerId]))
    .map(({ node }) => node);

  // Pour chaque article, le meilleur spécial disponible autour (pour expliquer ce qu'un trajet manque)
  const bestDealAnywhere = new Map(
    dealItems.map((item) => {
      const best = Object.values(item.offersByBanner).sort((a, b) => a.price - b.price)[0];
      return [item.id, best];
    })
  );

  const evaluateSubset = (storeNodes) => {
    // Deux succursales de la même bannière ont les mêmes spéciaux : inutile de les combiner
    const banners = storeNodes.map((n) => stores[n - 1].bannerId);
    if (new Set(banners).size !== banners.length) return null;

    let groceryCost = 0;
    const itemsByStoreNode = new Map(storeNodes.map((n) => [n, []]));
    const missingDeals = [];

    for (const item of dealItems) {
      let bestChoice = null;
      for (const nodeIdx of storeNodes) {
        const store = stores[nodeIdx - 1];
        const offer = item.offersByBanner[store.bannerId];
        if (!offer) continue;
        if (!bestChoice || offer.price < bestChoice.offer.price - 0.001) {
          bestChoice = { nodeIdx, offer };
        }
      }

      if (!bestChoice) {
        const best = bestDealAnywhere.get(item.id);
        missingDeals.push({
          itemId: item.id,
          label: item.label,
          bestBannerName: best?.bannerName || null,
          bestDisplayPrice: best?.displayPrice || null,
        });
        continue;
      }

      const lineTotal = round2(bestChoice.offer.price * item.quantity);
      groceryCost += lineTotal;
      itemsByStoreNode.get(bestChoice.nodeIdx).push({
        itemId: item.id,
        label: item.label,
        category: item.category,
        quantity: item.quantity,
        unitPrice: bestChoice.offer.price,
        lineTotal,
        displayPrice: bestChoice.offer.displayPrice,
        unitPriceLabel: bestChoice.offer.unitPriceLabel,
        packageSize: bestChoice.offer.packageSize,
        referenceLabel: item.comparison?.referenceLabel || null,
        matchedName: bestChoice.offer.matchedName,
        imageUrl: bestChoice.offer.imageUrl,
        isFlyerDeal: true,
        validTo: bestChoice.offer.validTo,
      });
    }

    // Chaque magasin du trajet doit servir à au moins un article (sinon un trajet plus court fait pareil)
    if (storeNodes.some((n) => itemsByStoreNode.get(n).length === 0)) return null;

    const tsp = solveExactTSP(storeNodes, distancesKm, durationsMin);
    const fuelLitres = (tsp.totalDistanceKm * consumptionPer100Km) / 100;
    const fuelCost = round2(fuelLitres * gasPricePerLitre);
    const extraStopsOverheadMin = Math.max(0, storeNodes.length - 1) * extraStopMinutes;
    const totalTripMinutes = round2(tsp.totalDrivingMin + extraStopsOverheadMin);
    const timeCost = round2((totalTripMinutes / 60) * timeValuePerHour);
    const totalCost = round2(groceryCost + fuelCost + timeCost);

    const orderedStops = tsp.orderedIndices.map((nodeIdx, stopOrder) => {
      const store = stores[nodeIdx - 1];
      const stopItems = itemsByStoreNode.get(nodeIdx) || [];
      const prevNode = stopOrder === 0 ? 0 : tsp.orderedIndices[stopOrder - 1];
      return {
        order: stopOrder + 1,
        bannerId: store.bannerId,
        bannerName: store.bannerName,
        branchName: store.branchName,
        address: store.address,
        zone: store.zone,
        color: store.color,
        badgeBg: store.badgeBg,
        badgeText: store.badgeText,
        lat: store.lat,
        lng: store.lng,
        googleMapsUrl: store.googleMapsUrl || null,
        osmUrl: store.osmUrl || null,
        legDistanceKm: round2(distancesKm[prevNode][nodeIdx]),
        legDurationMin: round2(durationsMin[prevNode][nodeIdx]),
        itemCount: stopItems.length,
        subtotal: round2(stopItems.reduce((sum, it) => sum + it.lineTotal, 0)),
        items: stopItems,
      };
    });

    const lastNode = tsp.orderedIndices[tsp.orderedIndices.length - 1];
    const dealsObtained = dealItems.length - missingDeals.length;

    return {
      id: orderedStops.map((s) => `${s.bannerId}@${s.lat},${s.lng}`).join('+'),
      storeCount: orderedStops.length,
      storeNames: orderedStops.map((s) => s.bannerName),
      stops: orderedStops,
      returnLegKm: round2(distancesKm[lastNode][0]),
      returnLegMin: round2(durationsMin[lastNode][0]),
      groceryCost: round2(groceryCost),
      fuelCost,
      fuelLitres: round2(fuelLitres),
      timeCost,
      totalCost,
      totalDistanceKm: tsp.totalDistanceKm,
      drivingMinutes: tsp.totalDrivingMin,
      totalTripMinutes,
      dealsObtained,
      dealItemsCount: dealItems.length,
      missingDeals,
      isComplete: missingDeals.length === 0,
    };
  };

  // Ordre : d'abord les trajets qui obtiennent le plus de spéciaux, puis le coût le plus bas
  // (à moins de 0,15 $ près, le trajet avec le moins d'arrêts gagne)
  const compareScenarios = (a, b) => {
    if (a.missingDeals.length !== b.missingDeals.length) {
      return a.missingDeals.length - b.missingDeals.length;
    }
    const diff = a.totalCost - b.totalCost;
    if (Math.abs(diff) <= 0.15) return a.storeCount - b.storeCount || diff;
    return diff;
  };

  const allScenarios = [];
  const bestByStoreCount = {};
  const maxStoresToTest = Math.min(requestedMaxStores, candidateNodes.length);

  // Au-delà de 3 arrêts, le nombre de combinaisons explose : on garde alors les 12 magasins
  // les plus utiles (le plus de spéciaux du panier, puis les plus proches de la maison)
  const rankedNodes = [...candidateNodes].sort((a, b) => {
    const dealsA = dealItems.filter((it) => it.offersByBanner[stores[a - 1].bannerId]).length;
    const dealsB = dealItems.filter((it) => it.offersByBanner[stores[b - 1].bannerId]).length;
    return dealsB - dealsA || distancesKm[0][a] - distancesKm[0][b];
  });

  for (let k = 1; k <= maxStoresToTest; k++) {
    const pool = k >= 4 && rankedNodes.length > 12 ? rankedNodes.slice(0, 12) : candidateNodes;
    let bestForK = null;
    for (const combo of generateCombinations(pool, k)) {
      const scenario = evaluateSubset(combo);
      if (!scenario) continue;
      allScenarios.push(scenario);
      if (!bestForK || compareScenarios(scenario, bestForK) < 0) bestForK = scenario;
    }
    if (bestForK) bestByStoreCount[k] = bestForK;
  }

  allScenarios.sort(compareScenarios);
  const bestOverall = allScenarios[0] || null;
  if (!bestOverall) {
    return emptyResult('Aucun trajet trouvé', 'Aucune combinaison de magasins proches n’a pu être évaluée.');
  }

  const formatMissing = (missing) =>
    missing
      .map((m) => (m.bestBannerName ? `${m.label} (${m.bestBannerName} ${m.bestDisplayPrice})` : m.label))
      .join(', ');

  const annotateScenario = (sc) => {
    if (!sc) return sc;
    const extraCostVsBest = round2(sc.totalCost - bestOverall.totalCost);
    let verdict;
    let verdictReason;
    if (sc.id === bestOverall.id) {
      verdict = 'best';
      verdictReason = sc.isComplete
        ? `Le moins cher pour obtenir tous les spéciaux de votre panier (${sc.dealsObtained}/${sc.dealItemsCount}).`
        : `Le meilleur possible avec ${requestedMaxStores} magasin(s) maximum, mais il manque : ${formatMissing(sc.missingDeals)}.`;
    } else if (sc.missingDeals.length > bestOverall.missingDeals.length) {
      verdict = 'incomplete';
      verdictReason = `Il manque ${sc.missingDeals.length} spécial(aux) : ${formatMissing(sc.missingDeals)}.`;
    } else {
      verdict = 'more_expensive';
      verdictReason = `Mêmes spéciaux, mais ${extraCostVsBest.toFixed(2)} $ de plus que le meilleur trajet (circulaires + essence).`;
    }
    return { ...sc, comparison: { verdict, verdictReason, extraCostVsBest } };
  };

  const annotatedAll = allScenarios.map(annotateScenario);
  const annotatedByStoreCount = {};
  for (const [k, sc] of Object.entries(bestByStoreCount)) {
    annotatedByStoreCount[k] = annotateScenario(sc);
  }

  const topAlternatives = [];
  const seenIds = new Set();
  const pushUnique = (sc) => {
    if (!sc || seenIds.has(sc.id)) return;
    seenIds.add(sc.id);
    topAlternatives.push(sc);
  };
  pushUnique(annotatedAll[0]);
  for (const k of Object.keys(annotatedByStoreCount).sort((a, b) => Number(a) - Number(b))) {
    pushUnique(annotatedByStoreCount[k]);
  }
  for (const sc of annotatedAll) {
    if (topAlternatives.length >= 8) break;
    pushUnique(sc);
  }

  const best = annotatedAll[0];
  const stopsText =
    best.storeCount === 1 ? `chez ${best.storeNames[0]}` : `en ${best.storeCount} arrêts : ${best.storeNames.join(' → ')}`;
  const headline =
    best.storeCount === 1
      ? `Meilleur trajet : tout chez ${best.storeNames[0]}`
      : `Meilleur trajet : ${best.storeNames.join(' + ')}`;
  let explanation =
    `${best.dealsObtained} article(s) en spécial ${stopsText}, pour ${best.groceryCost.toFixed(2)} $ ` +
    `+ ${best.fuelCost.toFixed(2)} $ d’essence (${best.totalDistanceKm.toFixed(1)} km aller-retour). ` +
    `${allScenarios.length} combinaisons de magasins comparées.`;
  if (!best.isComplete) {
    explanation += ` Avec ${requestedMaxStores} magasin(s) maximum, impossible d’obtenir tous les spéciaux : il manque ${formatMissing(best.missingDeals)}.`;
  }
  if (noDealItems.length) {
    explanation += ` ${noDealItems.length} article(s) sans spécial cette semaine ne sont pas comptés.`;
  }

  return {
    bestOverall: best,
    bestByStoreCount: annotatedByStoreCount,
    topAlternatives,
    summary: {
      headline,
      explanation,
      dealItemsCount: dealItems.length,
      noDealItems,
      evaluatedCombinations: allScenarios.length,
      settingsUsed,
    },
  };
}
