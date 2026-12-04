"use client";

import { AimOutlined, CloseOutlined } from "@ant-design/icons";
import { App, Button, Flex, Input, Skeleton, Typography } from "antd";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { parseCoordinates, roundCoord as round, type LatLng } from "@/lib/coords";

// Leaflet butuh `window`, jadi peta hanya dirender di browser.
const MapPicker = dynamic(() => import("./MapPicker"), {
  ssr: false,
  loading: () => <Skeleton.Node active style={{ width: "100%", height: 360 }} />,
});

function fmt(p: LatLng | null | undefined): string {
  return p ? `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}` : "";
}

/**
 * Input titik lokasi untuk Form antd (`value`/`onChange`).
 * Titik bisa dipilih dengan klik/geser pin di peta, ditempel dari Google Maps,
 * atau diambil dari GPS perangkat.
 */
export function CoordinateField({
  value,
  onChange,
  radius,
  readOnly,
}: {
  value?: LatLng | null;
  onChange?: (v: LatLng | null) => void;
  radius?: number;
  readOnly?: boolean;
}) {
  const { message } = App.useApp();
  const [text, setText] = useState(fmt(value));
  const [locating, setLocating] = useState(false);

  useEffect(() => setText(fmt(value)), [value]);

  function commitText() {
    if (!text.trim()) {
      onChange?.(null);
      return;
    }
    const p = parseCoordinates(text);
    if (p) onChange?.({ lat: round(p.lat), lng: round(p.lng) });
    else {
      message.error("Koordinat tidak terbaca. Contoh: -8.130100, 112.572700");
      setText(fmt(value));
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      message.error("Browser ini tidak mendukung GPS");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange?.({ lat: round(pos.coords.latitude), lng: round(pos.coords.longitude) });
        message.success(`Titik diambil dari GPS (akurasi ±${Math.round(pos.coords.accuracy)} m)`);
      },
      (err) => {
        setLocating(false);
        message.error(
          err.code === err.PERMISSION_DENIED
            ? "Izin lokasi ditolak browser"
            : "Lokasi perangkat tidak bisa diambil",
        );
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  return (
    <div>
      {!readOnly && (
        <Flex gap={8} wrap style={{ marginBottom: 8 }}>
          <Input
            className="mono"
            style={{ flex: "1 1 260px" }}
            placeholder="Klik peta, atau tempel koordinat / link Google Maps"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={commitText}
            onPressEnter={(e) => {
              e.preventDefault();
              commitText();
            }}
            allowClear={{ clearIcon: <CloseOutlined /> }}
          />
          <Button icon={<AimOutlined />} onClick={useMyLocation} loading={locating}>
            Lokasi saya
          </Button>
        </Flex>
      )}
      <MapPicker value={value ?? null} radius={radius} onChange={(p) => onChange?.(p)} readOnly={readOnly} />
      {!readOnly && (
        <Typography.Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: 6 }}>
          Klik peta untuk menaruh pin, geser pin untuk merapikan. Lingkaran = radius presensi jukir.
        </Typography.Text>
      )}
    </div>
  );
}
