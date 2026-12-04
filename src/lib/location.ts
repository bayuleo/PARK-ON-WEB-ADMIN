import type { Schemas } from "@/api/client";

type Location = Schemas["Location"];

export const KIND_LABEL: Record<Location["kind"], string> = {
  tju: "Tepi jalan umum (TJU)",
  kantong: "Kantong parkir",
  gedung: "Gedung parkir",
};

export const KIND_SHORT: Record<Location["kind"], string> = {
  tju: "TJU",
  kantong: "Kantong",
  gedung: "Gedung",
};

export const STATUS_META: Record<Location["status"], { label: string; color: string }> = {
  active: { label: "Aktif", color: "green" },
  inactive: { label: "Nonaktif", color: "default" },
  maintenance: { label: "Perbaikan", color: "orange" },
};

/** Tanpa koordinat, presensi jukir di lokasi ini ditolak (`location_no_coordinates`). */
export function hasCoordinates(l: Pick<Location, "lat" | "lng">): boolean {
  return typeof l.lat === "number" && typeof l.lng === "number";
}

/**
 * Aturan kode sama dengan backend (org.codeRe): 2-40 karakter, huruf besar, angka, _ atau -,
 * diawali huruf/angka. Backend juga mengubah kode ke huruf besar.
 */
export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;

/** Kabupaten Malang (Kepanjen) sebagai pusat peta awal. */
export const DEFAULT_CENTER: [number, number] = [-8.1301, 112.5727];

export function formatCoord(n: number | null | undefined): string {
  return typeof n === "number" ? n.toFixed(6) : "-";
}
