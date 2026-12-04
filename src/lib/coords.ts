export type LatLng = { lat: number; lng: number };

/** Sama dengan geo.ValidCoord di backend: rentang valid dan bukan (0, 0). */
export function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * Membaca koordinat yang ditempel dari Google Maps / WhatsApp, mis.
 * "-8.130100, 112.572700", "-8,1301 112,5727" (desimal koma), atau URL
 * "https://maps.google.com/?q=-8.1301,112.5727" / ".../@-8.1301,112.5727,17z".
 * Mengembalikan null jika tidak bisa dibaca atau di luar rentang.
 */
export function parseCoordinates(input: string): LatLng | null {
  const s = input.trim();
  if (!s) return null;

  const at = s.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const q = s.match(/[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i);
  let pair: [string, string] | null = null;
  if (at) pair = [at[1], at[2]];
  else if (q) pair = [q[1], q[2]];
  else {
    // "lat, lng" dengan titik desimal, atau "lat lng" / "lat; lng" dengan koma desimal.
    const dot = s.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
    const comma = s.match(/^(-?\d+(?:,\d+)?)\s*[;\s]\s*(-?\d+(?:,\d+)?)$/);
    if (dot) pair = [dot[1], dot[2]];
    else if (comma) pair = [comma[1].replace(",", "."), comma[2].replace(",", ".")];
  }
  if (!pair) return null;

  const lat = Number(pair[0]);
  const lng = Number(pair[1]);
  return isValidCoord(lat, lng) ? { lat, lng } : null;
}

/** 6 desimal ≈ 11 cm; cukup untuk titik parkir. */
export function roundCoord(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
