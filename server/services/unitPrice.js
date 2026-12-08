/**
 * Prix unitaires : lit le format d'une offre (« 454 g », « 2 L », « 18 un. », « /lb », « 6x222 mL »...)
 * et calcule un prix comparable entre magasins : $/kg, $/L ou $/unité.
 */

const LB_IN_KG = 0.453592;
const OZ_IN_KG = 0.0283495;

const MASS_UNITS = { kg: 1, g: 0.001, lb: LB_IN_KG, lbs: LB_IN_KG, livre: LB_IN_KG, livres: LB_IN_KG, oz: OZ_IN_KG };
const VOLUME_UNITS = { l: 1, ml: 0.001 };

const NUM = '(\\d+(?:[.,]\\d+)?)';
const UNIT = '(kg|g|lbs?|livres?|oz|ml|l)';
// « 6x222 mL », « 12 x 355 ml »
const MULTIPACK_RX = new RegExp(`(\\d+)\\s*[x×]\\s*${NUM}\\s*${UNIT}(?![a-z])`, 'gi');
// « 283-340 G », « 150/200G », « 400 - 655 ML », « 8 à 10 lb »
const RANGE_RX = new RegExp(`${NUM}\\s*(?:-|–|/|à|a|ou)\\s*${NUM}\\s*${UNIT}(?![a-z])`, 'gi');
// « 454 g », « 2L », « 1,36 kg », « sac de 10 lb »
const SIMPLE_RX = new RegExp(`${NUM}\\s*${UNIT}(?![a-z])`, 'gi');
// « 18 un. », « 12 oeufs », « paquet de 6 », « douzaine »
const COUNT_RX = /(\d+)\s*(?:un\b\.?|unités?|unites?|oeufs|œufs|pqt|portions?|tranches?|rouleaux|sachets?|capsules?)|(?:paquet|paq\.?|emballage|bo[iî]te|caisse)\s+de\s+(\d+)|\b(douzaine)\b/i;

const toNumber = (s) => parseFloat(String(s).replace(',', '.'));

function sizeFromMatch(qty, unitRaw) {
  const unit = unitRaw.toLowerCase();
  if (MASS_UNITS[unit] !== undefined) return { dimension: 'mass', size: qty * MASS_UNITS[unit] };
  if (VOLUME_UNITS[unit] !== undefined) return { dimension: 'volume', size: qty * VOLUME_UNITS[unit] };
  return null;
}

/** Tous les formats trouvés dans un texte, avec leur position. */
function findSizes(text) {
  const found = [];
  const taken = [];
  const overlaps = (start, end) => taken.some(([s, e]) => start < e && end > s);
  const push = (m, size, approx) => {
    const start = m.index;
    const end = m.index + m[0].length;
    if (!size || overlaps(start, end) || !(size.size > 0)) return;
    taken.push([start, end]);
    found.push({ ...size, approx, index: start });
  };

  for (const m of text.matchAll(MULTIPACK_RX)) {
    const s = sizeFromMatch(toNumber(m[2]), m[3]);
    if (s) push(m, { ...s, size: s.size * parseInt(m[1], 10) }, false);
  }
  for (const m of text.matchAll(RANGE_RX)) {
    // Fourchette de formats au même prix : on prend le plus petit (prix unitaire le plus prudent)
    const lo = Math.min(toNumber(m[1]), toNumber(m[2]));
    push(m, sizeFromMatch(lo, m[3]), true);
  }
  for (const m of text.matchAll(SIMPLE_RX)) {
    push(m, sizeFromMatch(toNumber(m[1]), m[2]), false);
  }
  return found.sort((a, b) => a.index - b.index);
}

function findCount(text) {
  const m = text.match(COUNT_RX);
  if (!m) return null;
  const n = m[3] ? 12 : parseInt(m[1] || m[2], 10);
  return n >= 1 && n <= 500 ? n : null;
}

/** Choisit, dans un nom à plusieurs produits, le format qui suit le produit cherché. */
function pickSize(sizes, text, queryTokens = []) {
  if (!sizes.length) return null;
  if (sizes.length === 1 || !queryTokens.length) return sizes[0];
  const lower = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  const tokenIdx = queryTokens
    .map((t) => lower.indexOf(t.length > 4 ? t.slice(0, -1) : t))
    .filter((i) => i >= 0);
  if (!tokenIdx.length) return sizes[0];
  const at = Math.min(...tokenIdx);
  return sizes.find((s) => s.index >= at) || sizes[sizes.length - 1];
}

