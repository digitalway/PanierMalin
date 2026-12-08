import React, { useState, useMemo } from 'react';
import { Search, Plus, Tag, Loader2, Calendar, Filter, CheckCircle2, Sparkles, Newspaper } from 'lucide-react';
import { api } from '../api/client.js';
import { IMAGE_FLYER_BANNERS } from './ImageFlyerModal.jsx';

function formatShortDate(iso) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' });
  } catch {
    return null;
  }
}

export default function FlyerBrowser({
  postalCode,
  flyersData,
  loadingFlyers,
  flyersError,
  categories,
  quickStaples,
  bannersMap,
  basket,
  onAddToBasket,
  customBannerDeals = [],
  onOpenImageFlyer,
}) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedBanner, setSelectedBanner] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [liveSearchResults, setLiveSearchResults] = useState(null);
  const [liveSearchQuery, setLiveSearchQuery] = useState('');
  const [searchingLive, setSearchingLive] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(36);

  const handleLiveSearch = async (e) => {
    e?.preventDefault();
    const q = searchInput.trim();
    if (!q) {
      setLiveSearchResults(null);
      setLiveSearchQuery('');
      return;
    }
    setSearchingLive(true);
    try {
      const res = await api.searchFlyers(postalCode, q);
      setLiveSearchResults(res.items || []);
      setLiveSearchQuery(q);
    } catch {
      // Fallback local filter
      setLiveSearchResults(null);
      setLiveSearchQuery(q);
    } finally {
      setSearchingLive(false);
    }
  };

  const clearSearch = () => {
    setSearchInput('');
    setLiveSearchResults(null);
    setLiveSearchQuery('');
  };

  const sourceItems = useMemo(() => {
    const base = liveSearchResults !== null ? liveSearchResults : flyersData?.items || [];
    if (liveSearchResults !== null) return base;
    return [...customBannerDeals, ...base];
  }, [liveSearchResults, flyersData, customBannerDeals]);

  const filteredItems = useMemo(() => {
    const qNorm = !liveSearchResults && searchInput.trim() ? searchInput.trim().toLowerCase() : '';
    return sourceItems.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (selectedBanner !== 'all' && item.bannerId !== selectedBanner) return false;
      if (qNorm && !item.name.toLowerCase().includes(qNorm) && !item.bannerName.toLowerCase().includes(qNorm)) {
        return false;
      }
      return true;
    });
  }, [sourceItems, selectedCategory, selectedBanner, searchInput, liveSearchResults]);

  const availableBanners = useMemo(() => {
    const map = new Map();
    for (const item of sourceItems) {
      if (!map.has(item.bannerId)) {
        map.set(item.bannerId, { id: item.bannerId, name: item.bannerName, count: 0 });
      }
      map.get(item.bannerId).count++;
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [sourceItems]);

  const isQueryInBasket = (q) =>
    basket.some((b) => b.query.toLowerCase() === q.toLowerCase() || b.label.toLowerCase() === q.toLowerCase());

  return (
    <div className="space-y-4">
      {/* Recherche en direct sur Internet */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Circulaires de la semaine en direct
            </h2>
            <p className="text-xs text-slate-500">
              {flyersData?.stats
                ? `${flyersData.stats.totalItems} spéciaux alimentaires réels dans ${flyersData.stats.totalFlyers} circulaires (${flyersData.postalCode})`
                : 'Chargement des circulaires du Grand Montréal...'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenImageFlyer &&
              Object.entries(IMAGE_FLYER_BANNERS).map(([bannerId, cfg]) => {
                const dealCount = customBannerDeals.filter((d) => d.bannerId === bannerId).length;
                return (
                  <button
                    key={bannerId}
                    type="button"
                    onClick={() => onOpenImageFlyer(bannerId)}
                    className={`inline-flex items-center gap-1.5 rounded-full ${cfg.theme.button} px-3 py-1 text-[11px] font-bold text-white shadow-sm transition`}
                  >
                    <Newspaper className="h-3.5 w-3.5" />
                    Circulaire {cfg.name}
                    {dealCount > 0 && (
                      <span className="rounded-full bg-white/25 px-1.5 py-0.2 text-[10px]">{dealCount}</span>
                    )}
                  </button>
                );
              })}
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              <Sparkles className="h-3 w-3" />
              Flipp & Circulaires en direct
            </span>
          </div>
        </div>

        <form onSubmit={handleLiveSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (!e.target.value.trim()) {
                  setLiveSearchResults(null);
                  setLiveSearchQuery('');
                }
              }}
              placeholder="Chercher un produit dans toutes les circulaires (ex: poulet, fraises, saumon, brocoli)..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200"
            />
          </div>
          <button
            type="submit"
            disabled={searchingLive}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {searchingLive ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Chercher
          </button>
          {liveSearchResults !== null && (
            <button
              type="button"
              onClick={clearSearch}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Effacer
            </button>
          )}
        </form>

        {/* Ajout rapide d'essentiels */}
        <div className="mt-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Ajout rapide au panier (compare automatiquement toutes les bannières) :
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quickStaples.slice(0, 14).map((staple) => {
              const added = isQueryInBasket(staple.query);
              return (
                <button
                  key={staple.query}
                  type="button"
                  onClick={() =>
                    onAddToBasket({
                      query: staple.query,
                      label: staple.label,
                      category: staple.category,
                      quantity: staple.defaultQty,
                    })
                  }
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    added
                      ? 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300'
                      : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800'
                  }`}
                >
                  {added ? <CheckCircle2 className="h-3 w-3 text-emerald-600" /> : <Plus className="h-3 w-3" />}
                  {staple.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Filtres catégories & bannières */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.id);
                setVisibleLimit(36);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                selectedCategory === cat.id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{cat.emoji}</span>
              <span>{cat.label}</span>
              {flyersData?.stats?.byCategory?.[cat.id] != null && liveSearchResults === null && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    selectedCategory === cat.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {flyersData.stats.byCategory[cat.id]}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-slate-400" />
          <select
            value={selectedBanner}
            onChange={(e) => {
              setSelectedBanner(e.target.value);
              setVisibleLimit(36);
            }}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">Toutes les épiceries ({availableBanners.length})</option>
            {availableBanners.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.count})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bandeau résultat recherche live */}
      {liveSearchQuery && (
        <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900 ring-1 ring-emerald-200">
          <span>
            Résultats en direct pour <strong>« {liveSearchQuery} »</strong> :{' '}
            <strong>{filteredItems.length}</strong> offre(s) trouvée(s).
          </span>
          <button
            type="button"
            onClick={() =>
              onAddToBasket({
                query: liveSearchQuery,
                label: liveSearchQuery.charAt(0).toUpperCase() + liveSearchQuery.slice(1),
                category: selectedCategory === 'all' ? 'epicerie' : selectedCategory,
                quantity: 1,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter « {liveSearchQuery} » au panier
          </button>
        </div>
      )}

      {/* États chargement / erreur / grille produits */}
      {loadingFlyers ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            Récupération des circulaires en ligne (Maxi, Super C, IGA, Metro, Provigo, Walmart...)
          </p>
          <p className="mt-1 text-xs text-slate-400">Cela prend quelques secondes la première fois</p>
        </div>
      ) : flyersError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
          <p className="font-semibold">{flyersError}</p>
          <p className="mt-1 text-xs text-red-600">
            Vous pouvez tout de même ajouter des articles manuellement dans votre panier à droite.
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">Aucun spécial trouvé pour ces filtres.</p>
          <p className="mt-1 text-xs text-slate-500">
            Essayez une autre catégorie ou cliquez sur « Chercher » pour lancer une recherche Flipp globale.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredItems.slice(0, visibleLimit).map((item) => {
              const banner = bannersMap[item.bannerId];
              const validEnd = formatShortDate(item.validTo);
              return (
                <article
                  key={item.id}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
                >
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span
                        className="rounded-md px-2 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: banner?.badgeBg || '#F1F5F9',
                          color: banner?.badgeText || '#334155',
                        }}
                      >
                        {item.bannerName}
                      </span>
                      {item.discountPercent ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                          <Tag className="h-3 w-3" />-{item.discountPercent}%
                        </span>
                      ) : validEnd ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                          <Calendar className="h-3 w-3" />
                          jusqu’au {validEnd}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex gap-3">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          loading="lazy"
                          className="h-20 w-20 shrink-0 rounded-xl border border-slate-100 bg-slate-50 object-contain p-1"
                        />
                      ) : (
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-2xl">
                          🛒
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-slate-900">
                          {item.name}
                        </h3>
                        <div className="mt-1.5 flex items-baseline gap-1.5">
                          <span className="text-lg font-extrabold text-emerald-700">
                            {item.price.toFixed(2)} $
                          </span>
                          {item.unit && item.unit !== 'unité' && (
                            <span className="text-xs font-medium text-slate-500">{item.unit}</span>
                          )}
                          {item.originalPrice && item.originalPrice > item.price && (
                            <span className="text-xs text-slate-400 line-through">
                              {Number(item.originalPrice).toFixed(2)} $
                            </span>
                          )}
                        </div>
                        {item.bundleQty > 1 && (
                          <p className="text-[11px] font-medium text-amber-700">{item.displayPrice}</p>
                        )}
                        {item.unitPriceLabel && (
                          <p className="text-[11px] font-semibold text-slate-500">{item.unitPriceLabel}</p>
                        )}
                        {item.source === 'vision_flyer' && (
                          <p
                            className="mt-1 text-[10px] text-slate-400"
                            title="Prix lu automatiquement sur l’image de la circulaire : vérifiez-le sur la page."
                          >
                            Lu automatiquement sur la circulaire
                            {item.flyerPageUrl && (
                              <>
                                {' · '}
                                <a
                                  href={item.flyerPageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline hover:text-slate-600"
                                >
                                  voir la page
                                </a>
                              </>
                            )}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onAddToBasket({
                        query: item.name,
                        label: item.name,
                        category: item.category,
                        quantity: 1,
                        selectedOfferId: item.id,
                        previewImage: item.imageUrl,
                        previewPrice: item.price,
                      })
                    }
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2 text-xs font-semibold text-slate-800 transition group-hover:bg-emerald-600 group-hover:text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ajouter au panier
                  </button>
                </article>
              );
            })}
          </div>

          {filteredItems.length > visibleLimit && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 36)}
                className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                Afficher plus de spéciaux ({filteredItems.length - visibleLimit} restants)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
