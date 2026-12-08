import React, { useState } from 'react';
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Sparkles,
  Loader2,
  PackageOpen,
  Wand2,
  ListChecks,
} from 'lucide-react';
import GroceryListModal from './GroceryListModal.jsx';

export default function BasketPanel({
  basket,
  sampleBaskets,
  groceryList = [],
  onAddToBasket,
  onUpdateQty,
  onRemoveItem,
  onClearBasket,
  onLoadSampleBasket,
  onOptimize,
  optimizing,
  optimizeError,
}) {
  const [customItem, setCustomItem] = useState('');
  const [showGroceryList, setShowGroceryList] = useState(false);

  const handleAddCustom = (e) => {
    e.preventDefault();
    const label = customItem.trim();
    if (!label) return;
    onAddToBasket({
      query: label,
      label: label.charAt(0).toUpperCase() + label.slice(1),
      category: 'all',
      quantity: 1,
    });
    setCustomItem('');
  };

  const totalUnits = basket.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <aside className="sticky top-20 flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <ShoppingCart className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Mon Panier d’épicerie</h2>
            <p className="text-[11px] text-slate-500">
              {basket.length} produit(s) · {totalUnits} unité(s)
            </p>
          </div>
        </div>
        {basket.length > 0 && (
          <button
            type="button"
            onClick={onClearBasket}
            className="text-xs font-medium text-slate-400 hover:text-rose-600"
          >
            Vider
          </button>
        )}
      </div>

      {/* Liste d'épicerie complète */}
      {groceryList.length > 0 && (
        <div className="border-b border-slate-100 px-3 pt-3">
          <button
            type="button"
            onClick={() => setShowGroceryList(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
          >
            <ListChecks className="h-4 w-4" />
            Choisir dans ma liste d’épicerie
          </button>
        </div>
      )}

      {/* Ajout libre d'un article */}
      <form onSubmit={handleAddCustom} className="border-b border-slate-100 p-3">
        <div className="flex gap-1.5">
          <input
            type="text"
            value={customItem}
            onChange={(e) => setCustomItem(e.target.value)}
            placeholder="Ajouter un article (ex: avocats, porc, lait)..."
            className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </form>

      {/* Liste du panier */}
      <div className="max-h-[400px] overflow-y-auto p-3">
        {basket.length === 0 ? (
          <div className="py-6 text-center">
            <PackageOpen className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-xs font-semibold text-slate-600">Votre panier est vide</p>
            <p className="mt-1 text-[11px] text-slate-400">
              Choisissez vos produits dans la liste d’épicerie, cliquez sur des spéciaux à gauche, tapez un article ci-dessus ou chargez un panier prêt à l’emploi :
            </p>
            <div className="mt-3 space-y-1.5">
              {sampleBaskets.map((sb) => (
                <button
                  key={sb.id}
                  type="button"
                  onClick={() => onLoadSampleBasket(sb)}
                  className="flex w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-left transition hover:bg-emerald-100"
                >
                  <div>
                    <p className="text-xs font-bold text-emerald-900">{sb.name}</p>
                    <p className="text-[10px] text-emerald-700">{sb.items.length} articles · {sb.description}</p>
                  </div>
                  <Wand2 className="h-4 w-4 shrink-0 text-emerald-600" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="space-y-2">
            {basket.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-2.5 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-800">{item.label}</p>
                  {item.previewPrice && (
                    <p className="text-[10px] text-emerald-700">Vu à {item.previewPrice.toFixed(2)} $</p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onUpdateQty(item.id, -1)}
                    className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="w-6 text-center text-xs font-bold text-slate-900">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateQty(item.id, 1)}
                    className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    className="ml-1 flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Paniers rapides même quand non vide */}
      {basket.length > 0 && (
        <div className="border-t border-slate-100 px-3 py-2">
          <div className="flex flex-wrap gap-1">
            {sampleBaskets.map((sb) => (
              <button
                key={sb.id}
                type="button"
                onClick={() => onLoadSampleBasket(sb)}
                className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200"
              >
                {sb.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* CTA Optimisation */}
      <div className="border-t border-slate-100 p-3">
        {optimizeError && (
          <p className="mb-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700">
            {optimizeError}
          </p>
        )}
        <button
          type="button"
          disabled={basket.length === 0 || optimizing}
          onClick={onOptimize}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:from-emerald-700 hover:to-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {optimizing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Calcul des circulaires & trajets...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Trouver le meilleur choix (avec essence)
            </>
          )}
        </button>
        <p className="mt-1.5 text-center text-[10px] text-slate-400">
          Compare toutes les combinaisons de magasins selon les prix des circulaires + l’essence
        </p>
      </div>

      <GroceryListModal
        isOpen={showGroceryList}
        onClose={() => setShowGroceryList(false)}
        groceryList={groceryList}
        basket={basket}
        onAddToBasket={onAddToBasket}
        onRemoveItem={onRemoveItem}
      />
    </aside>
  );
}
