import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Loader2, ExternalLink, ZoomIn, ZoomOut, Newspaper } from 'lucide-react';
import { api } from '../api/client.js';

// Bannières dont la circulaire est publiée en images sur Circulaires.com (non indexée dans Flipp).
// Classes Tailwind écrites en entier pour qu'elles soient conservées au build.
export const IMAGE_FLYER_BANNERS = {
  epilys: {
    name: 'Marché Épilys',
    short: 'Épilys',
    locations: '9204 Boul. Pie-IX & 1855 Av. O’Brien',
    branchesText: 'vers Pie-IX ou O’Brien',
    placeholder: 'Ex: Poitrine de poulet halal',
    theme: {
      header: 'bg-teal-700',
      headerIcon: 'text-teal-200',
      headerSub: 'text-teal-100',
      accent: 'text-teal-700',
      spinner: 'text-teal-600',
      formBox: 'border-teal-200 bg-teal-50/50',
      focus: 'focus:border-teal-600',
      checkbox: 'text-teal-600 focus:ring-teal-500',
      button: 'bg-teal-600 hover:bg-teal-700',
    },
  },
  atlas: {
    name: 'Marché Atlas',
    short: 'Atlas',
    locations: '4265 rue Jean-Talon Est',
    branchesText: 'vers Jean-Talon Est',
    placeholder: 'Ex: Merguez, semoule, dattes',
    theme: {
      header: 'bg-indigo-700',
      headerIcon: 'text-indigo-200',
      headerSub: 'text-indigo-100',
      accent: 'text-indigo-700',
      spinner: 'text-indigo-600',
      formBox: 'border-indigo-200 bg-indigo-50/50',
      focus: 'focus:border-indigo-600',
      checkbox: 'text-indigo-600 focus:ring-indigo-500',
      button: 'bg-indigo-600 hover:bg-indigo-700',
    },
  },
};

function ExtractionStatus({ extraction, shortName }) {
  if (!extraction) return null;
  const { state, itemCount, error } = extraction;
  let tone = 'border-slate-200 bg-slate-50 text-slate-600';
  let text;
  if ((state === 'done' || state === 'partial') && itemCount > 0) {
    tone = 'border-emerald-200 bg-emerald-50 text-emerald-800';
    text = `✓ ${itemCount} spéciaux ${shortName} lus automatiquement sur la circulaire : ils sont déjà dans la liste des spéciaux et dans le comparateur. Ajoutez ici seulement ce qui manque ou corrigez un prix mal lu.`;
    if (state === 'partial') text += ` (Certaines pages n’ont pas pu être lues : ${error})`;
  } else if (state === 'running') {
    text = `Lecture automatique des pages en cours… Les spéciaux ${shortName} apparaîtront dans la liste d’ici une minute ou deux.`;
  } else if (state === 'disabled') {
    text = 'Lecture automatique désactivée : aucune clé API Anthropic n’est configurée sur le serveur. Saisissez les spéciaux à la main.';
  } else if (state === 'error') {
    tone = 'border-rose-200 bg-rose-50 text-rose-700';
    text = `La lecture automatique a échoué (${error}). Saisissez les spéciaux à la main.`;
  } else if (state === 'no_pages') {
    text = 'Aucune circulaire publiée cette semaine.';
  } else {
    return null;
  }
  return <p className={`mt-3 rounded-xl border px-3 py-2 text-[11px] leading-snug ${tone}`}>{text}</p>;
}

