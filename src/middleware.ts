import { NextResponse, type NextRequest } from "next/server";

// Nama cookie disalin dari lib/server/session (middleware berjalan di edge runtime).
const REFRESH_COOKIE = "po_refresh";

/** Halaman tanpa sesi dialihkan ke /login. Validasi token tetap di backend. */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const hasSession = Boolean(req.cookies.get(REFRESH_COOKIE)?.value);

  if (pathname === "/login") {
    if (hasSession) return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }
  if (!hasSession) {
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Semua halaman kecuali route API, aset Next.js, dan file statis.
  matcher: ["/((?!api/|_next/|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
