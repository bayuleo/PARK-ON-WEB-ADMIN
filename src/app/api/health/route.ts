import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Cek kesehatan web admin (dipakai scripts/dev-server-up.sh dan pemantauan).
 * `backend` menunjukkan apakah API Park-On bisa dijangkau dari server web admin.
 */
export async function GET() {
  let backend: "ok" | "down" = "down";
  const api = process.env.PARKON_API_URL?.replace(/\/+$/, "");
  if (api) {
    try {
      const r = await fetch(`${api}/readyz`, { cache: "no-store", signal: AbortSignal.timeout(3000) });
      backend = r.ok ? "ok" : "down";
    } catch {
      backend = "down";
    }
  }
  return NextResponse.json({
    status: "ok",
    version: process.env.PARKON_WEB_VERSION ?? "dev",
    backend,
  });
}
