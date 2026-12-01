/**
 * Génère une URL officielle Google Maps Directions multi-arrêts (desktop & mobile)
 * ainsi qu'un texte de partage complet (arrêts, liste d'achats, coût essence et lien).
 */

function formatCoord(point) {
  return `${Number(point.lat).toFixed(6)},${Number(point.lng).toFixed(6)}`;
}

/**
 * Formate un point pour Google Maps en privilégiant l'adresse civique exacte
 * (évite que Google Maps inverse-géocode des coordonnées GPS vers un numéro voisin ex: 311 -> 307).
 */
function formatOriginForMaps(origin) {
  const raw = String(origin?.shortAddress || origin?.address || '').trim();
  if (!raw) return formatCoord(origin);

  const hasProvinceOrCountry = /\b(qc|qu[eé]bec|canada)\b/i.test(raw);
  const withRegion = hasProvinceOrCountry ? raw : `${raw}, QC, Canada`;

  // Ajouter le code postal s'il n'est pas déjà présent pour une précision maximale
  const pc = String(origin?.postalCode || '').trim();
  if (pc && !withRegion.replace(/\s+/g, '').toUpperCase().includes(pc.replace(/\s+/g, '').toUpperCase())) {
    return `${withRegion}, ${pc}`;
  }
  return withRegion;
}

function formatStopForMaps(stop) {
  const addr = String(stop?.address || '').trim();
  if (!addr) return formatCoord(stop);

  // Inclure le nom de la bannière + adresse civique complète pour que Google Maps affiche le vrai magasin
  const label = String(stop?.bannerName || stop?.branchName || '').trim();
  if (label && !addr.toLowerCase().includes(label.toLowerCase())) {
    return `${label}, ${addr}`;
  }
  return addr;
}

/**
 * Construit le lien Google Maps Directions pour l'itinéraire calculé.
 * - roundTrip = true  : Départ -> Arrêt 1 -> ... -> Arrêt N -> Départ (boucle complète)
 * - roundTrip = false : Départ -> Arrêt 1 -> ... -> Arrêt N (aller simple jusqu'au dernier magasin)
 */
export function buildGoogleMapsRouteUrl(origin, stops = [], { roundTrip = true } = {}) {
  if (!origin || !Array.isArray(stops) || stops.length === 0) {
    return null;
  }

  const originParam = formatOriginForMaps(origin);
  let destinationParam;
  let waypoints = [];

  if (roundTrip) {
    destinationParam = originParam;
    waypoints = stops.map(formatStopForMaps);
  } else {
    destinationParam = formatStopForMaps(stops[stops.length - 1]);
    waypoints = stops.slice(0, -1).map(formatStopForMaps);
  }

  const params = new URLSearchParams({
    api: '1',
    origin: originParam,
    destination: destinationParam,
    travelmode: 'driving',
  });

  if (waypoints.length > 0) {
    params.set('waypoints', waypoints.join('|'));
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Construit un résumé lisible (SMS / WhatsApp / Messenger / Courriel) avec
 * les arrêts dans l'ordre optimal, la liste d'articles et le lien Google Maps.
 */
export function buildShareableItineraryText(origin, scenario, { roundTrip = true } = {}) {
  if (!origin || !scenario) return '';

  const mapsUrl = buildGoogleMapsRouteUrl(origin, scenario.stops, { roundTrip });
  const lines = [
    `🛒 Itinéraire PanierMalin MTL — ${scenario.storeNames.join(' → ')}`,
    `💰 Total : ${scenario.totalCost.toFixed(2)} $ (Épicerie ${scenario.groceryCost.toFixed(2)} $ + Essence ${scenario.fuelCost.toFixed(2)} $)`,
    `🚗 Trajet : ${scenario.totalDistanceKm.toFixed(1)} km (~${Math.round(scenario.drivingMinutes || 0)} min)`,
    '',
    `📍 Départ : ${origin.shortAddress || origin.address}`,
  ];

  for (const stop of scenario.stops) {
    lines.push(`${stop.order}. ${stop.branchName} — ${stop.address} (${stop.subtotal.toFixed(2)} $)`);
    const itemSummary = stop.items
      .map((it) => `   • ${it.quantity}× ${it.label} (${it.lineTotal.toFixed(2)} $)`)
      .join('\n');
    if (itemSummary) lines.push(itemSummary);
  }

  if (roundTrip) {
    lines.push(`🏁 Retour au point de départ`);
  }

  if (mapsUrl) {
    lines.push('', `🗺️ Ouvrir l'itinéraire dans Google Maps :`, mapsUrl);
  }

  return lines.join('\n');
}

/**
 * Copie un texte dans le presse-papiers avec fallback compatible tous navigateurs.
 */
export async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  return ok;
}
