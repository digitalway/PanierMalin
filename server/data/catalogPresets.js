/**
 * Catégories alimentaires, classification automatique (FR/EN Québec)
 * et paniers rapides pour tester l'optimisation en un clic.
 */

export const CATEGORIES = [
  { id: 'all', label: 'Tout', emoji: '🛒' },
  { id: 'fruits', label: 'Fruits', emoji: '🍓' },
  { id: 'legumes', label: 'Légumes', emoji: '🥦' },
  { id: 'viandes', label: 'Viandes & Poissons', emoji: '🥩' },
  { id: 'laitier', label: 'Laitier & Œufs', emoji: '🧀' },
  { id: 'epicerie', label: 'Épicerie', emoji: '🍝' },
];

const CATEGORY_PATTERNS = {
  fruits: [
    /\b(pommes?|poires?|bananes?|fraises?|bleuets?|framboises?|mures?|mûres?|raisins?|oranges?|clementines?|clémentines?|mandarines?|citrons?|limes?|pamplemousses?|mangues?|ananas|kiwis?|avocats?|melons?|cantaloups?|pasteques?|pastèques?|peches?|pêches?|nectarines?|prunes?|cerises?|grenades?|figues?|dattes?|papayes?|canneberges?|fruits?)\b/i,
    /\b(apples?|pears?|bananas?|strawberr|blueberr|raspberr|blackberr|grapes?|oranges?|clementines?|mandarins?|lemons?|limes?|grapefruit|mangos?|mangoes?|pineapple|avocados?|melon|cantaloupe|watermelon|peaches?|plums?|cherries|cranberr)\b/i,
  ],
  legumes: [
    /\b(brocolis?|choux?-?fleurs?|choux?|laitues?|salades?|romaines?|epinards?|épinards?|tomates?|concombres?|poivrons?|carottes?|oignons?|echalotes?|échalotes?|ail|pommes? de terre|patates?|celeris?|céleris?|champignons?|courgettes?|zucchinis?|courges?|citrouilles?|asperges?|haricots?|pois|radis|betteraves?|navets?|poireaux?|aubergines?|mais|maïs|ble d'inde|blé d'inde|artichauts?|fenouil|legumes?|légumes?|roquette|kale|chou frise|chou frisé)\b/i,
    /\b(broccoli|cauliflower|cabbage|lettuce|spinach|tomato|cucumber|peppers?|carrots?|onions?|garlic|potato|potatoes|celery|mushrooms?|zucchini|squash|asparagus|green beans|radish|beets?|leeks?|eggplant|corn|arugula|vegetables?)\b/i,
  ],
  viandes: [
    /\b(poulets?|poitrines?|cuisses?|pilons?|ailes? de poulet|dindes?|dindons?|boeuf|bœuf|steaks?|biftecks?|roti|rôti|hache|haché|porc|cotelettes?|côtelettes?|filets?|longe|cotes? levees|côtes levées|bacon|saucisses?|jambons?|agneau|veau|canard|saumons?|truites?|crevettes?|poissons?|morue|aiglefin|tilapia|thon|homards?|crabes?|pétoncles?|petoncles?|moules?|calmars?|viandes?|charcuteries?|pepperoni|salami|prosciutto|bologne|roast beef)\b/i,
    /\b(chicken|turkey|beef|steak|roast|ground beef|pork|chops?|tenderloin|ribs?|bacon|sausage|ham|lamb|veal|duck|salmon|trout|shrimp|fish|cod|haddock|tilapia|tuna|lobster|crab|scallops?|meat|deli)\b/i,
  ],
  laitier: [
    /\b(laits?|beurres?|fromages?|cheddar|mozzarella|parmesan|brie|feta|ricotta|yogourts?|yaourts?|cremes?|crèmes?|oeufs?|œufs?|margarines?|kefir|kéfir|boisson d'amande|boisson d'avoine|boisson de soya)\b/i,
    /\b(milk|butter|cheese|yogurt|cream|eggs?|margarine)\b/i,
  ],
};

