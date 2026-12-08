import React, { useMemo, useState } from 'react';
import { Search, Check, ListChecks } from 'lucide-react';

const normalize = (str = '') =>
  String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();

/**
 * Liste d'épicerie complète, par rayon : un clic ajoute le produit au panier, un 2e clic le retire.
 */
export default function GroceryListModal({ isOpen, onClose, groceryList, basket, onAddToBasket, onRemoveItem }) {
  const [filter, setFilter] = useState('');
  const [activeAisle, setActiveAisle] = useState('all');

  const basketByQuery = useMemo(() => {
    const map = new Map();
    for (const item of basket) map.set(normalize(item.query), item);
    return map;
  }, [basket]);

  const visibleAisles = useMemo(() => {
    const q = normalize(filter);
    return groceryList
      .filter((a) => activeAisle === 'all' || a.id === activeAisle)
      .map((a) => ({
        ...a,
        items: q ? a.items.filter((it) => normalize(it.label).includes(q) || normalize(it.query).includes(q)) : a.items,
      }))
      .filter((a) => a.items.length > 0);
  }, [groceryList, filter, activeAisle]);

  if (!isOpen) return null;

  const toggle = (product) => {
    const existing = basketByQuery.get(normalize(product.query));
    if (existing) {
      onRemoveItem(existing.id);
    } else {
      onAddToBasket({ query: product.query, label: product.label, category: product.category, quantity: 1 });
    }
  };

  const filterNorm = normalize(filter);
  const exactExists = groceryList.some((a) => a.items.some((it) => normalize(it.label) === filterNorm));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <ListChecks className="h-5 w-5 text-emerald-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">Ma liste d’épicerie</h2>
              <p className="text-xs text-slate-500">
                Cochez les produits à acheter. Seuls ceux en spécial cette semaine comptent pour le trajet.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            Terminé ({basket.length})
          </button>
        </div>

        <div className="space-y-2.5 border-b border-slate-100 px-5 py-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              autoFocus
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filtrer la liste (ex : fromage, poulet, riz)…"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[{ id: 'all', label: 'Tous les rayons', emoji: '🛒' }, ...groceryList].map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setActiveAisle(a.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  activeAisle === a.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {a.emoji} {a.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {visibleAisles.map((a) => (
            <section key={a.id}>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                {a.emoji} {a.label}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {a.items.map((product) => {
                  const inBasket = basketByQuery.has(normalize(product.query));
                  return (
                    <button
                      key={`${a.id}-${product.label}`}
                      type="button"
                      onClick={() => toggle(product)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                        inBasket
                          ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      {inBasket && <Check className="h-3.5 w-3.5" />}
                      {product.label}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          {filter.trim() && !exactExists && (
            <div className="rounded-2xl border border-dashed border-slate-300 p-4 text-center">
              <p className="text-xs text-slate-500">Pas dans la liste ? Ajoutez-le quand même :</p>
              <button
                type="button"
                onClick={() => {
                  const label = filter.trim();
                  onAddToBasket({
                    query: label,
                    label: label.charAt(0).toUpperCase() + label.slice(1),
                    category: 'all',
                    quantity: 1,
                  });
                  setFilter('');
                }}
                className="mt-2 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                + Ajouter « {filter.trim()} »
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
