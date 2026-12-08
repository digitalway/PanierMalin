/**
 * Référentiel des bannières d'épicerie du Grand Montréal (Montréal, Rive-Sud, Rive-Nord).
 * Les adresses et coordonnées des succursales proviennent EXCLUSIVEMENT
 * d'OpenStreetMap (server/data/osmMontrealStores.json) — aucune adresse codée manuellement.
 */

export const GROCERY_BANNERS = {
  maxi: {
    id: 'maxi',
    name: 'Maxi',
    color: '#0055A5',
    badgeBg: '#DBEAFE',
    badgeText: '#1E40AF',
    regularPriceFactor: 0.92,
    flippAliases: ['maxi', 'maxi & cie'],
    osmAliases: ['maxi', 'maxi & cie'],
  },
  superc: {
    id: 'superc',
    name: 'Super C',
    color: '#E31837',
    badgeBg: '#FEE2E2',
    badgeText: '#991B1B',
    regularPriceFactor: 0.92,
    flippAliases: ['super c'],
    osmAliases: ['super c'],
  },
  iga: {
    id: 'iga',
    name: 'IGA',
    color: '#C8102E',
    badgeBg: '#FFE4E6',
    badgeText: '#9F1239',
    regularPriceFactor: 1.08,
    flippAliases: ['iga', 'iga extra'],
    osmAliases: ['iga', 'iga extra', 'marché iga'],
  },
  metro: {
    id: 'metro',
    name: 'Metro',
    color: '#D71920',
    badgeBg: '#FEE2E2',
    badgeText: '#B91C1C',
    regularPriceFactor: 1.07,
    flippAliases: ['metro', 'metro plus'],
    osmAliases: ['metro', 'metro plus', 'métro', 'métro plus'],
  },
  provigo: {
    id: 'provigo',
    name: 'Provigo',
    color: '#006847',
    badgeBg: '#D1FAE5',
    badgeText: '#065F46',
    regularPriceFactor: 1.06,
    flippAliases: ['provigo', 'provigo le marché'],
    osmAliases: ['provigo', 'provigo le marché'],
  },
  walmart: {
    id: 'walmart',
    name: 'Walmart',
    color: '#0071CE',
    badgeBg: '#E0F2FE',
    badgeText: '#075985',
    regularPriceFactor: 0.93,
    flippAliases: ['walmart', 'walmart supercentre'],
    osmAliases: ['walmart', 'walmart supercentre'],
  },
  adonis: {
    id: 'adonis',
    name: 'Adonis',
    color: '#00843D',
    badgeBg: '#DCFCE7',
    badgeText: '#166534',
    regularPriceFactor: 0.98,
    flippAliases: ['adonis', 'marché adonis'],
    osmAliases: ['adonis', 'marché adonis'],
  },
  pa: {
    id: 'pa',
    name: 'Supermarché PA',
    color: '#F59E0B',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    regularPriceFactor: 0.94,
    flippAliases: ['supermarche pa', 'supermarché pa', 'pa nature'],
    osmAliases: ['supermarché pa', 'supermarche pa', 'pa nature'],
  },
  tigregeant: {
    id: 'tigregeant',
    name: 'Tigre Géant',
    color: '#D97706',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    regularPriceFactor: 0.93,
    flippAliases: ['tigre géant', 'giant tiger'],
    osmAliases: ['tigre géant', 'giant tiger'],
  },
  tradition: {
    id: 'tradition',
    name: 'Marchés Tradition',
    color: '#15803D',
    badgeBg: '#DCFCE7',
    badgeText: '#166534',
    regularPriceFactor: 1.04,
    flippAliases: ['les marchés tradition', 'marché tradition'],
    osmAliases: ['marché tradition', 'les marchés tradition'],
  },
  kimphat: {
    id: 'kimphat',
    name: 'Kim Phat',
    color: '#DC2626',
    badgeBg: '#FEE2E2',
    badgeText: '#991B1B',
    regularPriceFactor: 0.91,
    flippAliases: ['kim phat'],
    osmAliases: ['kim phat', 'marché kim phat'],
  },
  avril: {
    id: 'avril',
    name: 'Avril',
    color: '#65A30D',
    badgeBg: '#ECFCCB',
    badgeText: '#3F6212',
    regularPriceFactor: 1.14,
    flippAliases: ['avril supermarché santé', 'avril'],
    osmAliases: ['avril', 'avril supermarché santé'],
  },
  pasquier: {
    id: 'pasquier',
    name: 'Pasquier',
    color: '#EA580C',
    badgeBg: '#FFEDD5',
    badgeText: '#9A3412',
    regularPriceFactor: 0.95,
    flippAliases: ['pasquier', 'alimentation pasquier'],
    osmAliases: ['pasquier', 'alimentation pasquier'],
  },
  mayrand: {
    id: 'mayrand',
    name: 'Mayrand',
    color: '#7C3AED',
    badgeBg: '#EDE9FE',
    badgeText: '#5B21B6',
    regularPriceFactor: 0.95,
    flippAliases: ['mayrand'],
    osmAliases: ['mayrand', 'mayrand entrepôt'],
  },
  intermarche_lagoria: {
    id: 'intermarche_lagoria',
    name: "L'Intermarché Lagoria",
    color: '#B91C1C',
    badgeBg: '#FEE2E2',
    badgeText: '#991B1B',
    regularPriceFactor: 0.97,
    flippAliases: [
      "l'inter-marché international",
      "l'inter-marche international",
      'inter-marché international',
      "l'intermarché lagoria",
      'intermarché lagoria',
      'intermarche lagoria',
      'lagoria',
    ],
    osmAliases: ["l'intermarché lagoria", 'intermarché lagoria', "l'intermarché", 'lagoria'],
  },
  epilys: {
    id: 'epilys',
    name: 'Marché Épilys',
    color: '#0D9488',
    badgeBg: '#CCFBF1',
    badgeText: '#115E59',
    regularPriceFactor: 0.94,
    flippAliases: ['épilys', 'epilys', 'marché épilys', 'supermarché épilys', 'epilis'],
    osmAliases: ['épilys', 'epilys', 'marché épilys', 'supermarché épilys'],
  },
  atlas: {
    id: 'atlas',
    name: 'Marché Atlas',
    color: '#4338CA',
    badgeBg: '#E0E7FF',
    badgeText: '#3730A3',
    regularPriceFactor: 0.95,
    // Pas d'alias « atlas » seul : trop de faux positifs (ex. Princess Auto « Atlas »)
    flippAliases: ['marché atlas', 'marche atlas', 'atlas marché', 'atlas marche'],
    osmAliases: ['marché atlas', 'marche atlas', 'atlas marché', 'atlas marche'],
  },
};

