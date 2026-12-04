// Mock backend Park-On untuk mengembangkan web admin di luar jaringan kantor.
// Meniru perilaku backend asli (PARK-ON-BACKEND) untuk endpoint yang dipakai FE:
// login + lockout + tenant_required, refresh token sekali pakai, peran, grup area, lokasi.
// Data di memori, hilang saat proses berhenti. BUKAN pengganti uji ke dev server.
//
//   npm run mock                         # port 8081
//   MOCK_ACCESS_SECONDS=20 npm run mock  # token akses cepat kedaluwarsa (uji refresh)
//
// Akun (password semua: rahasia123):
//   admin@contoh.id   tenant_admin   (kab-malang)
//   ops@contoh.id     ops_admin      (kab-malang)
//   keu@contoh.id     finance        (kab-malang)
//   multi@contoh.id   tenant_admin   (kab-malang dan kota-batu -> 409 tenant_required)
//   jukir@contoh.id   jukir          (-> 403 no_admin_access)

import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";

const PORT = Number(process.env.MOCK_PORT ?? 8081);
const ACCESS_SECONDS = Number(process.env.MOCK_ACCESS_SECONDS ?? 900);
const REFRESH_SECONDS = 30 * 24 * 3600;
const PASSWORD = "rahasia123";

const tenants = {
  "kab-malang": { id: randomUUID(), slug: "kab-malang" },
  "kota-batu": { id: randomUUID(), slug: "kota-batu" },
};
const users = [
  { id: randomUUID(), ident: ["admin@contoh.id", "+6281111111111"], memberships: { "kab-malang": ["tenant_admin"] } },
  { id: randomUUID(), ident: ["ops@contoh.id"], memberships: { "kab-malang": ["ops_admin"] } },
  { id: randomUUID(), ident: ["keu@contoh.id"], memberships: { "kab-malang": ["finance"] } },
  {
    id: randomUUID(),
    ident: ["multi@contoh.id"],
    memberships: { "kab-malang": ["tenant_admin"], "kota-batu": ["tenant_admin"] },
  },
  { id: randomUUID(), ident: ["jukir@contoh.id"], memberships: { "kab-malang": ["jukir"] } },
].map((u) => ({ ...u, failed: 0, lockedUntil: 0 }));

const access = new Map(); // token -> {sub, tid, roles, exp}
const refresh = new Map(); // token -> {sub, tid, roles, exp}

// Data per tenant.
const db = Object.fromEntries(Object.values(tenants).map((t) => [t.id, { groups: [], locations: [] }]));
{
  const d = db[tenants["kab-malang"].id];
  const g = { id: randomUUID(), code: "KEPANJEN", name: "Wilayah Kepanjen" };
  d.groups.push(g);
  d.locations.push(
    loc({ code: "LOC-ALUNALUN", name: "Alun-alun Kepanjen", kind: "tju", area_group_id: g.id, capacity_2w: 120, capacity_4w: 30, lat: -8.130072, lng: 112.572651 }),
    loc({ code: "LOC-PASAR", name: "Pasar Kepanjen", kind: "kantong", area_group_id: g.id, capacity_2w: 200, capacity_4w: 40 }),
    loc({ code: "LOC-RSUD", name: "RSUD Kanjuruhan", kind: "gedung", capacity_2w: 300, capacity_4w: 80, status: "maintenance", lat: -8.12487, lng: 112.56872, geofence_m: 150 }),
  );
}
function loc(l) {
  return { id: randomUUID(), area_group_id: null, capacity_2w: 0, capacity_4w: 0, status: "active", lat: null, lng: null, geofence_m: 100, ...l };
}

// --- helper ---------------------------------------------------------------

const reqId = () => randomBytes(6).toString("hex");
function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json", "x-request-id": reqId() });
  res.end(body === undefined ? "" : JSON.stringify(body));
}
class ApiErr extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const err = (s, c, m) => new ApiErr(s, c, m);
async function readJSON(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw err(400, "invalid_json", "body bukan JSON yang valid");
  }
}
const iso = (s) => new Date(Date.now() + s * 1000).toISOString();
const tok = (p) => p + randomBytes(24).toString("base64url");

function issue(user, tid, roles) {
  const at = tok("at_");
  const rt = tok("rt_");
  access.set(at, { sub: user.id, tid, roles, exp: Date.now() + ACCESS_SECONDS * 1000 });
  refresh.set(rt, { sub: user.id, tid, roles, exp: Date.now() + REFRESH_SECONDS * 1000 });
  return {
    access_token: at,
    access_expires_at: iso(ACCESS_SECONDS),
    refresh_token: rt,
    refresh_expires_at: iso(REFRESH_SECONDS),
    tenant_id: tid,
    roles,
  };
}

