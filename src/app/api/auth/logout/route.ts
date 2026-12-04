import { NextResponse, type NextRequest } from "next/server";
import { apiBaseUrl, clearSessionCookies, REFRESH_COOKIE } from "@/lib/server/session";

/** Mencabut refresh token di backend lalu menghapus cookie. Selalu berhasil dari sisi browser. */
export async function POST(req: NextRequest) {
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value;
  if (refresh) {
    await fetch(`${apiBaseUrl()}/v1/auth/logout`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refresh_token: refresh }),
      cache: "no-store",
    }).catch(() => undefined);
  }
  const res = new NextResponse(null, { status: 204 });
  clearSessionCookies(res);
  return res;
}