export function normalizeBannerId(rawName = '') {
  const clean = rawName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (!clean) return null;

  for (const [id, banner] of Object.entries(GROCERY_BANNERS)) {
    const aliases = [...banner.flippAliases, ...banner.osmAliases];
    for (const alias of aliases) {
      const normAlias = alias
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (clean === normAlias || clean.startsWith(normAlias + ' ') || clean.includes(normAlias)) {
        // Éviter faux positifs sur les noms courts ("iga", "pa", "metro")
        if (normAlias === 'pa' && !/\bsupermarche pa\b|\bpa nature\b/.test(clean)) continue;
        if (normAlias === 'iga' && !/\biga\b/.test(clean)) continue;
        if (normAlias === 'metro' && !/\bmetro\b/.test(clean)) continue;
        if (normAlias === 'maxi' && !/\bmaxi\b/.test(clean)) continue;
        if (normAlias === 'avril' && !/\bavril\b/.test(clean)) continue;
        return id;
      }
    }
  }
  return null;
}

// Points de repère réels du Grand Montréal comme raccourcis de départ
export const LOCATION_PRESETS = [
  { id: 'mtl-plateau', label: 'Montréal — Plateau / Mont-Royal', address: 'Avenue du Mont-Royal & Rue Saint-Denis, Montréal, QC', postalCode: 'H2J1W9', lat: 45.5245, lng: -73.5818, zone: 'Montréal' },
  { id: 'mtl-rosemont', label: 'Montréal — Rosemont', address: 'Promenade Masson, Rosemont, Montréal, QC', postalCode: 'H1Y1X6', lat: 45.5482, lng: -73.5732, zone: 'Montréal' },
  { id: 'mtl-verdun', label: 'Montréal — Verdun', address: 'Rue Wellington, Verdun, Montréal, QC', postalCode: 'H4G1W7', lat: 45.4622, lng: -73.5679, zone: 'Montréal' },
  { id: 'rs-longueuil', label: 'Rive-Sud — Longueuil', address: 'Métro Longueuil–Université-de-Sherbrooke, Longueuil, QC', postalCode: 'J4K2T4', lat: 45.5253, lng: -73.5218, zone: 'Rive-Sud' },
  { id: 'rs-brossard', label: 'Rive-Sud — Brossard', address: 'Quartier DIX30, Brossard, QC', postalCode: 'J4Y0B3', lat: 45.4422, lng: -73.4384, zone: 'Rive-Sud' },
  { id: 'rs-boucherville', label: 'Rive-Sud — Boucherville', address: 'Centre-ville de Boucherville, QC', postalCode: 'J4B1B8', lat: 45.5912, lng: -73.4488, zone: 'Rive-Sud' },
  { id: 'rs-chateauguay', label: 'Rive-Sud — Châteauguay', address: 'Boulevard d’Anjou, Châteauguay, QC', postalCode: 'J6J2R3', lat: 45.3688, lng: -73.7263, zone: 'Rive-Sud' },
  { id: 'rn-laval', label: 'Rive-Nord — Laval', address: 'Carrefour Laval, Laval, QC', postalCode: 'H7T1C8', lat: 45.5702, lng: -73.7518, zone: 'Rive-Nord' },
  { id: 'rn-terrebonne', label: 'Rive-Nord — Terrebonne', address: 'Vieux-Terrebonne, Terrebonne, QC', postalCode: 'J6W3K9', lat: 45.6934, lng: -73.6352, zone: 'Rive-Nord' },
  { id: 'rn-blainville', label: 'Rive-Nord — Blainville', address: 'Boulevard Curé-Labelle, Blainville, QC', postalCode: 'J7C2N8', lat: 45.6712, lng: -73.8732, zone: 'Rive-Nord' },
  { id: 'rn-repentigny', label: 'Rive-Nord — Repentigny', address: 'Galeries Rive Nord, Repentigny, QC', postalCode: 'J6A5K7', lat: 45.7445, lng: -73.4571, zone: 'Rive-Nord' },
];
