import React from 'react';
import { ShoppingBag, RefreshCw, MapPin, Sparkles } from 'lucide-react';

export default function Header({
  origin,
  flyersStats,
  loadingFlyers,
  onRefreshFlyers,
  activeTab,
  setActiveTab,
  basketCount,
  hasResults,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                PanierMalin <span className="text-emerald-600">MTL</span>
              </h1>
              <span className="hidden rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 sm:inline-block">
                Montréal · Rive-Sud · Rive-Nord
              </span>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5 text-emerald-600" />
              <span className="truncate max-w-[260px] sm:max-w-md">
                {origin ? `${origin.shortAddress || origin.address} (${origin.postalCode})` : 'Sélectionnez votre adresse'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('shop')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                activeTab === 'shop'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Circulaires & Panier
              {basketCount > 0 && (
                <span className="ml-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-bold text-white">
                  {basketCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('results')}
              disabled={!hasResults}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                activeTab === 'results'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : hasResults
                    ? 'text-slate-700 hover:text-slate-900'
                    : 'cursor-not-allowed text-slate-400'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Meilleur choix
            </button>
          </div>

          <button
            type="button"
            onClick={onRefreshFlyers}
            disabled={loadingFlyers}
            title="Actualiser les circulaires en direct sur Internet"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingFlyers ? 'animate-spin text-emerald-600' : ''}`} />
            <span className="hidden md:inline">
              {flyersStats ? `${flyersStats.totalFlyers} circulaires` : 'Actualiser'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
