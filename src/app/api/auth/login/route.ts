import { NextResponse, type NextRequest } from "next/server";
import { apiBaseUrl, setSessionCookies, type TokenPair } from "@/lib/server/session";

/**
 * Login web admin. Meneruskan ke `POST /v1/auth/login`, menyimpan token di cookie
 * httpOnly, dan hanya mengembalikan peran + tenant ke browser (tanpa token).
 * Error backend (401, 403, 409 tenant_required, 423) diteruskan apa adanya.
 */
export async function POST(req: NextRequest) {
  const input = await req.json().catch(() => null);
  if (!input || typeof input.identifier !== "string" || typeof input.password !== "string") {
    return NextResponse.json(
      { code: "invalid_body", message: "Email/nomor HP dan password wajib diisi" },
      { status: 400 },
    );
  }

  let res: Response;
  try {
    res = await fetch(`${apiBaseUrl()}/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifier: input.identifier.trim(),
        password: input.password,
        ...(input.tenant_slug ? { tenant_slug: String(input.tenant_slug).trim() } : {}),
      }),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { code: "backend_unreachable", message: "Server Park-On tidak bisa dihubungi" },
      { status: 502 },
    );
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    return NextResponse.json(
      body ?? { code: "login_failed", message: `Login gagal (HTTP ${res.status})` },
      { status: res.status },
    );
  }

  const tokens = body as TokenPair;
  const out = NextResponse.json({ tenant_id: tokens.tenant_id, roles: tokens.roles ?? [] });
  setSessionCookies(req, out, tokens);
  return out;
}
