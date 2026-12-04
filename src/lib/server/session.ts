import "server-only";

import type { NextRequest, NextResponse } from "next/server";
import type { components } from "@/api/schema";

/**
 * Sesi web admin disimpan di dua cookie httpOnly. Browser tidak pernah melihat token,
 * jadi XSS tidak bisa mencurinya. Semua panggilan API lewat route handler Next.js
 * (`/api/backend/...`) yang menempelkan token akses dan melakukan refresh.
 */
export const ACCESS_COOKIE = "po_access";
export const REFRESH_COOKIE = "po_refresh";

export type TokenPair = components["schemas"]["TokenPair"];

export function apiBaseUrl(): string {
  const url = process.env.PARKON_API_URL;
  if (!url) throw new Error("PARKON_API_URL belum diisi (lihat .env.example)");
  return url.replace(/\/+$/, "");
}

/** Cookie Secure hanya jika diakses lewat HTTPS; dev server kantor masih HTTP. */
function isHttps(req: NextRequest): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return req.nextUrl.protocol === "https:";
}

function secondsUntil(iso: string | undefined, fallback: number): number {
  if (!iso) return fallback;
  const s = Math.floor((Date.parse(iso) - Date.now()) / 1000);
  return Number.isFinite(s) && s > 0 ? s : fallback;
}

export function setSessionCookies(req: NextRequest, res: NextResponse, t: TokenPair) {
  const base = { httpOnly: true, sameSite: "lax" as const, secure: isHttps(req), path: "/" };
  res.cookies.set(ACCESS_COOKIE, t.access_token ?? "", {
    ...base,
    // Cookie hilang sedikit sebelum token kedaluwarsa, supaya refresh dilakukan lebih awal.
    maxAge: Math.max(secondsUntil(t.access_expires_at, 15 * 60) - 30, 1),
  });
  res.cookies.set(REFRESH_COOKIE, t.refresh_token ?? "", {
    ...base,
    maxAge: secondsUntil(t.refresh_expires_at, 30 * 24 * 3600),
  });
}

export function clearSessionCookies(res: NextResponse) {
  res.cookies.set(ACCESS_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(REFRESH_COOKIE, "", { path: "/", maxAge: 0 });
}

export type RefreshResult =
  | { ok: true; tokens: TokenPair }
  | { ok: false; status: number; body: unknown };

/**
 * Refresh token sekali pakai (dirotasi). Dua request refresh dengan token yang sama:
 * yang kedua gagal 401. Karena itu refresh diserialkan per token di proses ini:
 * request yang datang bersamaan menunggu hasil yang sama, dan hasilnya disimpan
 * sebentar untuk request yang masih membawa cookie lama.
 *
 * Catatan: ini berlaku untuk satu proses Next.js. Jika nanti dijalankan beberapa
 * instance di belakang load balancer, pakai sticky session atau simpan hasil di Redis.
 */
const inflight = new Map<string, Promise<RefreshResult>>();
const recent = new Map<string, { result: RefreshResult; at: number }>();
const RECENT_TTL_MS = 60_000;

export function refreshTokens(refreshToken: string): Promise<RefreshResult> {
  const now = Date.now();
  for (const [k, v] of recent) if (now - v.at > RECENT_TTL_MS) recent.delete(k);

  const cached = recent.get(refreshToken);
  if (cached && stillUsable(cached.result)) return Promise.resolve(cached.result);

  let p = inflight.get(refreshToken);
  if (!p) {
    p = doRefresh(refreshToken).then((result) => {
      recent.set(refreshToken, { result, at: Date.now() });
      inflight.delete(refreshToken);
      return result;
    });
    inflight.set(refreshToken, p);
  }
  return p;
}

/** Hasil sukses hanya dipakai ulang selama token aksesnya belum hampir kedaluwarsa. */
function stillUsable(r: RefreshResult): boolean {
  if (!r.ok) return true;
  const exp = Date.parse(r.tokens.access_expires_at ?? "");
  return Number.isFinite(exp) ? exp - Date.now() > 30_000 : false;
}

async function doRefresh(refreshToken: string): Promise<RefreshResult> {
  try {
    const res = await fetch(`${apiBaseUrl()}/v1/auth/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    const body = await res.json().catch(() => null);
    if (res.ok) return { ok: true, tokens: body as TokenPair };
    return { ok: false, status: res.status, body };
  } catch {
    return {
      ok: false,
      status: 502,
      body: { code: "backend_unreachable", message: "Server Park-On tidak bisa dihubungi" },
    };
  }
}

/** Kegagalan refresh yang berarti sesi memang berakhir (bukan gangguan jaringan). */
export function isSessionEnded(r: RefreshResult): boolean {
  return !r.ok && (r.status === 401 || r.status === 403);
}

/** Untuk test. */
export function _resetRefreshCache() {
  inflight.clear();
  recent.clear();
}
