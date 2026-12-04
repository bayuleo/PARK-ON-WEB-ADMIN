"use client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { roundCoord as round, type LatLng } from "@/lib/coords";
import { DEFAULT_CENTER } from "@/lib/location";

/** Ikon pin dari CSS, supaya tidak bergantung pada gambar ikon bawaan Leaflet. */
const pinIcon = L.divIcon({
  className: "",
  html: `<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;background:#0b6e4f;
    transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)"></div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 26],
});

function ClickToSet({ onChange, readOnly }: { onChange: (p: LatLng) => void; readOnly?: boolean }) {
  useMapEvents({
    click(e) {
      if (!readOnly) onChange({ lat: round(e.latlng.lat), lng: round(e.latlng.lng) });
    },
  });
  return null;
}

/** Geser peta ke titik saat titik berubah dari luar (input manual, "lokasi saya"). */
function FollowPoint({ point }: { point: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (!point) return;
    if (!map.getBounds().pad(-0.2).contains([point.lat, point.lng])) {
      map.setView([point.lat, point.lng], Math.max(map.getZoom(), 16));
    }
  }, [map, point]);
  return null;
}

export default function MapPicker({
  value,
  radius,
  onChange,
  readOnly,
  height = 360,
}: {
  value: LatLng | null;
  radius?: number;
  onChange?: (p: LatLng) => void;
  readOnly?: boolean;
  height?: number;
}) {
  const center = useMemo<[number, number]>(
    () => (value ? [value.lat, value.lng] : DEFAULT_CENTER),
    // Pusat awal saja; perpindahan berikutnya ditangani FollowPoint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <MapContainer
      center={center}
      zoom={value ? 17 : 13}
      style={{ height, width: "100%", borderRadius: 8, zIndex: 0 }}
      scrollWheelZoom
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <ClickToSet onChange={(p) => onChange?.(p)} readOnly={readOnly} />
      <FollowPoint point={value} />
      {value && (
        <>
          <Marker
            position={[value.lat, value.lng]}
            icon={pinIcon}
            draggable={!readOnly}
            eventHandlers={{
              dragend(e) {
                const ll = (e.target as L.Marker).getLatLng();
                onChange?.({ lat: round(ll.lat), lng: round(ll.lng) });
              },
            }}
          />
          {radius ? (
            <Circle
              center={[value.lat, value.lng]}
              radius={radius}
              pathOptions={{ color: "#0b6e4f", fillColor: "#0b6e4f", fillOpacity: 0.12, weight: 2 }}
            />
          ) : null}
        </>
      )}
    </MapContainer>
  );
}