/**
 * Mesure d'une offre.
 * @returns {{dimension: 'mass'|'volume'|'count', baseUnit: 'kg'|'L'|'un', perBase: number,
 *   size: number|null, soldByWeight: boolean, sizeKnown: boolean, approx: boolean}}
 */
export function parseMeasure(offer, { queryTokens = [] } = {}) {
  const price = Number(offer.price);
  if (!(price > 0)) return null;

  const priceText = `${offer.unit || ''} ${offer.priceText || ''} ${offer.postText || ''}`.toLowerCase();
  if (/\/\s*100\s*g/.test(priceText)) {
    return { dimension: 'mass', baseUnit: 'kg', perBase: price * 10, size: null, soldByWeight: true, sizeKnown: true, approx: false };
  }
  // « /lb » avant « /kg » : quand les deux sont affichés, le gros prix est au lb
  if (/\/\s*lb|\blb\b|livre/.test(priceText)) {
    return { dimension: 'mass', baseUnit: 'kg', perBase: price / LB_IN_KG, size: null, soldByWeight: true, sizeKnown: true, approx: false };
  }
  if (/\/\s*kg|\bkg\b/.test(priceText)) {
    return { dimension: 'mass', baseUnit: 'kg', perBase: price, size: null, soldByWeight: true, sizeKnown: true, approx: false };
  }

  // Nom en français d'abord (avant « | English »), puis le nom complet
  const fullName = String(offer.name || '');
  const name = fullName.split('|')[0];
  const description = String(offer.description || '');

  const size =
    pickSize(findSizes(description), description) ||
    pickSize(findSizes(name), name, queryTokens) ||
    pickSize(findSizes(fullName), fullName, queryTokens);
  if (size) {
    const baseUnit = size.dimension === 'mass' ? 'kg' : 'L';
    return {
      dimension: size.dimension,
      baseUnit,
      perBase: price / size.size,
      size: size.size,
      soldByWeight: false,
      sizeKnown: true,
      approx: size.approx,
    };
  }

  // Description réduite à un nombre (« 12 », « Calibre gros\n18 ») = nombre d'unités
  const bareCount = description.match(/(?:^|\n)\s*(\d{1,3})\s*(?:\n|$)/);
  const count = findCount(description) || findCount(name) || (bareCount ? parseInt(bareCount[1], 10) : null);
  if (count) {
    return { dimension: 'count', baseUnit: 'un', perBase: price / count, size: count, soldByWeight: false, sizeKnown: true, approx: false };
  }

  // Format inconnu : prix à l'article
  return { dimension: 'count', baseUnit: 'un', perBase: price, size: 1, soldByWeight: false, sizeKnown: false, approx: true };
}

const fmtMoney = (n) => `${n.toFixed(2).replace('.', ',')} $`;

/** « 11,00 $/kg », « 2,50 $/L », « 0,33 $/unité ». */
export function formatUnitPrice(measure) {
  if (!measure) return null;
  if (measure.dimension === 'mass') {
    // Au Québec, la viande et les fruits et légumes s'affichent aussi au lb
    const perLb = measure.perBase * LB_IN_KG;
    return `${fmtMoney(measure.perBase)}/kg (${fmtMoney(perLb)}/lb)`;
  }
  if (measure.dimension === 'volume') return `${fmtMoney(measure.perBase)}/L`;
  return measure.sizeKnown ? `${fmtMoney(measure.perBase)}/unité` : null;
}

/** « 454 g », « 2 L », « 18 unités », « 1 kg ». */
export function formatAmount(amount, dimension) {
  if (dimension === 'mass') {
    return amount < 1 ? `${Math.round(amount * 1000)} g` : `${String(+amount.toFixed(2)).replace('.', ',')} kg`;
  }
  if (dimension === 'volume') {
    return amount < 1 ? `${Math.round(amount * 1000)} ml` : `${String(+amount.toFixed(2)).replace('.', ',')} L`;
  }
  return `${Math.round(amount)} unité${amount >= 2 ? 's' : ''}`;
}
