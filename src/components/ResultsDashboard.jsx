import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Fuel,
  ShoppingBag,
  Navigation,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ArrowRight,
  MapPin,
  Clock,
  Sparkles,
  Repeat,
  ChevronLeft,
  Info,
  ExternalLink,
  Share2,
  Check,
} from 'lucide-react';
import RouteMap from './RouteMap.jsx';
import { api } from '../api/client.js';
import {
  buildGoogleMapsRouteUrl,
  buildShareableItineraryText,
  copyTextToClipboard,
} from '../utils/shareRoute.js';

function VerdictBadge({ scenario, isChampion }) {
  if (isChampion) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
        <Trophy className="h-3 w-3" />
        MEILLEUR CHOIX
      </span>
    );
  }
  const cmp = scenario?.comparison;
  if (!cmp) return null;
  if (cmp.verdict === 'incomplete') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
        <MinusCircle className="h-3 w-3" />
        {scenario.missingDeals.length} spécial(aux) manqué(s)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
      <XCircle className="h-3 w-3" />+{cmp.extraCostVsBest.toFixed(2)} $
    </span>
  );
}

function NoDealItemsBox({ items }) {
  if (!items?.length) return null;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
        <Info className="h-4 w-4 text-slate-400" />
        Sans spécial cette semaine ({items.length})
      </h3>
      <p className="mt-0.5 text-xs text-slate-500">
        Aucun magasin proche n’a ces articles en circulaire. Ils ne sont pas comptés dans le trajet ni dans les
        totaux : vérifiez leur prix en magasin ou sur le site de l’épicerie.
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {items.map((it) => (
          <span key={it.id} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            {it.quantity > 1 ? `${it.quantity}× ` : ''}
            {it.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function ResultsDashboard({
  result,
  onBackToShop,
  onReplaceWithAlternative,
}) {
  const { origin, optimization, enrichedBasket, storesEvaluated, routingSource, bestRouteGeometry } = result;
  const { bestOverall, bestByStoreCount, topAlternatives, summary } = optimization;

  const [selectedScenario, setSelectedScenario] = useState(bestOverall);
  const [routeCache, setRouteCache] = useState(() =>
    bestOverall && bestRouteGeometry ? { [bestOverall.id]: bestRouteGeometry } : {}
  );
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [heroShared, setHeroShared] = useState(false);

  useEffect(() => {
    setSelectedScenario(bestOverall);
    setRouteCache(bestOverall && bestRouteGeometry ? { [bestOverall.id]: bestRouteGeometry } : {});
  }, [result, bestOverall, bestRouteGeometry]);

  const handleSelectScenario = async (scenario) => {
    setSelectedScenario(scenario);
    if (!scenario || routeCache[scenario.id]) return;

    setLoadingRoute(true);
    try {
      const res = await api.getRoute(
        { lat: origin.lat, lng: origin.lng },
        scenario.stops.map((st) => ({ lat: st.lat, lng: st.lng }))
      );
      if (res.geometry) {
        setRouteCache((prev) => ({ ...prev, [scenario.id]: res.geometry }));
      }
    } catch {
      // fallback polyline rendered automatically
    } finally {
      setLoadingRoute(false);
    }
  };

  if (!bestOverall) {
    return (
      <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-base font-semibold text-slate-800">{summary?.headline || 'Aucun résultat disponible.'}</p>
        {summary?.explanation && <p className="mt-1 text-sm text-slate-500">{summary.explanation}</p>}
        <button
          type="button"
          onClick={onBackToShop}
          className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Retour au panier
        </button>
      </div>
      <NoDealItemsBox items={summary?.noDealItems} />
      </div>
    );
  }

  const activeScenario = selectedScenario || bestOverall;
  const bestGoogleMapsUrl = buildGoogleMapsRouteUrl(origin, bestOverall.stops, { roundTrip: true });

  const handleHeroShare = async () => {
    if (!bestGoogleMapsUrl) return;
    const text = buildShareableItineraryText(origin, bestOverall, { roundTrip: true });
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Meilleur trajet PanierMalin MTL (${bestOverall.storeNames.join(' → ')})`,
          text,
          url: bestGoogleMapsUrl,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await copyTextToClipboard(text);
      setHeroShared(true);
      setTimeout(() => setHeroShared(false), 2400);
    } catch {}
  };
  const storeCounts = Object.keys(bestByStoreCount)
    .map(Number)
    .sort((a, b) => a - b);

  // Collecter les meilleures alternatives produits moins chères
  const allProductAlts = enrichedBasket
    .filter((item) => item.alternatives && item.alternatives.length > 0)
    .slice(0, 6);

  // Bannières principales à afficher dans le tableau comparatif (max 6 meilleures)
  // Une colonne par bannière : celles du meilleur trajet d'abord, puis celles qui ont le plus de spéciaux du panier
  const dealCountByBanner = (bannerId) =>
    enrichedBasket.filter((item) => item.offersByBanner[bannerId]).length;
  const tableStores = [];
  const tableBannerIds = new Set();
  for (const st of [
    ...bestOverall.stops.map((stop) => storesEvaluated.find((s) => s.bannerId === stop.bannerId)).filter(Boolean),
    ...[...storesEvaluated].sort((a, b) => dealCountByBanner(b.bannerId) - dealCountByBanner(a.bannerId)),
  ]) {
    if (tableStores.length >= 6 || tableBannerIds.has(st.bannerId)) continue;
    tableBannerIds.add(st.bannerId);
    tableStores.push(st);
  }

  return (
    <div className="space-y-6">
      {/* Barre retour + meta */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToShop}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ChevronLeft className="h-4 w-4" />
          Modifier mon panier ou l’adresse
        </button>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
            {summary.evaluatedCombinations} scénarios analysés
          </span>
          <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
            Distances : {routingSource === 'osrm' ? 'Routes réelles (OSRM)' : 'Estimation routière'}
          </span>
          <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-slate-200">
            Essence : {summary.settingsUsed.gasPricePerLitre.toFixed(2)} $/L ·{' '}
            {summary.settingsUsed.consumptionPer100Km} L/100km
          </span>
        </div>
      </div>

      {/* BANNIÈRE CHAMPION : LE MEILLEUR CHOIX */}
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 p-6 text-white shadow-xl shadow-emerald-900/15">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-50 backdrop-blur">
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              Meilleur trajet selon les circulaires (spéciaux + essence)
            </div>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {summary.headline}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-emerald-50/95">
              {summary.explanation}
            </p>
            <p className="mt-1.5 text-xs text-emerald-100/80">
              Les magasins sont comparés au prix unitaire ($/kg, $/L ou $/unité). Pour additionner les articles avec
              l’essence, chaque article est compté pour une quantité de référence (son format le plus courant).
            </p>
            {bestGoogleMapsUrl && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <a
                  href={bestGoogleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-emerald-800 shadow-sm transition hover:bg-emerald-50"
                >
                  <Navigation className="h-3.5 w-3.5 text-emerald-600" />
                  Ouvrir ce trajet dans Google Maps
                  <ExternalLink className="h-3 w-3 opacity-75" />
                </a>
                <button
                  type="button"
                  onClick={handleHeroShare}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/25"
                >
                  {heroShared ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-amber-300" />
                      Trajet + lien Maps copiés !
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3.5 w-3.5" />
                      Partager le trajet
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white/15 px-5 py-4 text-right backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-100">
              Spéciaux + essence
            </p>
            <p className="mt-1 text-4xl font-extrabold tracking-tight">
              {bestOverall.totalCost.toFixed(2)} $
            </p>
          </div>
        </div>

        {/* 4 KPI rapides */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur">
            <p className="flex items-center gap-1.5 text-xs text-emerald-100">
              <ShoppingBag className="h-3.5 w-3.5" />
              Articles en spécial
            </p>
            <p className="mt-1 text-xl font-extrabold">{bestOverall.groceryCost.toFixed(2)} $</p>
            <p className="text-[11px] text-emerald-100/80">
              {bestOverall.dealsObtained}/{bestOverall.dealItemsCount} spéciaux obtenus
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur">
            <p className="flex items-center gap-1.5 text-xs text-emerald-100">
              <Fuel className="h-3.5 w-3.5" />
              Coût d’essence
            </p>
            <p className="mt-1 text-xl font-extrabold">{bestOverall.fuelCost.toFixed(2)} $</p>
            <p className="text-[11px] text-emerald-100/80">
              {bestOverall.totalDistanceKm.toFixed(1)} km aller-retour ({bestOverall.fuelLitres.toFixed(2)} L)
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur">
            <p className="flex items-center gap-1.5 text-xs text-emerald-100">
              <Clock className="h-3.5 w-3.5" />
              Temps de conduite
            </p>
            <p className="mt-1 text-xl font-extrabold">
              ~{Math.round(bestOverall.drivingMinutes)} min
            </p>
            <p className="text-[11px] text-emerald-100/80">
              {bestOverall.storeCount} arrêt(s) optimisé(s)
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur">
            <p className="flex items-center gap-1.5 text-xs text-emerald-100">
              <Sparkles className="h-3.5 w-3.5" />
              Sans spécial
            </p>
            <p className="mt-1 text-xl font-extrabold">{summary.noDealItems.length} article(s)</p>
            <p className="text-[11px] text-emerald-100/80">prix à vérifier, non comptés</p>
          </div>
        </div>
      </div>

      <NoDealItemsBox items={summary.noDealItems} />

      {/* MEILLEUR TRAJET POUR 1, 2, 3, 4 MAGASINS */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Meilleur trajet pour chaque nombre d’arrêts
            </h3>
            <p className="text-xs text-slate-500">
              Cliquez sur un scénario pour voir sa liste d’achat par magasin et son trajet exact sur la carte.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {storeCounts.map((k) => {
            const sc = bestByStoreCount[k];
            if (!sc) return null;
            const isChampion = sc.id === bestOverall.id;
            const isSelected = sc.id === activeScenario.id;
            const cmp = sc.comparison;

            return (
              <button
                key={k}
                type="button"
                onClick={() => handleSelectScenario(sc)}
                className={`flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50/40 shadow-md'
                    : 'border-slate-200 bg-white hover:border-emerald-300 hover:shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                      {k === 1 ? '1 seul magasin' : `${k} magasins`}
                    </span>
                    <VerdictBadge scenario={sc} isChampion={isChampion} />
                  </div>

                  <p className="mt-2 text-sm font-bold text-slate-900">
                    {sc.storeNames.join(' + ')}
                  </p>

                  <div className="mt-3 flex items-baseline justify-between border-y border-slate-100 py-2.5">
                    <div>
                      <p className="text-[11px] text-slate-500">Spéciaux + essence</p>
                      <p className="text-2xl font-extrabold text-slate-900">
                        {sc.totalCost.toFixed(2)} $
                      </p>
                    </div>
                    <div className="text-right text-xs text-slate-600">
                      <p>
                        Spéciaux ({sc.dealsObtained}/{sc.dealItemsCount}) : <strong>{sc.groceryCost.toFixed(2)} $</strong>
                      </p>
                      <p>
                        Essence : <strong>{sc.fuelCost.toFixed(2)} $</strong> ({sc.totalDistanceKm.toFixed(1)} km)
                      </p>
                      {sc.timeCost > 0 && (
                        <p>
                          Temps : <strong>{sc.timeCost.toFixed(2)} $</strong>
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <p className="mt-2.5 text-[11px] leading-relaxed text-slate-600">
                  {cmp.verdictReason}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* CARTE + LISTE D'ACHAT PAR ARRÊT DU SCÉNARIO SÉLECTIONNÉ */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <RouteMap
            origin={origin}
            scenario={activeScenario}
            routeGeometry={routeCache[activeScenario.id]}
            loadingRoute={loadingRoute}
          />

          {/* Classement complet des meilleures alternatives */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">
              Autres alternatives classées (cliquez pour comparer)
            </h3>
            <div className="mt-3 divide-y divide-slate-100">
              {topAlternatives.map((alt, idx) => {
                const isSel = alt.id === activeScenario.id;
                const isChamp = alt.id === bestOverall.id;
                const diffFromBest = alt.totalCost - bestOverall.totalCost;
                return (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => handleSelectScenario(alt)}
                    className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                      isSel ? 'bg-emerald-50 ring-1 ring-emerald-300' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          isChamp ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {alt.storeNames.join(' + ')}
                          <span className="ml-1.5 font-normal text-slate-400">
                            ({alt.storeCount} arrêt{alt.storeCount > 1 ? 's' : ''})
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Spéciaux {alt.groceryCost.toFixed(2)} $ + Essence {alt.fuelCost.toFixed(2)} $ ·{' '}
                          {alt.totalDistanceKm.toFixed(1)} km
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-extrabold text-slate-900">
                        {alt.totalCost.toFixed(2)} $
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {isChamp ? (
                          <span className="text-emerald-600">Meilleur prix</span>
                        ) : alt.comparison?.verdict === 'incomplete' ? (
                          <span className="text-amber-700">{alt.missingDeals.length} spécial(aux) manqué(s)</span>
                        ) : (
                          `+${diffFromBest.toFixed(2)} $`
                        )}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Feuille de route détaillée : quoi acheter à chaque magasin */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Votre feuille de route ({activeScenario.storeCount} arrêt
                  {activeScenario.storeCount > 1 ? 's' : ''})
                </h3>
                <p className="text-xs text-slate-500">
                  Ordre optimal calculé pour minimiser le kilométrage
                </p>
              </div>
              <VerdictBadge
                scenario={activeScenario}
                isChampion={activeScenario.id === bestOverall.id}
              />
            </div>

            <div className="space-y-3">
              {/* Départ */}
              <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50/70 px-3 py-2 text-xs">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <MapPin className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="font-bold text-emerald-900">Départ</p>
                  <p className="truncate text-[11px] text-emerald-700">
                    {origin.shortAddress || origin.address}
                  </p>
                </div>
              </div>

              {/* Arrêts */}
              {activeScenario.stops.map((stop) => (
                <div
                  key={`${stop.bannerId}-${stop.order}`}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
                        style={{ backgroundColor: stop.color }}
                      >
                        {stop.order}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {stop.branchName}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-[11px] text-slate-500" title={stop.address}>
                            {stop.address}
                          </p>
                          {stop.googleMapsUrl && (
                            <a
                              href={stop.googleMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-emerald-700 hover:underline"
                            >
                              Maps
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-extrabold text-emerald-700">
                        {stop.subtotal.toFixed(2)} $
                      </p>
                      <p className="text-[10px] text-slate-400">
                        +{stop.legDistanceKm} km ({Math.round(stop.legDurationMin)} min)
                      </p>
                    </div>
                  </div>

                  <ul className="divide-y divide-slate-100 px-3.5 py-1">
                    {stop.items.map((it) => (
                      <li key={it.itemId} className="flex items-center justify-between gap-2 py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {it.imageUrl ? (
                            <img
                              src={it.imageUrl}
                              alt={it.label}
                              className="h-9 w-9 shrink-0 rounded-lg border border-slate-100 bg-slate-50 object-contain p-0.5"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-500">
                              {it.quantity}×
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {it.quantity}× {it.label}
                            </p>
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                Circulaire
                              </span>
                              <span className="truncate text-[10px] text-slate-400">
                                {it.matchedName}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs font-bold text-slate-900">{it.displayPrice}</p>
                          {it.unitPriceLabel && (
                            <p className="text-[10px] font-semibold text-emerald-700">{it.unitPriceLabel}</p>
                          )}
                          {it.packageSize && <p className="text-[10px] text-slate-400">format {it.packageSize}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

              {activeScenario.missingDeals?.length > 0 && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  Ce trajet manque : {activeScenario.missingDeals
                    .map((m) => (m.bestBannerName ? `${m.label} (${m.bestBannerName} ${m.bestDisplayPrice})` : m.label))
                    .join(', ')}
                </p>
              )}

              {/* Retour */}
              <div className="flex items-center justify-between rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-700">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Navigation className="h-3.5 w-3.5 text-emerald-600" />
                  Retour à l’adresse de départ
                </span>
                <span className="font-bold">
                  +{activeScenario.returnLegKm} km ({Math.round(activeScenario.returnLegMin)} min)
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* TABLEAU COMPARATIF DES PRIX PAR MAGASIN */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Tableau comparatif des circulaires par produit
            </h3>
            <p className="text-xs text-slate-500">
              Prix unitaire en gros, prix affiché en circulaire en dessous. En vert : le meilleur prix unitaire de la semaine.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <Info className="h-3.5 w-3.5" />— = pas en circulaire (prix à vérifier)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Article (Qté)</th>
                {tableStores.map((st) => (
                  <th key={st.bannerId} className="px-3 py-2.5 text-center">
                    <span
                      className="inline-block rounded px-2 py-0.5 text-[11px] font-bold"
                      style={{ backgroundColor: st.badgeBg, color: st.badgeText }}
                    >
                      {st.bannerName}
                    </span>
                    <div className="mt-0.5 text-[10px] font-normal normal-case text-slate-400">
                      {st.distanceFromHomeKm} km
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {enrichedBasket.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    {item.label}{' '}
                    <span className="text-slate-400 font-normal">×{item.quantity}</span>
                    {item.hasFlyerDeal && item.comparison && (
                      <div className="text-[10px] font-normal text-slate-400">
                        {item.comparison.byPackage
                          ? 'format inconnu : comparé au prix affiché'
                          : `comparé au ${item.comparison.dimension === 'mass' ? 'kg' : item.comparison.dimension === 'volume' ? 'litre' : 'prix à l’unité'} · réf. ${item.comparison.referenceLabel}`}
                      </div>
                    )}
                  </td>
                  {tableStores.map((st) => {
                    const offer = item.offersByBanner[st.bannerId];
                    if (!offer) {
                      return (
                        <td key={st.bannerId} title="Pas en circulaire" className="px-3 py-2.5 text-center text-slate-300">
                          —
                        </td>
                      );
                    }
                    const isBest = item.bestPrice !== null && offer.price <= item.bestPrice + 0.01;
                    return (
                      <td
                        key={st.bannerId}
                        title={offer.matchedName}
                        className={`px-3 py-2.5 text-center ${
                          isBest ? 'bg-emerald-50/70 font-extrabold text-emerald-700' : 'text-slate-600'
                        }`}
                      >
                        <div>{offer.unitPriceLabel ? offer.unitPriceLabel.split(' (')[0] : offer.displayPrice}</div>
                        <div className="text-[10px] font-normal text-slate-400">
                          {offer.displayPrice}
                          {offer.packageSize ? ` · ${offer.packageSize}` : ''}
                          {offer.unitPriceApprox ? ' · approx.' : ''}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ALTERNATIVES PRODUITS MOINS CHÈRES CETTE SEMAINE */}
      {allProductAlts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
          <div className="mb-3 flex items-center gap-2">
            <Repeat className="h-4 w-4 text-amber-700" />
            <div>
              <h3 className="text-sm font-bold text-amber-950">
                Substitutions malignes pour économiser encore plus cette semaine
              </h3>
              <p className="text-xs text-amber-800">
                Produits en gros rabais dans la même catégorie que vos articles actuels :
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {allProductAlts.map((item) => {
              const bestAlt = item.alternatives[0];
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-amber-200 bg-white p-3 shadow-sm"
                >
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">
                      Au lieu de <strong className="text-slate-800">{item.label}</strong> ({item.bestPrice.toFixed(2)} $)
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <p className="line-clamp-2 text-xs font-bold text-slate-900">
                        {bestAlt.name}
                      </p>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="rounded bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                        {bestAlt.price.toFixed(2)} $ chez {bestAlt.bannerName}
                      </span>
                      <span className="font-bold text-emerald-700">
                        -{bestAlt.savingsPerUnit.toFixed(2)} $/u
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onReplaceWithAlternative(item.id, bestAlt)}
                    className="mt-3 w-full rounded-lg bg-amber-100 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-200"
                  >
                    Remplacer et recalculer
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