// Produits transformés à ne pas classer dans fruits/légumes frais si ce sont des jus/bonbons/savons
const NON_FOOD_OR_PROCESSED_HINTS =
  /\b(savon|shampoo|detergent|détergent|lessive|nettoyant|papier|essuie|mouchoir|couche|litiere|litière|chat|chien|dentifrice|deodorant|déodorant|brosse|vitamine|medicament|médicament|bougie)\b/i;

export function categorizeItem(name = '', l1 = '', l2 = '') {
  const text = `${name} ${l1} ${l2}`.toLowerCase();
  if (NON_FOOD_OR_PROCESSED_HINTS.test(text)) {
    return 'non_food';
  }
  // Check viandes first so "poulet au citron" or "saumon aux herbes" stays viande
  for (const rx of CATEGORY_PATTERNS.viandes) {
    if (rx.test(name)) return 'viandes';
  }
  for (const rx of CATEGORY_PATTERNS.laitier) {
    if (rx.test(name)) return 'laitier';
  }
  // Avoid classifying "jus d'orange" or "tarte aux pommes" as fresh fruit
  const isBeverageOrPastry = /\b(jus|boisson|nectar|tarte|gateau|gâteau|biscuit|bonbon|confiture|sirop|croustille|chips|soupe|sauce|pates|pâtes|pizza|frites?|fries|puree|purée|dauphinoise)\b/i.test(name);
  if (!isBeverageOrPastry) {
    // « pommes de terre » / « patates » avant les fruits : sinon « pommes » les classe comme fruits
    if (/\b(pommes? de terre|patates?|potato(es)?)\b/i.test(name)) return 'legumes';
    for (const rx of CATEGORY_PATTERNS.fruits) {
      if (rx.test(name)) return 'fruits';
    }
    for (const rx of CATEGORY_PATTERNS.legumes) {
      if (rx.test(name)) return 'legumes';
    }
  }
  return 'epicerie';
}

export const QUICK_STAPLES = [
  { query: 'poitrine de poulet', label: 'Poitrine de poulet', category: 'viandes', defaultQty: 1, fallbackRegularPrice: 12.99 },
  { query: 'boeuf haché', label: 'Bœuf haché', category: 'viandes', defaultQty: 1, fallbackRegularPrice: 9.49 },
  { query: 'saumon', label: 'Filet de saumon', category: 'viandes', defaultQty: 1, fallbackRegularPrice: 14.99 },
  { query: 'côtelettes de porc', label: 'Côtelettes de porc', category: 'viandes', defaultQty: 1, fallbackRegularPrice: 8.99 },
  { query: 'bacon', label: 'Bacon', category: 'viandes', defaultQty: 1, fallbackRegularPrice: 7.49 },
  { query: 'fraises', label: 'Fraises', category: 'fruits', defaultQty: 2, fallbackRegularPrice: 5.99 },
  { query: 'pommes', label: 'Pommes', category: 'fruits', defaultQty: 1, fallbackRegularPrice: 5.49 },
  { query: 'bananes', label: 'Bananes', category: 'fruits', defaultQty: 1, fallbackRegularPrice: 1.99 },
  { query: 'clémentines', label: 'Clémentines / Oranges', category: 'fruits', defaultQty: 1, fallbackRegularPrice: 6.49 },
  { query: 'raisins', label: 'Raisins', category: 'fruits', defaultQty: 1, fallbackRegularPrice: 5.99 },
  { query: 'bleuets', label: 'Bleuets', category: 'fruits', defaultQty: 1, fallbackRegularPrice: 4.99 },
  { query: 'avocats', label: 'Avocats', category: 'fruits', defaultQty: 1, fallbackRegularPrice: 5.49 },
  { query: 'brocoli', label: 'Brocoli', category: 'legumes', defaultQty: 2, fallbackRegularPrice: 2.99 },
  { query: 'tomates', label: 'Tomates', category: 'legumes', defaultQty: 1, fallbackRegularPrice: 4.49 },
  { query: 'laitue', label: 'Laitue / Salade', category: 'legumes', defaultQty: 1, fallbackRegularPrice: 3.99 },
  { query: 'concombre', label: 'Concombre', category: 'legumes', defaultQty: 2, fallbackRegularPrice: 2.49 },
  { query: 'poivrons', label: 'Poivrons', category: 'legumes', defaultQty: 1, fallbackRegularPrice: 4.99 },
  { query: 'carottes', label: 'Carottes', category: 'legumes', defaultQty: 1, fallbackRegularPrice: 3.49 },
  { query: 'pommes de terre', label: 'Pommes de terre', category: 'legumes', defaultQty: 1, fallbackRegularPrice: 5.99 },
  { query: 'beurre', label: 'Beurre (454 g)', category: 'laitier', defaultQty: 1, fallbackRegularPrice: 7.29 },
  { query: 'fromage', label: 'Fromage en bloc', category: 'laitier', defaultQty: 1, fallbackRegularPrice: 7.49 },
  { query: 'oeufs', label: 'Œufs (12)', category: 'laitier', defaultQty: 1, fallbackRegularPrice: 4.79 },
];