export default function ImageFlyerModal({
  bannerId,
  isOpen,
  onClose,
  customDeals,
  onAddCustomDeal,
  onRemoveCustomDeal,
}) {
  const [flyer, setFlyer] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [zoomedPage, setZoomedPage] = useState(null);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('viandes');
  const [alsoAddBasket, setAlsoAddBasket] = useState(true);

  const cfg = IMAGE_FLYER_BANNERS[bannerId];
  const t = cfg?.theme;

  useEffect(() => {
    if (!isOpen || !cfg || flyer?.bannerId === bannerId) return;
    let cancelled = false;
    setFlyer(null);
    setZoomedPage(null);
    setLoading(true);
    setError(null);
    api
      .getImageFlyer(bannerId, false)
      .then((data) => !cancelled && setFlyer(data))
      .catch((err) => !cancelled && setError(err.message || `Impossible de charger la circulaire ${cfg.short}.`))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isOpen, bannerId, cfg, flyer]);

  if (!isOpen || !cfg) return null;

  const bannerDeals = customDeals.filter((d) => d.bannerId === bannerId);

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    const numPrice = parseFloat(String(price).replace(',', '.'));
    if (!cleanName || !Number.isFinite(numPrice) || numPrice <= 0) return;

    onAddCustomDeal(
      {
        id: `${bannerId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        bannerId,
        bannerName: cfg.name,
        name: cleanName,
        price: Number(numPrice.toFixed(2)),
        displayPrice: `${numPrice.toFixed(2)} $`,
        unit: 'unité',
        category,
        source: 'manual_flyer',
      },
      alsoAddBasket
    );
    setName('');
    setPrice('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* Header */}
        <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 ${t.header} px-5 py-3.5 text-white`}>
          <div className="flex items-center gap-2.5">
            <Newspaper className={`h-5 w-5 ${t.headerIcon}`} />
            <div>
              <h2 className="text-base font-extrabold">
                Circulaire {cfg.name} — Pages de la semaine en direct
              </h2>
              <p className={`text-xs ${t.headerSub}`}>
                {flyer?.validText || 'Chargement depuis Circulaires.com...'} · {cfg.locations}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {flyer?.viewerUrl && (
              <a
                href={flyer.viewerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
              >
                Ouvrir sur Circulaires.com
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-white/15 p-1.5 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Pages imagées de la circulaire */}
          <div className="bg-slate-100 p-4 lg:col-span-8 lg:overflow-y-auto">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                <Loader2 className={`h-8 w-8 animate-spin ${t.spinner}`} />
                <p className="mt-3 text-sm font-semibold">Chargement des pages de la circulaire {cfg.short}...</p>
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
                {error}
              </div>
            ) : flyer?.pages?.length > 0 ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-500">
                  {cfg.name} publie sa circulaire en images (non indexée dans Flipp). Consultez les pages ci-dessous et saisissez à droite les spéciaux qui vous intéressent pour les comparer automatiquement avec Maxi, Super C, IGA, Lagoria, etc. !
                </p>
                <div className={zoomedPage ? 'space-y-3' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
                  {flyer.pages.map((imgUrl, idx) => {
                    const isZoomed = zoomedPage === imgUrl;
                    if (zoomedPage && !isZoomed) return null;
                    return (
                      <div
                        key={imgUrl}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
                          <span>Page {idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => setZoomedPage(isZoomed ? null : imgUrl)}
                            className={`inline-flex items-center gap-1 ${t.accent} hover:underline`}
                          >
                            {isZoomed ? (
                              <>
                                <ZoomOut className="h-3.5 w-3.5" />
                                Voir toutes les pages
                              </>
                            ) : (
                              <>
                                <ZoomIn className="h-3.5 w-3.5" />
                                Agrandir
                              </>
                            )}
                          </button>
                        </div>
                        <img
                          src={imgUrl}
                          alt={`Circulaire ${cfg.name} page ${idx + 1}`}
                          onClick={() => setZoomedPage(isZoomed ? null : imgUrl)}
                          className="w-full cursor-pointer object-contain"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">
                Aucune page trouvée pour cette semaine
                {flyer?.viewerUrl ? ' — vérifiez directement sur Circulaires.com.' : '.'}
              </div>
            )}
          </div>

          {/* Saisie rapide des spéciaux de la bannière pour le comparateur */}
          <div className="flex flex-col border-t border-slate-200 bg-white p-4 lg:col-span-4 lg:border-l lg:border-t-0">
            <h3 className="text-sm font-bold text-slate-900">
              Ajouter un spécial {cfg.short} au comparateur
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Les prix ajoutés ici sont inclus dans le calcul optimal 1, 2, 3+ magasins avec l’essence {cfg.branchesText}.
            </p>

            <ExtractionStatus extraction={flyer?.extraction} shortName={cfg.short} />

            <form onSubmit={handleSubmit} className={`mt-3 space-y-2.5 rounded-2xl border ${t.formBox} p-3`}>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Produit (ex: Poitrine de poulet, Fraises, Tomates)
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={cfg.placeholder}
                  className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 ${t.focus} focus:outline-none`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Prix circulaire ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.05"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="4.99"
                    className={`w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 ${t.focus} focus:outline-none`}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Catégorie
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={`w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 ${t.focus} focus:outline-none`}
                  >
                    <option value="fruits">🍓 Fruits</option>
                    <option value="legumes">🥦 Légumes</option>
                    <option value="viandes">🥩 Viandes</option>
                    <option value="laitier">🧀 Laitier</option>
                    <option value="epicerie">🍝 Épicerie</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={alsoAddBasket}
                  onChange={(e) => setAlsoAddBasket(e.target.checked)}
                  className={`rounded border-slate-300 ${t.checkbox}`}
                />
                Ajouter aussi directement dans mon panier
              </label>

              <button
                type="submit"
                className={`flex w-full items-center justify-center gap-1.5 rounded-xl ${t.button} px-3 py-2 text-xs font-bold text-white transition`}
              >
                <Plus className="h-4 w-4" />
                Enregistrer ce spécial {cfg.short}
              </button>
            </form>

            {/* Liste des spéciaux enregistrés pour cette bannière */}
            <div className="mt-4 flex-1">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Spéciaux {cfg.short} actifs ({bannerDeals.length})
              </h4>
              {bannerDeals.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Aucun spécial {cfg.short} saisi pour l’instant. Repérez un rabais sur les pages à gauche et ajoutez-le ici !
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {bannerDeals.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">{d.name}</p>
                        <p className={`font-bold ${t.accent}`}>{d.price.toFixed(2)} $</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveCustomDeal(d.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