function authn(req) {
  const h = req.headers.authorization ?? "";
  if (!h.startsWith("Bearer ") || h.length <= 7) throw err(401, "unauthenticated", "token akses wajib diisi");
  const c = access.get(h.slice(7));
  if (!c) throw err(401, "token_invalid", "token tidak valid");
  if (c.exp < Date.now()) throw err(401, "token_expired", "token kedaluwarsa");
  return c;
}
const ADMIN = ["tenant_admin", "ops_admin", "supervisor", "finance"];
function requireRole(c, roles) {
  if (!c.roles.some((r) => roles.includes(r))) throw err(403, "forbidden", "peran tidak cukup untuk aksi ini");
}

const codeRe = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeLocation(l, d, selfId) {
  const out = {
    area_group_id: l.area_group_id ?? null,
    code: String(l.code ?? "").trim().toUpperCase(),
    name: String(l.name ?? "").trim(),
    kind: l.kind,
    capacity_2w: l.capacity_2w ?? 0,
    capacity_4w: l.capacity_4w ?? 0,
    status: l.status || "active",
    lat: l.lat ?? null,
    lng: l.lng ?? null,
    geofence_m: l.geofence_m || 100,
  };
  if (!codeRe.test(out.code)) throw err(422, "invalid_code", "kode 2-40 karakter: huruf besar, angka, _ atau -, mis. LOC-ALUNALUN");
  if (!out.name) throw err(422, "invalid_name", "nama lokasi wajib diisi");
  if (!["tju", "kantong", "gedung"].includes(out.kind)) throw err(422, "invalid_kind", "kind harus tju, kantong, atau gedung");
  if (!["active", "inactive", "maintenance"].includes(out.status)) throw err(422, "invalid_status", "status harus active, inactive, atau maintenance");
  if (out.capacity_2w < 0 || out.capacity_4w < 0) throw err(422, "invalid_capacity", "kapasitas tidak boleh negatif");
  if (out.geofence_m < 10 || out.geofence_m > 5000) throw err(422, "invalid_geofence", "geofence_m antara 10 dan 5000 meter");
  if ((out.lat === null) !== (out.lng === null)) throw err(422, "invalid_coordinates", "lat dan lng harus diisi bersama");
  if (out.lat !== null && (Math.abs(out.lat) > 90 || Math.abs(out.lng) > 180 || (out.lat === 0 && out.lng === 0)))
    throw err(422, "invalid_coordinates", "koordinat tidak valid");
  if (out.area_group_id !== null && !uuidRe.test(out.area_group_id)) throw err(422, "invalid_area_group", "area_group_id tidak valid");
  if (out.area_group_id !== null && !d.groups.some((g) => g.id === out.area_group_id))
    throw err(422, "invalid_area_group", "grup area tidak ditemukan");
  if (d.locations.some((x) => x.code === out.code && x.id !== selfId)) throw err(409, "code_taken", `kode lokasi "${out.code}" sudah dipakai`);
  return out;
}

// --- route ---------------------------------------------------------------

