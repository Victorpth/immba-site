"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

const campus: L.LatLngExpression = [25.0359, 121.4325];

const pin = L.divIcon({
  className: "",
  html: '<span style="display:block;width:22px;height:22px;border-radius:999px;background:#E07A3D;border:3px solid #fff;box-shadow:0 2px 8px rgba(27,36,51,.35)"></span>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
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

  return (
    <div
      ref={node}
      className="relative z-0 mt-3 h-[22rem] w-full overflow-hidden rounded-3xl border border-[#D5E3E1] shadow-[0_10px_30px_rgba(27,36,51,0.08)]"
    />
  );
}
