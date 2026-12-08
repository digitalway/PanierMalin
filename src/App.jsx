import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Header from './components/Header.jsx';
import SetupBar from './components/SetupBar.jsx';
import FlyerBrowser from './components/FlyerBrowser.jsx';
import BasketPanel from './components/BasketPanel.jsx';
import ResultsDashboard from './components/ResultsDashboard.jsx';
import ImageFlyerModal from './components/ImageFlyerModal.jsx';
import { api } from './api/client.js';

const DEFAULT_ORIGIN = {
  id: 'mtl-plateau',
  label: 'Montréal — Plateau / Mont-Royal',
  address: 'Avenue du Mont-Royal & Rue Saint-Denis, Montréal, QC',
  shortAddress: 'Avenue du Mont-Royal & Rue Saint-Denis, Montréal, QC',
  postalCode: 'H2J1W9',
  lat: 45.5245,
  lng: -73.5818,
  zone: 'Montréal',
};

const DEFAULT_SETTINGS = {
  gasPricePerLitre: 1.65,
  consumptionPer100Km: 8.5,
  maxStores: 4,
  timeValuePerHour: 0,
  radiusKm: 15,
};

function loadSaved(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [meta, setMeta] = useState({
    locationPresets: [],
    categories: [],
    quickStaples: [],
    groceryList: [],
    sampleBaskets: [],
    banners: [],
  });

  const [origin, setOrigin] = useState(() => loadSaved('pm_origin', DEFAULT_ORIGIN));
  const [settings, setSettings] = useState(() => loadSaved('pm_settings', DEFAULT_SETTINGS));
  const [basket, setBasket] = useState(() => loadSaved('pm_basket', []));
  const [excludedBanners, setExcludedBanners] = useState(() => loadSaved('pm_excluded', []));
  const [customBannerDeals, setCustomBannerDeals] = useState(() => loadSaved('pm_custom_deals', []));
  const [customStoreOverrides, setCustomStoreOverrides] = useState({});
  const [imageFlyerBanner, setImageFlyerBanner] = useState(null); // 'epilys' | 'atlas' | null

  const [nearbyStores, setNearbyStores] = useState([]);
  const [flyersData, setFlyersData] = useState(null);
  const [loadingFlyers, setLoadingFlyers] = useState(true);
  const [flyersError, setFlyersError] = useState(null);

  const [activeTab, setActiveTab] = useState('shop');
  const [optimizing, setOptimizing] = useState(false);
  const [optimizeError, setOptimizeError] = useState(null);
  const [optimizationResult, setOptimizationResult] = useState(null);

  // Persistance locale
  useEffect(() => {
    try {
      localStorage.setItem('pm_origin', JSON.stringify(origin));
    } catch {}
  }, [origin]);

  useEffect(() => {
    try {
      localStorage.setItem('pm_settings', JSON.stringify(settings));
    } catch {}
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem('pm_basket', JSON.stringify(basket));
    } catch {}
  }, [basket]);

  useEffect(() => {
    try {
      localStorage.setItem('pm_excluded', JSON.stringify(excludedBanners));
    } catch {}
  }, [excludedBanners]);

  useEffect(() => {
    try {
      localStorage.setItem('pm_custom_deals', JSON.stringify(customBannerDeals));
    } catch {}
  }, [customBannerDeals]);

  // Charger les métadonnées au démarrage
  useEffect(() => {
    api
      .getMeta()
      .then((data) => setMeta(data))
      .catch((err) => console.error('Erreur chargement meta:', err));
  }, []);

  // Charger les circulaires en direct quand le code postal change
  const loadFlyers = useCallback(async (postalCode, forceRefresh = false, { silent = false } = {}) => {
    if (!silent) {
      setLoadingFlyers(true);
      setFlyersError(null);
    }
    try {
      const data = await api.getFlyers(postalCode || 'H2W1S8', forceRefresh);
      setFlyersData(data);
    } catch (err) {
      if (!silent) setFlyersError(err.message || 'Impossible de récupérer les circulaires en ligne.');
    } finally {
      if (!silent) setLoadingFlyers(false);
    }
  }, []);

  useEffect(() => {
    loadFlyers(origin.postalCode, false);
  }, [origin.postalCode, loadFlyers]);

  // Les spéciaux des circulaires en images (Épilys, Atlas) sont lus en arrière-plan par le serveur :
  // tant qu'une lecture est en cours, on recharge discrètement le catalogue toutes les 20 s.
  const imageFlyerRunning = Object.values(flyersData?.imageFlyerStatus || {}).some(
    (st) => st.state === 'running'
  );
  useEffect(() => {
    if (!imageFlyerRunning) return undefined;
    const timer = setTimeout(() => loadFlyers(origin.postalCode, false, { silent: true }), 20000);
    return () => clearTimeout(timer);
  }, [imageFlyerRunning, flyersData, origin.postalCode, loadFlyers]);

  // Charger les succursales les plus proches quand l'adresse de départ change
  useEffect(() => {
    if (!origin?.lat || !origin?.lng) return;
    setCustomStoreOverrides({});
    api
      .getStores(origin.lat, origin.lng, settings.radiusKm || 15)
      .then((data) => setNearbyStores(data.stores || []))
      .catch(() => {});
  }, [origin.lat, origin.lng, settings.radiusKm]);

  const bannersMap = useMemo(() => {
    const map = {};
    for (const b of meta.banners || []) {
      map[b.id] = b;
    }
    return map;
  }, [meta.banners]);

  const handleAddToBasket = (itemToAdd) => {
    setBasket((prev) => {
      const existingIdx = prev.findIndex(
        (b) => b.query.toLowerCase() === itemToAdd.query.toLowerCase()
      );
      if (existingIdx !== -1) {
        return prev.map((b, idx) =>
          idx === existingIdx ? { ...b, quantity: b.quantity + (itemToAdd.quantity || 1) } : b
        );
      }
      return [
        ...prev,
        {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          query: itemToAdd.query,
          label: itemToAdd.label,
          category: itemToAdd.category || 'all',
          quantity: itemToAdd.quantity || 1,
          selectedOfferId: itemToAdd.selectedOfferId || null,
          previewPrice: itemToAdd.previewPrice || null,
        },
      ];
    });
  };

  const handleUpdateQty = (id, delta) => {
    setBasket((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (id) => {
    setBasket((prev) => prev.filter((item) => item.id !== id));
  };

  const handleLoadSampleBasket = (sample) => {
    setBasket(
      sample.items.map((it, idx) => ({
        id: `sample-${sample.id}-${idx}-${Date.now()}`,
        query: it.query,
        label: it.label,
        category: it.category || 'all',
        quantity: it.quantity || 1,
      }))
    );
  };

  const handleToggleBanner = (bannerId) => {
    setExcludedBanners((prev) =>
      prev.includes(bannerId) ? prev.filter((id) => id !== bannerId) : [...prev, bannerId]
    );
  };

  const handleSelectBranchOverride = (bannerId, branch) => {
    setCustomStoreOverrides((prev) => ({
      ...prev,
      [bannerId]: branch,
    }));
  };

  const handleAddCustomDeal = (deal, alsoAddBasket) => {
    setCustomBannerDeals((prev) => [deal, ...prev]);
    if (alsoAddBasket) {
      handleAddToBasket({
        query: deal.name,
        label: deal.name,
        category: deal.category,
        quantity: 1,
        selectedOfferId: deal.id,
        previewPrice: deal.price,
      });
    }
  };

  const handleRemoveCustomDeal = (dealId) => {
    setCustomBannerDeals((prev) => prev.filter((d) => d.id !== dealId));
  };

  const runOptimization = async (customBasket = null) => {
    const targetBasket = customBasket || basket;
    if (!targetBasket.length) return;
    setOptimizing(true);
    setOptimizeError(null);
    try {
      const data = await api.optimize({
        origin,
        basket: targetBasket,
        settings,
        excludedBanners,
        customStoreOverrides,
        customBannerDeals,
      });
      setOptimizationResult(data);
      setActiveTab('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setOptimizeError(err.message || 'Erreur lors du calcul.');
    } finally {
      setOptimizing(false);
    }
  };

  const handleReplaceWithAlternative = (itemId, alt) => {
    const updated = basket.map((it) =>
      it.id === itemId
        ? {
            ...it,
            query: alt.name,
            label: alt.name,
            selectedOfferId: alt.id,
            previewPrice: alt.price,
          }
        : it
    );
    setBasket(updated);
    runOptimization(updated);
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <Header
        origin={origin}
        flyersStats={flyersData?.stats}
        loadingFlyers={loadingFlyers}
        onRefreshFlyers={() => loadFlyers(origin.postalCode, true)}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        basketCount={basket.length}
        hasResults={Boolean(optimizationResult)}
      />

      <SetupBar
        origin={origin}
        onSelectOrigin={(newOrigin) => setOrigin(newOrigin)}
        locationPresets={meta.locationPresets || []}
        settings={settings}
        onChangeSettings={setSettings}
        nearbyStores={nearbyStores}
        excludedBanners={excludedBanners}
        onToggleBanner={handleToggleBanner}
        customStoreOverrides={customStoreOverrides}
        onSelectBranchOverride={handleSelectBranchOverride}
      />

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {activeTab === 'shop' ? (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <FlyerBrowser
                postalCode={origin.postalCode}
                flyersData={flyersData}
                loadingFlyers={loadingFlyers}
                flyersError={flyersError}
                categories={meta.categories || []}
                quickStaples={meta.quickStaples || []}
                bannersMap={bannersMap}
                basket={basket}
                onAddToBasket={handleAddToBasket}
                customBannerDeals={customBannerDeals}
                onOpenImageFlyer={(bannerId) => setImageFlyerBanner(bannerId)}
              />
            </div>

            <div className="lg:col-span-4">
              <BasketPanel
                basket={basket}
                sampleBaskets={meta.sampleBaskets || []}
                groceryList={meta.groceryList || []}
                onAddToBasket={handleAddToBasket}
                onUpdateQty={handleUpdateQty}
                onRemoveItem={handleRemoveItem}
                onClearBasket={() => setBasket([])}
                onLoadSampleBasket={handleLoadSampleBasket}
                onOptimize={() => runOptimization()}
                optimizing={optimizing}
                optimizeError={optimizeError}
              />
            </div>
          </div>
        ) : (
          optimizationResult && (
            <ResultsDashboard
              result={optimizationResult}
              onBackToShop={() => setActiveTab('shop')}
              onReplaceWithAlternative={handleReplaceWithAlternative}
            />
          )
        )}
      </main>

      <ImageFlyerModal
        bannerId={imageFlyerBanner}
        isOpen={Boolean(imageFlyerBanner)}
        onClose={() => setImageFlyerBanner(null)}
        customDeals={customBannerDeals}
        onAddCustomDeal={handleAddCustomDeal}
        onRemoveCustomDeal={handleRemoveCustomDeal}
      />
    </div>
  );
}
