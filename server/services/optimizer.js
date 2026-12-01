import { categorizeItem, QUICK_STAPLES } from '../data/catalogPresets.js';

function normalizeText(str = '') {
  return String(str)
    .toLowerCase()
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

function median(numbers) {
  if (!numbers.length) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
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

  if (matchedTokens === 0) return 0;

  let score = (matchedTokens / queryTokens.length) * 100;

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
 * Construit la matrice des prix par article du panier et par bannière.
 * Inclut les offres réelles de circulaire + prix régulier estimé transparent si absent de la circulaire.
 */
export function buildBasketOffersMatrix(basketItems, stores, offersByItemId, catalogItems = []) {
  const storeBannerIds = new Set(stores.map((s) => s.bannerId));

  return basketItems.map((item) => {
    const quantity = Math.max(1, Number(item.quantity) || 1);
    const rawCandidates = [
      ...(offersByItemId.get(item.id) || []),
      ...catalogItems,
    ];

    // Dédupliquer et scorer
    const seen = new Set();
    const scoredCandidates = [];

    for (const offer of rawCandidates) {
      if (!storeBannerIds.has(offer.bannerId)) continue;
      const key = `${offer.bannerId}|${offer.id || offer.name}|${offer.price}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // Si l'utilisateur a ajouté cet item précis de la circulaire, lui donner un score maximal
      const isExactSelected = item.selectedOfferId && offer.id === item.selectedOfferId;
      const relevance = isExactSelected ? 200 : scoreOfferRelevance(item, offer);

      if (relevance >= 55) {
        scoredCandidates.push({ ...offer, relevance });
      }
    }

    // Garder la meilleure offre (moins chère parmi les pertinentes) pour chaque bannière
    const offersByBanner = {};
    const flyerPrices = [];
    const originalPrices = [];

    for (const store of stores) {
      const bannerMatches = scoredCandidates
        .filter((c) => c.bannerId === store.bannerId)
        .sort((a, b) => {
          // Privilégier très forte pertinence puis prix bas
          const aHigh = a.relevance >= 100 ? 1 : 0;
          const bHigh = b.relevance >= 100 ? 1 : 0;
          if (aHigh !== bHigh) return bHigh - aHigh;
          return a.price - b.price;
        });

      if (bannerMatches.length > 0) {
        const best = bannerMatches[0];
        offersByBanner[store.bannerId] = {
          bannerId: store.bannerId,
          bannerName: store.bannerName,
          price: round2(best.price),
          displayPrice: best.displayPrice,
          unit: best.unit,
          matchedName: best.name,
          imageUrl: best.imageUrl || null,
          originalPrice: best.originalPrice || null,
          discountPercent: best.discountPercent || null,
          validTo: best.validTo || null,
          isFlyerDeal: true,
          isEstimatedRegular: false,
          source: best.source,
        };
        flyerPrices.push(best.price);
        if (best.originalPrice && best.originalPrice > best.price) {
          originalPrices.push(best.originalPrice);
        }
      }
    }

    // Estimer le prix régulier de base pour les magasins qui n'ont PAS cet article en circulaire cette semaine
    const stapleMatch = QUICK_STAPLES.find(
      (s) => normalizeText(s.query) === normalizeText(item.query || item.label)
    );

    let baseRegularPrice;
    if (item.customRegularPrice && Number(item.customRegularPrice) > 0) {
      baseRegularPrice = Number(item.customRegularPrice);
    } else if (originalPrices.length > 0) {
      baseRegularPrice = median(originalPrices);
    } else if (flyerPrices.length > 0) {
      // Un rabais circulaire typique au Québec est de ~25-35% sous le prix régulier
      baseRegularPrice = median(flyerPrices) * 1.38;
    } else if (stapleMatch) {
      baseRegularPrice = stapleMatch.fallbackRegularPrice;
    } else {
      baseRegularPrice = 5.99;
    }

    for (const store of stores) {
      if (!offersByBanner[store.bannerId]) {
        const factor = store.regularPriceFactor || 1.0;
        const estimated = round2(Math.max(0.99, baseRegularPrice * factor));
        offersByBanner[store.bannerId] = {
          bannerId: store.bannerId,
          bannerName: store.bannerName,
          price: estimated,
          displayPrice: `~${estimated.toFixed(2)} $`,
          unit: 'est.',
          matchedName: `${item.label} (prix régulier estimé)`,
          imageUrl: null,
          originalPrice: null,
          discountPercent: null,
          validTo: null,
          isFlyerDeal: false,
          isEstimatedRegular: true,
          source: 'estimated_regular',
        };
      }
    }

    // Trouver des alternatives moins chères dans la même catégorie (ex: une autre coupe de viande ou fruit en gros spécial)
    const itemCat = item.category && item.category !== 'all'
      ? item.category
      : categorizeItem(item.query || item.label);

    const bestFlyerPrice = flyerPrices.length > 0 ? Math.min(...flyerPrices) : baseRegularPrice;
    const categoryAlternatives = catalogItems
      .filter(
        (c) =>
          storeBannerIds.has(c.bannerId) &&
          c.category === itemCat &&
          c.price < bestFlyerPrice * 0.92 &&
          scoreOfferRelevance(item, c) < 55
      )
      .sort((a, b) => a.price - b.price)
      .slice(0, 3)
      .map((alt) => ({
        id: alt.id,
        name: alt.name,
        bannerId: alt.bannerId,
        bannerName: alt.bannerName,
        price: round2(alt.price),
        displayPrice: alt.displayPrice,
        imageUrl: alt.imageUrl,
        savingsPerUnit: round2(bestFlyerPrice - alt.price),
      }));

    const allPrices = Object.values(offersByBanner).map((o) => o.price);
    const minPrice = Math.min(...allPrices);
    const maxPrice = Math.max(...allPrices);

    return {
      id: item.id,
      label: item.label,
      query: item.query || item.label,
      category: itemCat,
      quantity,
      offersByBanner,
      flyerDealsCount: flyerPrices.length,
      bestPrice: round2(minPrice),
      worstPrice: round2(maxPrice),
      estimatedRegularPrice: round2(baseRegularPrice),
      alternatives: categoryAlternatives,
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
  const requestedMaxStores = Number(settings.maxStores ?? 4);
  const maxStoresToTest = Math.min(
    Math.max(1, requestedMaxStores),
    stores.length,
    stores.length <= 9 ? 5 : 4
  );

  if (!enrichedBasket.length || !stores.length) {
    return {
      bestOverall: null,
      bestByStoreCount: {},
      topAlternatives: [],
      summary: null,
    };
  }

  // Indices de magasins dans la matrice de distances (1..N, car 0 = domicile)
  const allStoreNodes = stores.map((_, i) => i + 1);

  const evaluateSubset = (storeNodes) => {
    const selectedStores = storeNodes.map((nodeIdx) => ({
      nodeIdx,
      store: stores[nodeIdx - 1],
    }));

    // Assigner chaque article du panier au magasin le moins cher dans ce sous-ensemble
    let groceryCost = 0;
    let flyerDealsUsed = 0;
    const itemsByStoreNode = new Map(storeNodes.map((n) => [n, []]));

    for (const item of enrichedBasket) {
      let bestChoice = null;

      for (const { nodeIdx, store } of selectedStores) {
        const offer = item.offersByBanner[store.bannerId];
        if (!offer) continue;

        if (
          !bestChoice ||
          offer.price < bestChoice.offer.price - 0.001 ||
          (Math.abs(offer.price - bestChoice.offer.price) <= 0.001 &&
            offer.isFlyerDeal &&
            !bestChoice.offer.isFlyerDeal)
        ) {
          bestChoice = { nodeIdx, store, offer };
        }
      }

      if (!bestChoice) continue;

      const lineTotal = round2(bestChoice.offer.price * item.quantity);
      groceryCost += lineTotal;
      if (bestChoice.offer.isFlyerDeal) flyerDealsUsed++;

      itemsByStoreNode.get(bestChoice.nodeIdx).push({
        itemId: item.id,
        label: item.label,
        category: item.category,
        quantity: item.quantity,
        unitPrice: bestChoice.offer.price,
        lineTotal,
        displayPrice: bestChoice.offer.displayPrice,
        matchedName: bestChoice.offer.matchedName,
        imageUrl: bestChoice.offer.imageUrl,
        isFlyerDeal: bestChoice.offer.isFlyerDeal,
        isEstimatedRegular: bestChoice.offer.isEstimatedRegular,
        validTo: bestChoice.offer.validTo,
      });
    }

    // Vérifier que chaque magasin du sous-ensemble fournit au moins 1 article
    // (sinon un sous-ensemble plus petit fait exactement le même panier pour moins d'essence !)
    const activeNodes = storeNodes.filter((n) => (itemsByStoreNode.get(n) || []).length > 0);
    if (activeNodes.length !== storeNodes.length) {
      return null;
    }

    // Calcul du trajet optimal (TSP) : Domicile -> Magasins dans le meilleur ordre -> Domicile
    const tsp = solveExactTSP(activeNodes, distancesKm, durationsMin);
    const fuelLitres = (tsp.totalDistanceKm * consumptionPer100Km) / 100;
    const fuelCost = round2(fuelLitres * gasPricePerLitre);

    // Temps total = temps de conduite + temps d'arrêt supplémentaire (1er magasin = de base, arrêts suivants = +extraStopMinutes)
    const extraStopsOverheadMin = Math.max(0, activeNodes.length - 1) * extraStopMinutes;
    const totalTripMinutes = round2(tsp.totalDrivingMin + extraStopsOverheadMin);
    const timeCost = round2((totalTripMinutes / 60) * timeValuePerHour);

    const totalCost = round2(groceryCost + fuelCost + timeCost);

    const orderedStops = tsp.orderedIndices.map((nodeIdx, stopOrder) => {
      const store = stores[nodeIdx - 1];
      const stopItems = itemsByStoreNode.get(nodeIdx) || [];
      const subtotal = round2(stopItems.reduce((sum, it) => sum + it.lineTotal, 0));

      // Distance de la jambe précédente vers cet arrêt
      const prevNode = stopOrder === 0 ? 0 : tsp.orderedIndices[stopOrder - 1];
      const legDistanceKm = round2(distancesKm[prevNode][nodeIdx]);
      const legDurationMin = round2(durationsMin[prevNode][nodeIdx]);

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
        legDistanceKm,
        legDurationMin,
        itemCount: stopItems.length,
        subtotal,
        items: stopItems,
      };
    });

    const lastNode = tsp.orderedIndices[tsp.orderedIndices.length - 1];
    const returnLegKm = round2(distancesKm[lastNode][0]);
    const returnLegMin = round2(durationsMin[lastNode][0]);

    return {
      id: orderedStops.map((s) => s.bannerId).join('+'),
      storeCount: orderedStops.length,
      storeNames: orderedStops.map((s) => s.bannerName),
      stops: orderedStops,
      returnLegKm,
      returnLegMin,
      groceryCost: round2(groceryCost),
      fuelCost,
      fuelLitres: round2(fuelLitres),
      timeCost,
      totalCost,
      totalDistanceKm: tsp.totalDistanceKm,
      drivingMinutes: tsp.totalDrivingMin,
      totalTripMinutes,
      flyerDealsUsed,
      totalBasketItems: enrichedBasket.length,
    };
  };

  // Pour limiter l'explosion combinatoire si N > 10 et k >= 4, on présélectionne les meilleures bannières
  // tout en évaluant 100% des combinaisons pour k = 1, 2, 3.
  const allScenarios = [];
  const bestByStoreCount = {};

  // Classer les magasins par coût en 1 seul magasin pour éventuel préfiltrage à k >= 4
  const singleStoreScenarios = [];
  for (const node of allStoreNodes) {
    const res = evaluateSubset([node]);
    if (res) {
      singleStoreScenarios.push({ node, scenario: res });
      allScenarios.push(res);
    }
  }
  singleStoreScenarios.sort((a, b) => a.scenario.totalCost - b.scenario.totalCost);

  if (singleStoreScenarios.length > 0) {
    bestByStoreCount[1] = singleStoreScenarios[0].scenario;
  }

  for (let k = 2; k <= maxStoresToTest; k++) {
    const candidateNodes =
      k >= 4 && allStoreNodes.length > 10
        ? singleStoreScenarios.slice(0, 10).map((s) => s.node)
        : allStoreNodes;

    const combos = generateCombinations(candidateNodes, k);
    let bestForK = null;

    for (const combo of combos) {
      const scenario = evaluateSubset(combo);
      if (!scenario) continue;
      allScenarios.push(scenario);

      if (!bestForK || scenario.totalCost < bestForK.totalCost) {
        bestForK = scenario;
      }
    }

    if (bestForK) {
      bestByStoreCount[k] = bestForK;
    }
  }

  // Trier tous les scénarios par coût total réel croissant (tie-break : moins de magasins)
  allScenarios.sort((a, b) => {
    const diff = a.totalCost - b.totalCost;
    if (Math.abs(diff) <= 0.15) {
      return a.storeCount - b.storeCount || diff;
    }
    return diff;
  });

  const bestSingle = bestByStoreCount[1] || allScenarios.find((s) => s.storeCount === 1);
  const worstSingle = singleStoreScenarios.length
    ? singleStoreScenarios[singleStoreScenarios.length - 1].scenario
    : bestSingle;

  const regularPriceBaseline = round2(
    enrichedBasket.reduce((sum, item) => sum + item.estimatedRegularPrice * item.quantity, 0)
  );

  // Enrichir chaque scénario avec son verdict de rentabilité vs 1 seul magasin
  const annotateScenario = (sc) => {
    if (!sc || !bestSingle) return sc;
    const grocerySavingsVsSingle = round2(bestSingle.groceryCost - sc.groceryCost);
    const extraFuelVsSingle = round2(sc.fuelCost - bestSingle.fuelCost);
    const extraTimeCostVsSingle = round2(sc.timeCost - bestSingle.timeCost);
    const extraDistanceKmVsSingle = round2(sc.totalDistanceKm - bestSingle.totalDistanceKm);
    const netSavingsVsSingle = round2(bestSingle.totalCost - sc.totalCost);
    const savingsVsRegular = round2(Math.max(0, regularPriceBaseline - sc.groceryCost));

    let verdict;
    let verdictReason;

    if (sc.storeCount === 1) {
      if (sc.id === bestSingle.id) {
        verdict = 'baseline';
        verdictReason = 'Meilleur choix en un seul arrêt (référence).';
      } else {
        verdict = 'worse';
        verdictReason = `Coûte ${Math.abs(netSavingsVsSingle).toFixed(2)} $ de plus que ${bestSingle.storeNames[0]}.`;
      }
    } else if (netSavingsVsSingle > 0.25) {
      verdict = 'profitable';
      verdictReason = `Rentable : +${grocerySavingsVsSingle.toFixed(2)} $ d'économie en épicerie contre ${extraFuelVsSingle >= 0 ? '+' : ''}${extraFuelVsSingle.toFixed(2)} $ d'essence → gain net de ${netSavingsVsSingle.toFixed(2)} $.`;
    } else if (netSavingsVsSingle >= -0.25) {
      verdict = 'neutral';
      verdictReason = `Quasi équivalent à 1 seul magasin (${netSavingsVsSingle >= 0 ? '+' : ''}${netSavingsVsSingle.toFixed(2)} $) — pas vraiment utile de faire un arrêt supplémentaire.`;
    } else {
      verdict = 'not_profitable';
      verdictReason = `Non rentable : l'essence et le détour annulent le rabais (perte nette de ${Math.abs(netSavingsVsSingle).toFixed(2)} $ par rapport à ${bestSingle.storeNames[0]}).`;
    }

    return {
      ...sc,
      comparisonVsSingle: {
        referenceStore: bestSingle.storeNames[0],
        grocerySavingsVsSingle,
        extraFuelVsSingle,
        extraTimeCostVsSingle,
        extraDistanceKmVsSingle,
        netSavingsVsSingle,
        savingsVsRegular,
        verdict,
        verdictReason,
      },
    };
  };

  const annotatedByStoreCount = {};
  for (const [k, sc] of Object.entries(bestByStoreCount)) {
    annotatedByStoreCount[k] = annotateScenario(sc);
  }

  const annotatedAll = allScenarios.map(annotateScenario);
  const bestOverall = annotatedAll[0] || null;

  // Sélectionner un top diversifié d'alternatives (le meilleur global + meilleur par nombre de magasins + autres bons choix)
  const topAlternatives = [];
  const seenIds = new Set();

  const pushUnique = (sc) => {
    if (!sc || seenIds.has(sc.id)) return;
    seenIds.add(sc.id);
    topAlternatives.push(sc);
  };

  pushUnique(bestOverall);
  for (const k of Object.keys(annotatedByStoreCount).sort((a, b) => Number(a) - Number(b))) {
    pushUnique(annotatedByStoreCount[k]);
  }
  for (const sc of annotatedAll) {
    if (topAlternatives.length >= 8) break;
    pushUnique(sc);
  }

  // Générer le résumé décisionnel clair en français
  let headline = '';
  let explanation = '';

  if (bestOverall && bestSingle) {
    if (bestOverall.storeCount === 1) {
      const best2 = annotatedByStoreCount[2];
      headline = `Achetez tout chez ${bestOverall.storeNames[0]} (1 seul magasin)`;
      if (best2) {
        explanation =
          `Faire un seul arrêt chez ${bestOverall.storeNames[0]} est le choix le plus rentable (${bestOverall.totalCost.toFixed(2)} $ tout inclus). ` +
          `Diviser votre panier en 2 magasins (${best2.storeNames.join(' + ')}) ne ferait économiser que ${best2.comparisonVsSingle.grocerySavingsVsSingle.toFixed(2)} $ en épicerie ` +
          `pour ${best2.comparisonVsSingle.extraFuelVsSingle.toFixed(2)} $ d'essence supplémentaire.`;
      } else {
        explanation = `Un seul arrêt chez ${bestOverall.storeNames[0]} minimise votre coût total (${bestOverall.totalCost.toFixed(2)} $, essence incluse).`;
      }
    } else {
      const cmp = bestOverall.comparisonVsSingle;
      headline = `Optez pour ${bestOverall.storeCount} magasins : ${bestOverall.storeNames.join(' + ')}`;
      explanation =
        `Diviser votre panier en ${bestOverall.storeCount} arrêts est rentable ! ` +
        `Vous économisez ${cmp.grocerySavingsVsSingle.toFixed(2)} $ sur vos courses pour ${cmp.extraFuelVsSingle >= 0 ? '+' : ''}${cmp.extraFuelVsSingle.toFixed(2)} $ d'essence ` +
        `(${bestOverall.totalDistanceKm.toFixed(1)} km aller-retour), soit un gain net réel de ${cmp.netSavingsVsSingle.toFixed(2)} $ ` +
        `par rapport au meilleur choix en un seul magasin (${bestSingle.storeNames[0]}).`;
    }
  }

  return {
    bestOverall,
    bestByStoreCount: annotatedByStoreCount,
    topAlternatives,
    allSingleStores: singleStoreScenarios.map((s) => annotateScenario(s.scenario)),
    summary: {
      headline,
      explanation,
      regularPriceBaseline,
      savingsVsWorstSingle:
        bestOverall && worstSingle ? round2(Math.max(0, worstSingle.totalCost - bestOverall.totalCost)) : 0,
      worstSingleStoreName: worstSingle?.storeNames?.[0] || null,
      worstSingleTotalCost: worstSingle?.totalCost || null,
      evaluatedCombinations: allScenarios.length,
      settingsUsed: {
        gasPricePerLitre,
        consumptionPer100Km,
        timeValuePerHour,
        extraStopMinutes,
        maxStores: maxStoresToTest,
      },
    },
  };
}
