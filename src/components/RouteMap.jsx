import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Navigation, Share2, Copy, Check, ExternalLink } from 'lucide-react';
import {
  buildGoogleMapsRouteUrl,
  buildShareableItineraryText,
  copyTextToClipboard,
} from '../utils/shareRoute.js';

function createHomeIcon() {
  return L.divIcon({
    className: 'custom-map-pin',
    html: `<div style="
      width: 34px; height: 34px; border-radius: 9999px;
      background: #059669; color: white; border: 3px solid white;
      box-shadow: 0 4px 12px rgba(0,0,0,0.28);
      display: flex; align-items: center; justify-content: center;
      font-size: 15px; font-weight: 800;
    ">🏠</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });
}

function createStopIcon(order, color) {
  return L.divIcon({
    className: 'custom-map-pin',
    html: `<div style="
      width: 32px; height: 32px; border-radius: 9999px;
      background: ${color || '#0F172A'}; color: white; border: 3px solid white;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      display: flex; align-items: center; justify-content: center;
      font-size: 13px; font-weight: 800;
    ">${order}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
}

export default function RouteMap({ origin, scenario, routeGeometry, loadingRoute }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);

  const [roundTrip, setRoundTrip] = useState(true);
  const [copiedState, setCopiedState] = useState(null); // 'link' | 'itinerary' | null

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [origin?.lat || 45.5159, origin?.lng || -73.5829],
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || !origin || !scenario) return;

    group.clearLayers();

    const boundsPoints = [[origin.lat, origin.lng]];

    const coords = routeGeometry?.coordinates?.length
      ? routeGeometry.coordinates
      : [
          [origin.lat, origin.lng],
          ...scenario.stops.map((s) => [s.lat, s.lng]),
          [origin.lat, origin.lng],
        ];

    const isRealRoad = routeGeometry?.source === 'osrm';
    L.polyline(coords, {
      color: '#059669',
      weight: isRealRoad ? 5 : 3.5,
      opacity: 0.85,
      dashArray: isRealRoad ? null : '8 8',
    }).addTo(group);

    L.marker([origin.lat, origin.lng], { icon: createHomeIcon() })
      .bindPopup(
        `<div style="font-family: Inter, sans-serif; min-width: 180px;">
          <div style="font-weight: 800; color: #065F46; margin-bottom: 2px;">Départ / Retour</div>
          <div style="font-size: 12px; color: #334155;">${origin.shortAddress || origin.address}</div>
        </div>`
      )
      .addTo(group);

    scenario.stops.forEach((stop) => {
      boundsPoints.push([stop.lat, stop.lng]);
      const itemsHtml = stop.items
        .slice(0, 5)
        .map(
          (it) =>
            `<li style="font-size: 11px; color: #334155;">${it.quantity}× ${it.label} — <strong>${it.lineTotal.toFixed(2)} $</strong></li>`
        )
        .join('');
      const moreHtml =
        stop.items.length > 5
          ? `<li style="font-size: 11px; color: #64748B;">+ ${stop.items.length - 5} autre(s) article(s)</li>`
          : '';

      L.marker([stop.lat, stop.lng], { icon: createStopIcon(stop.order, stop.color) })
        .bindPopup(
          `<div style="font-family: Inter, sans-serif; min-width: 210px;">
            <div style="font-weight: 800; color: ${stop.color}; margin-bottom: 2px;">
              Arrêt #${stop.order} — ${stop.branchName}
            </div>
            <div style="font-size: 11px; color: #475569; margin-bottom: 6px;">${stop.address}</div>
            <ul style="margin: 0 0 6px 14px; padding: 0;">${itemsHtml}${moreHtml}</ul>
            <div style="font-size: 12px; font-weight: 700; color: #059669; border-top: 1px solid #E2E8F0; padding-top: 4px;">
              Sous-total : ${stop.subtotal.toFixed(2)} $
            </div>
          </div>`
        )
        .addTo(group);
    });

    if (boundsPoints.length > 1) {
      map.fitBounds(boundsPoints, { padding: [42, 42], maxZoom: 14 });
    } else {
      map.setView([origin.lat, origin.lng], 13);
    }

    setTimeout(() => map.invalidateSize(), 120);
  }, [origin, scenario, routeGeometry]);

  const googleMapsUrl = buildGoogleMapsRouteUrl(origin, scenario?.stops, { roundTrip });

  const flashCopied = (type) => {
    setCopiedState(type);
    setTimeout(() => setCopiedState(null), 2400);
  };

  const handleCopyMapsLink = async () => {
    if (!googleMapsUrl) return;
    try {
      await copyTextToClipboard(googleMapsUrl);
      flashCopied('link');
    } catch {}
  };

  const handleShareFullItinerary = async () => {
    if (!googleMapsUrl) return;
    const text = buildShareableItineraryText(origin, scenario, { roundTrip });
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Trajet PanierMalin MTL (${scenario.storeNames.join(' → ')})`,
          text,
          url: googleMapsUrl,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await copyTextToClipboard(text);
      flashCopied('itinerary');
    } catch {}
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Itinéraire routier optimal ({scenario?.storeNames?.join(' → ')})
            </h3>
            <p className="text-[11px] text-slate-500">
              Boucle aller-retour : {scenario?.totalDistanceKm?.toFixed(1)} km · ~
              {Math.round(scenario?.drivingMinutes || 0)} min de conduite
            </p>
          </div>
          {loadingRoute && (
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              Calcul du tracé...
            </span>
          )}
        </div>

        {/* Barre d'export & partage Google Maps */}
        {googleMapsUrl && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
              >
                <Navigation className="h-3.5 w-3.5" />
                Ouvrir dans Google Maps
                <ExternalLink className="h-3 w-3 opacity-80" />
              </a>

              <button
                type="button"
                onClick={handleCopyMapsLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                {copiedState === 'link' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Lien Maps copié !</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                    Copier lien Maps
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleShareFullItinerary}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                {copiedState === 'itinerary' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    Trajet + liste copiés !
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5 text-emerald-700" />
                    Partager trajet + liste
                  </>
                )}
              </button>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600">
              <input
                type="checkbox"
                checked={roundTrip}
                onChange={(e) => setRoundTrip(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Inclure le retour maison
            </label>
          </div>
        )}
      </div>

      <div ref={mapContainerRef} className="h-[340px] w-full sm:h-[380px]" />
    </div>
  );
}
