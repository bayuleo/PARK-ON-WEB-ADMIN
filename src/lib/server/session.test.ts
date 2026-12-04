import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetRefreshCache, isSessionEnded, refreshTokens } from "./session";

const future = (s: number) => new Date(Date.now() + s * 1000).toISOString();

describe("refreshTokens", () => {
  beforeEach(() => {
    process.env.PARKON_API_URL = "http://backend.test";
    _resetRefreshCache();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("request bersamaan dengan token sama hanya memanggil backend sekali", async () => {
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        n++;
        await new Promise((r) => setTimeout(r, 10));
        return new Response(
          JSON.stringify({ access_token: `at${n}`, access_expires_at: future(900), refresh_token: `rt${n}` }),
          { status: 200 },
        );
      }),
    );
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => refreshTokens("rt0")));
    expect(n).toBe(1);
    for (const r of results) expect(r.ok && r.tokens.access_token).toBe("at1");

    // Request yang datang sedikit terlambat dengan cookie lama memakai hasil yang sama.
    const late = await refreshTokens("rt0");
    expect(n).toBe(1);
    expect(late.ok && late.tokens.refresh_token).toBe("rt1");
  });

  it("hasil lama tidak dipakai lagi jika token aksesnya hampir kedaluwarsa", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "a", access_expires_at: future(10) }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "refresh_invalid", message: "x" }), { status: 401 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    await refreshTokens("rt0");
    const second = await refreshTokens("rt0");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(isSessionEnded(second)).toBe(true);
  });

  it("backend mati dianggap gangguan, bukan sesi berakhir", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const r = await refreshTokens("rt0");
    expect(r.ok).toBe(false);
    expect(isSessionEnded(r)).toBe(false);
  });
});
