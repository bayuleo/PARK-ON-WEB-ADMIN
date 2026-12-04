import { NextResponse, type NextRequest } from "next/server";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  apiBaseUrl,
  clearSessionCookies,
  isSessionEnded,
  refreshTokens,
  setSessionCookies,
  type TokenPair,
} from "@/lib/server/session";

/**
 * Proxy browser -> backend Park-On: `/api/backend/v1/admin/...` diteruskan ke
 * `${PARKON_API_URL}/v1/admin/...` dengan token akses dari cookie.
 * - Tidak perlu CORS di backend.
 * - Token akses kedaluwarsa: refresh (diserialkan) lalu ulangi sekali.
 * - Refresh ditolak: cookie dihapus, balas 401 `session_expired`.
 *
 * Hanya path admin dan /v1/auth/me yang boleh lewat; login/refresh/logout punya route sendiri
 * supaya token tidak pernah sampai ke browser.
 */
const ALLOWED = [/^v1\/admin\//, /^v1\/auth\/me$/];

const FORWARD_REQUEST_HEADERS = ["content-type", "accept", "accept-language"];
const FORWARD_RESPONSE_HEADERS = ["content-type", "x-request-id", "content-disposition"];

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  const joined = path.map(encodeURIComponent).join("/");
  if (!ALLOWED.some((re) => re.test(joined))) {
    return NextResponse.json({ code: "not_found", message: "Endpoint tidak tersedia" }, { status: 404 });
  }
  const target = `${apiBaseUrl()}/${joined}${req.nextUrl.search}`;

  const body =
    req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();
  const headers = new Headers();
  for (const h of FORWARD_REQUEST_HEADERS) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }

  let access = req.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value;
  let renewed: TokenPair | undefined;

  if (!refresh && !access) return sessionExpired();

  const renew = async (): Promise<NextResponse | undefined> => {
    if (!refresh) return sessionExpired();
    const r = await refreshTokens(refresh);
    if (r.ok) {
      renewed = r.tokens;
      access = r.tokens.access_token;
      return undefined;
    }
    if (isSessionEnded(r)) return sessionExpired();
    return NextResponse.json(r.body, { status: r.status });
  };

  if (!access) {
    const fail = await renew();
    if (fail) return fail;
  }

  const send = async () => {
    headers.set("authorization", `Bearer ${access}`);
    return fetch(target, { method: req.method, headers, body, cache: "no-store", redirect: "manual" });
  };

  let upstream: Response;
  try {
    upstream = await send();
    if (upstream.status === 401 && !renewed && refresh) {
      const code = await upstream
        .clone()
        .json()
        .then((b) => b?.code)
        .catch(() => undefined);
      if (code === "token_expired" || code === "token_invalid" || code === "unauthenticated") {
        const fail = await renew();
        if (fail) return fail;
        upstream = await send();
      }
    }
  } catch {
    return NextResponse.json(
      { code: "backend_unreachable", message: "Server Park-On tidak bisa dihubungi" },
      { status: 502 },
    );
  }

  const outHeaders = new Headers();
  for (const h of FORWARD_RESPONSE_HEADERS) {
    const v = upstream.headers.get(h);
    if (v) outHeaders.set(h, v);
  }
  const res = new NextResponse(
    upstream.status === 204 || upstream.status === 304 ? null : await upstream.arrayBuffer(),
    { status: upstream.status, headers: outHeaders },
  );
  if (renewed) setSessionCookies(req, res, renewed);
  return res;
}

function sessionExpired() {
  const res = NextResponse.json(
    { code: "session_expired", message: "Sesi berakhir, silakan login lagi" },
    { status: 401 },
  );
  clearSessionCookies(res);
  return res;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