export const SAMPLE_BASKETS = [
  {
    id: 'familial',
    name: 'Panier Familial Complet',
    description: 'Viandes, fruits, légumes et produits laitiers de la semaine',
    items: [
      { query: 'poitrine de poulet', label: 'Poitrine de poulet', category: 'viandes', quantity: 2 },
      { query: 'boeuf haché', label: 'Bœuf haché', category: 'viandes', quantity: 1 },
      { query: 'fraises', label: 'Fraises', category: 'fruits', quantity: 2 },
      { query: 'pommes', label: 'Pommes', category: 'fruits', quantity: 1 },
      { query: 'brocoli', label: 'Brocoli', category: 'legumes', quantity: 2 },
      { query: 'tomates', label: 'Tomates', category: 'legumes', quantity: 1 },
      { query: 'beurre', label: 'Beurre', category: 'laitier', quantity: 1 },
      { query: 'fromage', label: 'Fromage', category: 'laitier', quantity: 1 },
    ],
  },
  {
    id: 'fruits-legumes',
    name: 'Panier Fruits & Légumes',
    description: 'Produits frais de la semaine',
    items: [
      { query: 'fraises', label: 'Fraises', category: 'fruits', quantity: 2 },
      { query: 'clémentines', label: 'Clémentines', category: 'fruits', quantity: 1 },
      { query: 'raisins', label: 'Raisins', category: 'fruits', quantity: 1 },
      { query: 'avocats', label: 'Avocats', category: 'fruits', quantity: 1 },
      { query: 'brocoli', label: 'Brocoli', category: 'legumes', quantity: 2 },
      { query: 'concombre', label: 'Concombre', category: 'legumes', quantity: 2 },
      { query: 'poivrons', label: 'Poivrons', category: 'legumes', quantity: 1 },
      { query: 'carottes', label: 'Carottes', category: 'legumes', quantity: 1 },
    ],
  },
  {
    id: 'viandes',
    name: 'Panier Viandes & Protéines',
    description: 'Boucherie et poissonnerie en spécial',
    items: [
      { query: 'poitrine de poulet', label: 'Poitrine de poulet', category: 'viandes', quantity: 2 },
      { query: 'boeuf haché', label: 'Bœuf haché', category: 'viandes', quantity: 2 },
      { query: 'saumon', label: 'Saumon', category: 'viandes', quantity: 1 },
      { query: 'bacon', label: 'Bacon', category: 'viandes', quantity: 2 },
      { query: 'porc', label: 'Porc / Côtelettes', category: 'viandes', quantity: 1 },
    ],
  },
];
