"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo } from "react";
import {
  Circle,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { circleBounds } from "@/lib/geo";
import type { MapPoint } from "@/lib/types";

export interface MapCanvasProps {
  center: { lat: number; lng: number };
  radiusM?: number;
  mode: "picker" | "display";
  points?: MapPoint[];
  picked?: { lat: number; lng: number } | null;
  onPick?: (lat: number, lng: number) => void;
  zoom?: number;
}

const GEOAPIFY_TILE_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;

const TILE_URL = GEOAPIFY_TILE_KEY
  ? `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${GEOAPIFY_TILE_KEY}`
  : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const ATTRIBUTION = GEOAPIFY_TILE_KEY
  ? 'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> | &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors | &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a>'
  : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

const PIN_ICON = L.divIcon({
  className: "mp-marker",
  html: '<div class="mp-pin"><span class="mp-pin-core"></span></div>',
  iconSize: [36, 36],
  iconAnchor: [18, 44],
  popupAnchor: [0, -42],
});

const ANCHOR_ICON = L.divIcon({
  className: "mp-marker",
  html: '<div class="mp-dot mp-dot-anchor"><span class="mp-dot-inner"></span></div>',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
  popupAnchor: [0, -12],
});

const COMPETITOR_ICON = L.divIcon({
  className: "mp-marker",
  html: '<div class="mp-dot mp-dot-competitor"><span class="mp-dot-inner"></span></div>',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
  popupAnchor: [0, -12],
});

function formatDistance(m?: number): string {
  if (typeof m !== "number") return "";
  if (m < 1000) return `${Math.round(m / 10) * 10} m away`;
  return `${(m / 1000).toFixed(1)} km away`;
}

function ClickPicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function FitToRadius({
  lat,
  lng,
  radiusM,
}: {
  lat: number;
  lng: number;
  radiusM: number;
}) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(circleBounds(lat, lng, radiusM), {
      padding: [26, 26],
      animate: true,
      duration: 0.45,
    });
  }, [lat, lng, radiusM, map]);
  return null;
}

export default function MapCanvas({
  center,
  radiusM = 1000,
  mode,
  points = [],
  picked = null,
  onPick,
  zoom,
}: MapCanvasProps) {
  const isPicker = mode === "picker";
  const pinPosition = isPicker ? picked : center;

  const visiblePoints = useMemo(() => points.slice(0, 90), [points]);

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom ?? (isPicker ? (picked ? 14 : 12) : 14)}
      scrollWheelZoom={false}
      dragging
      touchZoom
      doubleClickZoom={!isPicker}
      zoomControl
      attributionControl
      style={{ width: "100%", height: "100%" }}
    >
      <TileLayer url={TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />

      {isPicker && onPick ? <ClickPicker onPick={onPick} /> : null}

      {!isPicker ? (
        <>
          <FitToRadius lat={center.lat} lng={center.lng} radiusM={radiusM} />
          <Circle
            center={[center.lat, center.lng]}
            radius={radiusM}
            pathOptions={{
              color: "#0b4f9c",
              weight: 1.6,
              opacity: 0.75,
              fillColor: "#1668c4",
              fillOpacity: 0.07,
              dashArray: "6 6",
            }}
          />
        </>
      ) : null}

      {visiblePoints.map((point) => (
        <Marker
          key={point.id}
          position={[point.lat, point.lng]}
          icon={point.kind === "competitor" ? COMPETITOR_ICON : ANCHOR_ICON}
        >
          <Popup>
            <strong>{point.name}</strong>
            <br />
            <span style={{ color: "#5d6b82" }}>
              {point.kind === "competitor" ? "Direct competitor" : "Demand anchor"}
              {point.distanceM ? ` · ${formatDistance(point.distanceM)}` : ""}
            </span>
          </Popup>
        </Marker>
      ))}

      {pinPosition ? (
        <Marker
          position={[pinPosition.lat, pinPosition.lng]}
          icon={PIN_ICON}
          draggable={isPicker}
          eventHandlers={
            isPicker && onPick
              ? {
                  dragend(event) {
                    const latlng = (event.target as L.Marker).getLatLng();
                    onPick(latlng.lat, latlng.lng);
                  },
                }
              : undefined
          }
          zIndexOffset={1000}
        >
          {!isPicker ? (
            <Popup>
              <strong>{isPicker ? "Selected location" : "Analysed location"}</strong>
              <br />
              <span style={{ color: "#5d6b82" }}>
                {center.lat.toFixed(4)}, {center.lng.toFixed(4)}
              </span>
            </Popup>
          ) : null}
        </Marker>
      ) : null}
    </MapContainer>
  );
}
