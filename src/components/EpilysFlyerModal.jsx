import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Loader2, ExternalLink, ZoomIn, ZoomOut, Newspaper } from 'lucide-react';
import { api } from '../api/client.js';

export default function EpilysFlyerModal({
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

  useEffect(() => {
    if (!isOpen || flyer) return;
    setLoading(true);
    setError(null);
    api
      .getEpilysFlyer(false)
      .then((data) => setFlyer(data))
      .catch((err) => setError(err.message || 'Impossible de charger la circulaire Épilys.'))
      .finally(() => setLoading(false));
  }, [isOpen, flyer]);

  if (!isOpen) return null;

  const epilysDeals = customDeals.filter((d) => d.bannerId === 'epilys');

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    const numPrice = parseFloat(String(price).replace(',', '.'));
    if (!cleanName || !Number.isFinite(numPrice) || numPrice <= 0) return;

    onAddCustomDeal(
      {
        id: `epilys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        bannerId: 'epilys',
        bannerName: 'Marché Épilys',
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-teal-700 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Newspaper className="h-5 w-5 text-teal-200" />
            <div>
              <h2 className="text-base font-extrabold">
                Circulaire Marché Épilys — Pages de la semaine en direct
              </h2>
              <p className="text-xs text-teal-100">
                {flyer?.validText || 'Chargement depuis Circulaires.com...'} · 9204 Boul. Pie-IX & 1855 Av. O’Brien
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
                <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
                <p className="mt-3 text-sm font-semibold">Chargement des pages de la circulaire Épilys...</p>
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
                {error}
              </div>
            ) : flyer?.pages?.length > 0 ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-500">
                  Marché Épilys publie sa circulaire en images (non indexée dans Flipp). Consultez les pages ci-dessous et saisissez à droite les spéciaux qui vous intéressent pour les comparer automatiquement avec Maxi, Super C, IGA, Lagoria, etc. !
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
                            className="inline-flex items-center gap-1 text-teal-700 hover:underline"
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
                          alt={`Circulaire Marché Épilys page ${idx + 1}`}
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
                Aucune page trouvée pour cette semaine.
              </div>
            )}
          </div>

          {/* Saisie rapide des spéciaux Épilys pour le comparateur */}
          <div className="flex flex-col border-t border-slate-200 bg-white p-4 lg:col-span-4 lg:border-l lg:border-t-0">
            <h3 className="text-sm font-bold text-slate-900">
              Ajouter un spécial Épilys au comparateur
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Les prix ajoutés ici sont inclus dans le calcul optimal 1, 2, 3+ magasins avec l’essence vers Pie-IX ou O’Brien.
            </p>

            <form onSubmit={handleSubmit} className="mt-3 space-y-2.5 rounded-2xl border border-teal-200 bg-teal-50/50 p-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Produit (ex: Poitrine de poulet, Fraises, Tomates)
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Poitrine de poulet halal"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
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
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Catégorie
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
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
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Ajouter aussi directement dans mon panier
              </label>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
              >
                <Plus className="h-4 w-4" />
                Enregistrer ce spécial Épilys
              </button>
            </form>

            {/* Liste des spéciaux Épilys enregistrés */}
            <div className="mt-4 flex-1">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Spéciaux Épilys actifs ({epilysDeals.length})
              </h4>
              {epilysDeals.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Aucun spécial Épilys saisi pour l’instant. Repérez un rabais sur les pages à gauche et ajoutez-le ici !
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {epilysDeals.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">{d.name}</p>
                        <p className="font-bold text-teal-700">{d.price.toFixed(2)} $</p>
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
