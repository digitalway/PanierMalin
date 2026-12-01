import React, { useState, useRef, useEffect } from 'react';
import {
  MapPin,
  Fuel,
  Car,
  Store,
  Search,
  ChevronDown,
  ChevronUp,
  Clock,
  Check,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { api } from '../api/client.js';

const VEHICLE_PRESETS = [
  { label: 'Électrique', value: 0 },
  { label: 'Hybride', value: 5.5 },
  { label: 'Berline', value: 8.5 },
  { label: 'VUS', value: 11.5 },
];

export default function SetupBar({
  origin,
  onSelectOrigin,
  locationPresets,
  settings,
  onChangeSettings,
  nearbyStores,
  excludedBanners,
  onToggleBanner,
  customStoreOverrides = {},
  onSelectBranchOverride,
}) {
  const [query, setQuery] = useState(origin?.shortAddress || origin?.address || '');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showStoresDrawer, setShowStoresDrawer] = useState(false);
  const [zoneTab, setZoneTab] = useState('Montréal');
  const dropdownRef = useRef(null);

  useEffect(() => {
    setQuery(origin?.shortAddress || origin?.address || '');
  }, [origin]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleGeocodeSearch = async (e) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const data = await api.geocode(query.trim());
      setSuggestions(data.results || []);
      setShowDropdown(true);
    } catch {
      setSuggestions([]);
    } finally {
      setSearching(false);
    }
  };

  const activeStoresCount = nearbyStores.filter((s) => !excludedBanners.includes(s.bannerId)).length;
  const presetsByZone = locationPresets.filter((p) => p.zone === zoneTab);

  return (
    <section className="border-b border-slate-200 bg-white shadow-sm">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Adresse de départ */}
          <div className="lg:col-span-5" ref={dropdownRef}>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                Adresse de départ (Grand Montréal)
              </span>
              {origin?.zone && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium normal-case text-slate-600">
                  {origin.zone} · {origin.postalCode}
                </span>
              )}
            </label>

            <form onSubmit={handleGeocodeSearch} className="relative flex gap-1.5">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
                  placeholder="Ex: 1200 Chemin de Chambly, Longueuil ou H2X 1Y4"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-3 pr-9 text-sm text-slate-900 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
                {searching && (
                  <Loader2 className="absolute right-2.5 top-2.5 h-4 w-4 animate-spin text-emerald-600" />
                )}
              </div>
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                <Search className="h-3.5 w-3.5" />
                Localiser
              </button>

              {showDropdown && suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                  {suggestions.map((sug, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        onSelectOrigin({
                          label: sug.shortAddress,
                          address: sug.shortAddress,
                          shortAddress: sug.shortAddress,
                          postalCode: sug.postalCode,
                          lat: sug.lat,
                          lng: sug.lng,
                          zone: sug.zone,
                        });
                        setShowDropdown(false);
                      }}
                      className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-emerald-50"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <div>
                        <p className="font-semibold text-slate-800">{sug.shortAddress}</p>
                        <p className="text-[11px] text-slate-500">
                          {sug.zone} · {sug.postalCode}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </form>

            {/* Raccourcis Montréal / Rive-Sud / Rive-Nord */}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {['Montréal', 'Rive-Sud', 'Rive-Nord'].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoneTab(z)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                    zoneTab === z
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {z}
                </button>
              ))}
              <span className="text-slate-300">|</span>
              {presetsByZone.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectOrigin(preset)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                    origin?.postalCode === preset.postalCode
                      ? 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {preset.label.split('—')[1]?.trim() || preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Paramètres essence, voiture, nombre de magasins */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
            {/* Prix essence */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <Fuel className="h-3.5 w-3.5 text-amber-600" />
                Essence ($/L)
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="5"
                  value={settings.gasPricePerLitre}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, gasPricePerLitre: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-bold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
                <span className="text-xs font-medium text-slate-500">$/L</span>
              </div>
              <p className="mt-1 text-[10px] text-slate-400">Moy. Grand MTL ~1,65 $</p>
            </div>

            {/* Consommation */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <Car className="h-3.5 w-3.5 text-blue-600" />
                Conso (L/100km)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="30"
                value={settings.consumptionPer100Km}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    consumptionPer100Km: parseFloat(e.target.value) || 0,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-bold text-slate-900 focus:border-emerald-500 focus:outline-none"
              />
              <div className="mt-1 flex flex-wrap gap-1">
                {VEHICLE_PRESETS.map((vp) => (
                  <button
                    key={vp.label}
                    type="button"
                    onClick={() => onChangeSettings({ ...settings, consumptionPer100Km: vp.value })}
                    className={`rounded px-1 py-0.5 text-[9px] font-semibold transition ${
                      Number(settings.consumptionPer100Km) === vp.value
                        ? 'bg-blue-600 text-white'
                        : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {vp.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Nombre max de magasins */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <Store className="h-3.5 w-3.5 text-emerald-600" />
                Arrêts max
              </label>
              <select
                value={settings.maxStores}
                onChange={(e) =>
                  onChangeSettings({ ...settings, maxStores: parseInt(e.target.value, 10) })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-900 focus:border-emerald-500 focus:outline-none"
              >
                <option value={1}>1 seul magasin</option>
                <option value={2}>Jusqu’à 2 magasins</option>
                <option value={3}>Jusqu’à 3 magasins</option>
                <option value={4}>Peu importe (1 à 4)</option>
              </select>
              <p className="mt-1 text-[10px] text-slate-400">Compare 1, 2, 3+ arrêts</p>
            </div>

            {/* Valeur du temps optionnelle */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <Clock className="h-3.5 w-3.5 text-purple-600" />
                Valeur temps ($/h)
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  step="5"
                  min="0"
                  max="100"
                  value={settings.timeValuePerHour}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      timeValuePerHour: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-bold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
                <span className="text-xs font-medium text-slate-500">$/h</span>
              </div>
              <p className="mt-1 text-[10px] text-slate-400">0 $ = argent pur + essence</p>
            </div>
          </div>
        </div>

        {/* Tiroir dépliable des succursales proches détectées */}
        <div className="mt-3 border-t border-slate-100 pt-2.5">
          <button
            type="button"
            onClick={() => setShowStoresDrawer(!showStoresDrawer)}
            className="flex w-full items-center justify-between text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <span className="flex items-center gap-1.5">
              <Store className="h-3.5 w-3.5 text-emerald-600" />
              {activeStoresCount} / {nearbyStores.length} épiceries actives autour de votre adresse
              <span className="hidden font-normal text-slate-400 sm:inline">
                (cliquez pour voir les adresses des succursales ou filtrer les bannières)
              </span>
            </span>
            {showStoresDrawer ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showStoresDrawer && (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {nearbyStores.map((store) => {
                const isActive = !excludedBanners.includes(store.bannerId);
                const selectedBranch = customStoreOverrides[store.bannerId] || store;
                const alts = store.alternativeBranches || [];
                return (
                  <div
                    key={store.bannerId}
                    className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                      isActive
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50 opacity-55'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleBanner(store.bannerId)}
                        title={isActive ? 'Exclure cette bannière' : 'Inclure cette bannière'}
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          isActive
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isActive && <Check className="h-3 w-3" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="rounded px-1.5 py-0.5 text-[11px] font-bold"
                            style={{ backgroundColor: store.badgeBg, color: store.badgeText }}
                          >
                            {store.bannerName}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500">
                            ~{selectedBranch.straightLineKm} km
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-slate-800">
                          {selectedBranch.branchName}
                        </p>
                        <p className="truncate text-[11px] text-slate-500" title={selectedBranch.address}>
                          {selectedBranch.address}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-slate-100 pt-1.5">
                      {alts.length > 1 && onSelectBranchOverride ? (
                        <select
                          value={selectedBranch.osmId || selectedBranch.address}
                          onChange={(e) => {
                            const chosen = alts.find(
                              (a) => (a.osmId || a.address) === e.target.value
                            );
                            if (chosen) onSelectBranchOverride(store.bannerId, chosen);
                          }}
                          className="min-w-0 flex-1 truncate rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-700 focus:border-emerald-500 focus:outline-none"
                        >
                          {alts.map((b) => (
                            <option key={b.osmId || b.address} value={b.osmId || b.address}>
                              {b.straightLineKm} km — {b.address}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[10px] font-medium text-emerald-700">
                          OpenStreetMap vérifié
                        </span>
                      )}

                      {selectedBranch.googleMapsUrl && (
                        <a
                          href={selectedBranch.googleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Vérifier cette adresse sur Google Maps"
                          className="inline-flex shrink-0 items-center gap-0.5 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 hover:text-slate-900"
                        >
                          Maps
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