async function route(req, res) {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  const m = req.method;

  if (m === "GET" && p === "/healthz") return send(res, 200, { status: "ok", version: "mock" });

  if (m === "POST" && p === "/v1/auth/login") {
    const b = await readJSON(req);
    const u = users.find((x) => x.ident.includes(String(b.identifier ?? "").trim().toLowerCase()));
    if (!u) throw err(401, "invalid_credentials", "email/nomor HP atau password salah");
    if (u.lockedUntil > Date.now())
      throw err(423, "account_locked", `akun terkunci, coba lagi dalam ${Math.ceil((u.lockedUntil - Date.now()) / 60000)} menit`);
    if (b.password !== PASSWORD) {
      u.failed++;
      if (u.failed >= 5) {
        u.failed = 0;
        u.lockedUntil = Date.now() + 15 * 60_000;
      }
      throw err(401, "invalid_credentials", "email/nomor HP atau password salah");
    }
    u.failed = 0;
    const adminSlugs = Object.entries(u.memberships)
      .filter(([, roles]) => roles.some((r) => ADMIN.includes(r)))
      .map(([s]) => s);
    if (adminSlugs.length === 0) throw err(403, "no_admin_access", "akun ini tidak punya akses web admin");
    let slug = adminSlugs[0];
    if (b.tenant_slug) {
      if (!adminSlugs.includes(b.tenant_slug)) throw err(403, "tenant_forbidden", `akun ini tidak punya akses ke tenant "${b.tenant_slug}"`);
      slug = b.tenant_slug;
    } else if (adminSlugs.length > 1) {
      throw err(409, "tenant_required", `pilih tenant_slug: ${adminSlugs.join(", ")}`);
    }
    return send(res, 200, issue(u, tenants[slug].id, u.memberships[slug]));
  }

  if (m === "POST" && p === "/v1/auth/refresh") {
    const b = await readJSON(req);
    const r = refresh.get(b.refresh_token);
    refresh.delete(b.refresh_token); // sekali pakai
    if (!r || r.exp < Date.now()) throw err(401, "refresh_invalid", "refresh token tidak valid atau kedaluwarsa");
    const u = users.find((x) => x.id === r.sub);
    console.log(`[mock] refresh rotasi untuk ${u.ident[0]}`);
    return send(res, 200, issue(u, r.tid, r.roles));
  }

  if (m === "POST" && p === "/v1/auth/logout") {
    const b = await readJSON(req);
    refresh.delete(b.refresh_token);
    return send(res, 204);
  }

  if (m === "GET" && p === "/v1/auth/me") {
    const c = authn(req);
    return send(res, 200, { sub: c.sub, tid: c.tid, roles: c.roles, iat: 0, exp: Math.floor(c.exp / 1000) });
  }

  if (!p.startsWith("/v1/admin/")) throw err(404, "not_found", "endpoint tidak ada");
  const c = authn(req);
  const d = db[c.tid];

  if (p === "/v1/admin/area-groups") {
    if (m === "GET") {
      requireRole(c, ADMIN);
      return send(res, 200, { items: [...d.groups].sort((a, b) => a.code.localeCompare(b.code)) });
    }
    if (m === "POST") {
      requireRole(c, ["tenant_admin"]);
      const b = await readJSON(req);
      const g = { id: randomUUID(), code: String(b.code ?? "").trim().toUpperCase(), name: String(b.name ?? "").trim() };
      if (!codeRe.test(g.code)) throw err(422, "invalid_code", "kode 2-40 karakter: huruf besar, angka, _ atau -");
      if (!g.name) throw err(422, "invalid_name", "nama wajib diisi");
      if (d.groups.some((x) => x.code === g.code)) throw err(409, "code_taken", `kode grup area "${g.code}" sudah dipakai`);
      d.groups.push(g);
      return send(res, 201, g);
    }
  }

  if (p === "/v1/admin/locations") {
    if (m === "GET") {
      requireRole(c, ADMIN);
      return send(res, 200, { items: [...d.locations].sort((a, b) => a.code.localeCompare(b.code)) });
    }
    if (m === "POST") {
      requireRole(c, ["tenant_admin"]);
      const l = { id: randomUUID(), ...normalizeLocation(await readJSON(req), d) };
      d.locations.push(l);
      return send(res, 201, l);
    }
  }

  const lm = p.match(/^\/v1\/admin\/locations\/([^/]+)$/);
  if (lm) {
    const idx = d.locations.findIndex((x) => x.id === lm[1]);
    if (m === "GET") {
      requireRole(c, ADMIN);
      if (idx < 0) throw err(404, "location_not_found", "lokasi tidak ditemukan");
      return send(res, 200, d.locations[idx]);
    }
    if (m === "PUT") {
      requireRole(c, ["tenant_admin"]);
      const body = await readJSON(req);
      if (idx < 0) throw err(404, "location_not_found", "lokasi tidak ditemukan");
      const l = { id: lm[1], ...normalizeLocation(body, d, lm[1]) };
      d.locations[idx] = l;
      return send(res, 200, l);
    }
  }

  throw err(404, "not_found", "endpoint tidak ada di mock");
}

createServer(async (req, res) => {
  try {
    await route(req, res);
  } catch (e) {
    if (e instanceof ApiErr) return send(res, e.status, { code: e.code, message: e.message, request_id: reqId() });
    console.error(e);
    send(res, 500, { code: "internal", message: "kesalahan server", request_id: reqId() });
  }
  console.log(`[mock] ${req.method} ${req.url} -> ${res.statusCode}`);
}).listen(PORT, "127.0.0.1", () => {
  console.log(`[mock] Park-On mock API di http://127.0.0.1:${PORT} (token akses ${ACCESS_SECONDS} detik)`);
});
