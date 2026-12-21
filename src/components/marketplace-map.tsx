"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

const campus: L.LatLngExpression = [25.0359, 121.4325];

const pin = L.divIcon({
  className: "",
  html: '<span style="display:block;width:16px;height:16px;border-radius:999px;background:#6e243c;border:2px solid #fff;box-shadow:0 0 0 1px #6e243c"></span>',
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

export function MarketplaceMap({
  latitude,
  longitude,
  onPick,
}: {
  latitude: number | null;
  longitude: number | null;
  onPick: (latitude: number, longitude: number) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    if (!node.current || mapRef.current) return;
    const map = L.map(node.current, { scrollWheelZoom: false }).setView(campus, 16);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    map.on("click", (event: L.LeafletMouseEvent) => {
      onPickRef.current(event.latlng.lat, event.latlng.lng);
    });
    mapRef.current = map;
    const frame = window.requestAnimationFrame(() => map.invalidateSize());
    return () => {
      window.cancelAnimationFrame(frame);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || latitude === null || longitude === null) return;
    const point: L.LatLngExpression = [latitude, longitude];
    if (!markerRef.current) markerRef.current = L.marker(point, { icon: pin }).addTo(map);
    else markerRef.current.setLatLng(point);
    map.setView(point, Math.max(map.getZoom(), 16));
  }, [latitude, longitude]);

  return <div ref={node} className="relative z-0 mt-2 h-64 w-full overflow-hidden rounded-xl border border-border" />;
}
