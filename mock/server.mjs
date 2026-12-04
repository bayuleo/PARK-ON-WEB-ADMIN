// Mock backend Park-On untuk mengembangkan web admin di luar jaringan kantor.
// Meniru perilaku backend asli (PARK-ON-BACKEND) untuk endpoint yang dipakai FE:
// login + lockout + tenant_required, refresh token sekali pakai, peran, grup area, lokasi,
// tarif berversi, penetapan tarif lokasi, simulasi biaya, pegawai, penempatan, presensi, perangkat.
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
const db = Object.fromEntries(
  Object.values(tenants).map((t) => [
    t.id,
    { groups: [], locations: [], plans: [], assignments: [], employees: [], placements: [], attendance: [], devices: [] },
  ]),
);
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
{
  // Angka contoh, bukan tarif resmi.
  const d = db[tenants["kab-malang"].id];
  const past = new Date(Date.now() - 30 * 86400_000).toISOString();
  d.plans.push(
    plan({ code: "MOTOR-TJU", name: "Motor tepi jalan umum", vehicle_type: "motor", scheme: "flat", charge_moment: "tap_in", base_amount: 2000, grace_minutes: 5, valid_from: past }),
    plan({ code: "MOBIL-KANTONG", name: "Mobil kantong parkir", vehicle_type: "mobil", scheme: "progressive", charge_moment: "tap_out", base_amount: 5000, next_hour_amount: 2000, max_daily_amount: 25000, grace_minutes: 5, valid_from: past }),
    plan({ code: "DENDA-MOTOR", name: "Denda karcis hilang motor", vehicle_type: "motor", scheme: "lost_ticket", charge_moment: "tap_out", base_amount: 20000, valid_from: past }),
  );
  const alun = d.locations[0].id;
  d.assignments.push({ location_id: alun, vehicle_type: "motor", plan_code: "MOTOR-TJU", valid_from: past });
}
{
  // Pegawai, penempatan, presensi hari ini, perangkat (contoh).
  const d = db[tenants["kab-malang"].id];
  const [alun, pasar, rsud] = d.locations;
  const emp = (full_name, position, phone, has_login = false) => {
    const e = { id: randomUUID(), full_name, phone, position, joined_on: "2026-11-01", status: "active", has_login };
    d.employees.push(e);
    return e;
  };
  const budi = emp("Budi Santoso", "jukir", "+6281234500001", true);
  const siti = emp("Siti Aminah", "jukir", "+6281234500002", true);
  const agus = emp("Agus Prasetyo", "valet", "+6281234500003");
  emp("Dewi Lestari", "supervisor", "+6281234500004", true);
  const day = (n) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
  const pl = (e, l, s, en, from = day(-14), to = null) =>
    d.placements.push({ id: randomUUID(), employee_id: e.id, location_id: l.id, shift_start: s, shift_end: en, valid_from: from, valid_to: to });
  pl(budi, alun, "06:00", "14:00");
  pl(siti, alun, "14:00", "22:00");
  pl(agus, rsud, "22:00", "06:00");
  pl(siti, pasar, "06:00", "14:00", day(3));
  const at = (h, m) => {
    const x = new Date();
    x.setHours(h, m, 0, 0);
    return x.toISOString();
  };
  d.attendance.push({
    id: randomUUID(), employee_id: budi.id, employee_name: budi.full_name, location_id: alun.id,
    clock_in_at: at(5, 52), clock_out_at: null, distance_m: 18, within_radius: true, auto_closed: false,
  });
  const dev = (label, status, extra = {}) =>
    d.devices.push({ id: randomUUID(), label, status, enrollment_expires_at: null, enrolled_at: null, last_seen_at: null, ...extra });
  dev("HP-01 Alun-alun", "active", { enrolled_at: new Date(Date.now() - 10 * 86400_000).toISOString(), last_seen_at: new Date(Date.now() - 5 * 60_000).toISOString() });
  dev("HP-02 cadangan", "pending", { enrollment_expires_at: new Date(Date.now() + 20 * 3600_000).toISOString() });
  dev("HP-lama", "revoked", { enrolled_at: new Date(Date.now() - 60 * 86400_000).toISOString() });
}
function plan(p) {
  return { id: randomUUID(), version: 1, next_hour_amount: null, max_daily_amount: null, grace_minutes: 0, period_minutes: null, max_uses: null, valid_to: null, ...p };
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

const allowedMoments = {
  flat: ["tap_in", "tap_out"],
  period: ["tap_in", "tap_out"],
  progressive: ["tap_out"],
  lost_ticket: ["tap_out"],
  ticket_qr: ["issue"],
};

function normalizePlan(b) {
  const x = {
    code: String(b.code ?? "").trim().toUpperCase(),
    name: String(b.name ?? "").trim(),
    vehicle_type: b.vehicle_type,
    scheme: b.scheme,
    charge_moment: b.charge_moment || allowedMoments[b.scheme]?.[0],
    base_amount: b.base_amount ?? 0,
    next_hour_amount: b.next_hour_amount ?? null,
    max_daily_amount: b.max_daily_amount ?? null,
    grace_minutes: b.grace_minutes ?? 0,
    period_minutes: b.period_minutes ?? null,
    max_uses: b.max_uses ?? null,
    valid_from: b.valid_from ?? new Date().toISOString(),
  };
  const u = (code, msg) => err(422, code, msg);
  if (!codeRe.test(x.code)) throw u("invalid_code", "kode 2-40 karakter: huruf besar, angka, _ atau -, mis. MOTOR-TJU");
  if (!x.name) throw u("invalid_name", "nama tarif wajib diisi");
  if (!["motor", "mobil", "truk_bus"].includes(x.vehicle_type)) throw u("invalid_vehicle_type", "vehicle_type harus motor, mobil, atau truk_bus");
  if (!allowedMoments[x.scheme]) throw u("invalid_scheme", "scheme harus flat, progressive, period, ticket_qr, atau lost_ticket");
  if (!allowedMoments[x.scheme].includes(x.charge_moment)) throw u("invalid_charge_moment", "charge_moment tidak cocok dengan skema");
  if (x.base_amount < 0) throw u("invalid_amount", "base_amount tidak boleh negatif");
  if (x.grace_minutes < 0 || x.grace_minutes > 120) throw u("invalid_grace", "grace_minutes 0-120");
  if (Date.parse(x.valid_from) < Date.now() - 60_000)
    throw u("backdated", "valid_from tidak boleh di masa lalu; tarif lama tetap tercatat pada sesi yang sudah terjadi");
  const prog = x.scheme === "progressive";
  if (prog && (x.next_hour_amount == null || x.next_hour_amount < 0)) throw u("invalid_amount", "tarif progresif wajib next_hour_amount >= 0");
  if (prog && x.max_daily_amount != null && x.max_daily_amount < x.base_amount)
    throw u("invalid_amount", "max_daily_amount tidak boleh lebih kecil dari base_amount");
  if (!prog && (x.next_hour_amount != null || x.max_daily_amount != null))
    throw u("invalid_amount", "next_hour_amount dan max_daily_amount hanya untuk tarif progresif");
  const needsPeriod = x.scheme === "period" || x.scheme === "ticket_qr";
  if (needsPeriod && (x.period_minutes == null || x.period_minutes < 1 || x.period_minutes > 10080))
    throw u("invalid_period", "period_minutes wajib 1-10080 (maks 7 hari) untuk periode dan karcis QR");
  if (!needsPeriod && x.period_minutes != null) throw u("invalid_period", "period_minutes hanya untuk periode dan karcis QR");
  if (x.max_uses != null && (x.scheme !== "ticket_qr" || x.max_uses < 1)) throw u("invalid_max_uses", "max_uses hanya untuk karcis QR, minimal 1");
  return x;
}

function resolvePlan(d, locationId, vehicleType, at) {
  const a = d.assignments
    .filter((x) => x.location_id === locationId && x.vehicle_type === vehicleType && Date.parse(x.valid_from) <= at)
    .sort((x, y) => Date.parse(y.valid_from) - Date.parse(x.valid_from))[0];
  const notConf = err(422, "tariff_not_configured", "belum ada tarif untuk lokasi dan jenis kendaraan ini");
  if (!a) throw notConf;
  const pl = d.plans
    .filter((x) => x.code === a.plan_code && Date.parse(x.valid_from) <= at && (!x.valid_to || Date.parse(x.valid_to) > at))
    .sort((x, y) => y.version - x.version)[0];
  if (!pl) throw notConf;
  return pl;
}

function calculate(r, start, end) {
  const ms = end - start;
  const q = { amount: 0, scheme: r.scheme, duration_minutes: Math.floor(ms / 60000), grace_applied: false };
  if (r.scheme !== "lost_ticket" && r.grace_minutes > 0 && ms <= r.grace_minutes * 60000) {
    q.grace_applied = true;
    return q;
  }
  if (r.scheme !== "progressive") {
    q.amount = r.base_amount;
    return q;
  }
  const H = 3600_000, D = 24 * H;
  const block = (h) => {
    const fee = r.base_amount + (h - 1) * r.next_hour_amount;
    return r.max_daily_amount != null && fee > r.max_daily_amount ? [r.max_daily_amount, true] : [fee, false];
  };
  q.full_days = Math.floor(ms / D);
  q.billable_hours = 0;
  q.capped = false;
  const rem = ms - q.full_days * D;
  if (q.full_days > 0) {
    const [f, c] = block(24);
    q.amount += q.full_days * f;
    q.capped ||= c;
    q.billable_hours += 24 * q.full_days;
  }
  if (rem > 0 || q.full_days === 0) {
    const h = Math.max(Math.ceil(rem / H), 1);
    const [f, c] = block(h);
    q.amount += f;
    q.capped ||= c;
    q.billable_hours += h;
  }
  return q;
}

// --- route ---------------------------------------------------------------

async function route(req, res) {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  const m = req.method;

  if (m === "GET" && (p === "/healthz" || p === "/readyz")) return send(res, 200, { status: "ok", version: "mock" });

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

  // --- pegawai, penempatan, presensi (meniru internal/workforce) ---
  const STAFF_READ = ["tenant_admin", "ops_admin", "supervisor"];
  const STAFF_WRITE = ["tenant_admin", "ops_admin"];
  if (p === "/v1/admin/employees" && m === "GET") {
    requireRole(c, STAFF_READ);
    return send(res, 200, { items: [...d.employees].sort((a, b) => a.full_name.localeCompare(b.full_name)) });
  }
  if (p === "/v1/admin/employees" && m === "POST") {
    requireRole(c, STAFF_WRITE);
    const b = await readJSON(req);
    const full_name = String(b.full_name ?? "").trim();
    const phone = String(b.phone ?? "").trim();
    const position = b.position || "jukir";
    if (!full_name) throw err(422, "invalid_name", "nama lengkap wajib diisi");
    if (!["jukir", "valet", "supervisor", "manager_ops"].includes(position))
      throw err(422, "invalid_position", "position harus jukir, valet, supervisor, atau manager_ops");
    if (phone && !/^\+[1-9][0-9]{7,14}$/.test(phone)) throw err(422, "invalid_phone", "nomor HP harus format E.164, mis. +6281234567890");
    if (b.initial_password && !phone) throw err(422, "phone_required", "akun login petugas memakai nomor HP; isi phone");
    if (b.joined_on && !/^\d{4}-\d{2}-\d{2}$/.test(b.joined_on)) throw err(422, "invalid_date", "joined_on harus YYYY-MM-DD");
    if (b.initial_password && b.initial_password.length < 8) throw err(422, "weak_password", "password minimal 8 karakter");
    if (b.initial_password && d.employees.some((e) => e.has_login && e.phone === phone))
      throw err(409, "account_exists", "email atau nomor HP sudah dipakai akun lain");
    const e = { id: randomUUID(), full_name, phone: phone || null, position, joined_on: b.joined_on ?? null, status: "active", has_login: !!b.initial_password };
    d.employees.push(e);
    return send(res, 201, e);
  }
  if (p === "/v1/admin/placements" && m === "GET") {
    requireRole(c, STAFF_READ);
    const eid = url.searchParams.get("employee_id");
    const items = d.placements.filter((x) => !eid || x.employee_id === eid).sort((a, b) => b.valid_from.localeCompare(a.valid_from));
    return send(res, 200, { items });
  }
  if (p === "/v1/admin/placements" && m === "POST") {
    requireRole(c, STAFF_WRITE);
    const b = await readJSON(req);
    const hhmm = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
    const date = /^\d{4}-\d{2}-\d{2}$/;
    if (!uuidRe.test(b.employee_id ?? "")) throw err(422, "invalid_employee", "employee_id tidak valid");
    if (!uuidRe.test(b.location_id ?? "")) throw err(422, "invalid_location", "location_id tidak valid");
    if (!hhmm.test(b.shift_start ?? "") || !hhmm.test(b.shift_end ?? "") || b.shift_start === b.shift_end)
      throw err(422, "invalid_shift", "shift_start dan shift_end format HH:MM dan tidak sama");
    if (!date.test(b.valid_from ?? "")) throw err(422, "invalid_date", "valid_from harus YYYY-MM-DD");
    if (b.valid_to != null && (!date.test(b.valid_to) || b.valid_to < b.valid_from))
      throw err(422, "invalid_date", "valid_to harus YYYY-MM-DD dan tidak sebelum valid_from");
    if (!d.employees.some((e) => e.id === b.employee_id) || !d.locations.some((l) => l.id === b.location_id))
      throw err(422, "not_found", "pegawai atau lokasi tidak ditemukan");
    const pl = { id: randomUUID(), employee_id: b.employee_id, location_id: b.location_id, shift_start: b.shift_start, shift_end: b.shift_end, valid_from: b.valid_from, valid_to: b.valid_to ?? null };
    d.placements.push(pl);
    return send(res, 201, pl);
  }
  if (p === "/v1/admin/attendance" && m === "GET") {
    requireRole(c, [...STAFF_READ, "finance"]);
    const date = url.searchParams.get("date") ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw err(400, "invalid_date", "date harus YYYY-MM-DD");
    // Zona waktu tenant di mock = zona waktu proses.
    const start = new Date(`${date}T00:00:00`).getTime();
    const items = d.attendance
      .filter((a) => Date.parse(a.clock_in_at) >= start && Date.parse(a.clock_in_at) < start + 86400_000)
      .sort((a, b) => a.clock_in_at.localeCompare(b.clock_in_at));
    return send(res, 200, { items });
  }

  // --- perangkat (meniru internal/iam) ---
  if (p === "/v1/admin/devices" && m === "GET") {
    requireRole(c, STAFF_WRITE);
    return send(res, 200, { items: [...d.devices].reverse() });
  }
  if (p === "/v1/admin/devices" && m === "POST") {
    requireRole(c, STAFF_WRITE);
    const label = String((await readJSON(req)).label ?? "").trim();
    if (!label || label.length > 80) throw err(422, "invalid_label", "label perangkat wajib, maksimal 80 karakter");
    const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    const raw = [...randomBytes(10)].map((v) => A[v % A.length]).join("");
    const code = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
    const dev = { id: randomUUID(), label, status: "pending", enrollment_expires_at: iso(24 * 3600), enrolled_at: null, last_seen_at: null };
    d.devices.push(dev);
    return send(res, 201, { ...dev, enrollment_code: code });
  }
  const dm = p.match(/^\/v1\/admin\/devices\/([^/]+)\/revoke$/);
  if (dm && m === "POST") {
    requireRole(c, STAFF_WRITE);
    const dev = d.devices.find((x) => x.id === dm[1] && x.status !== "revoked");
    if (!dev) throw err(404, "device_not_found", "perangkat tidak ditemukan atau sudah dicabut");
    dev.status = "revoked";
    dev.enrollment_expires_at = null;
    return send(res, 204);
  }

  // --- tarif (meniru internal/tariff) ---
  if (p === "/v1/admin/tariffs" && m === "GET") {
    requireRole(c, ADMIN);
    const latest = new Map();
    for (const x of d.plans) if (!latest.has(x.code) || latest.get(x.code).version < x.version) latest.set(x.code, x);
    return send(res, 200, { items: [...latest.values()].sort((a, b) => a.code.localeCompare(b.code)) });
  }
  if (p === "/v1/admin/tariffs" && m === "POST") {
    requireRole(c, ["tenant_admin"]);
    const inp = normalizePlan(await readJSON(req));
    if (d.plans.some((x) => x.code === inp.code)) throw err(409, "code_taken", `kode tarif "${inp.code}" sudah ada; untuk mengubah, buat versi baru`);
    const pl = plan({ ...inp, version: 1 });
    d.plans.push(pl);
    return send(res, 201, pl);
  }
  const vm = p.match(/^\/v1\/admin\/tariffs\/([^/]+)\/versions$/);
  if (vm) {
    const code = decodeURIComponent(vm[1]).toUpperCase();
    const versions = d.plans.filter((x) => x.code === code).sort((a, b) => b.version - a.version);
    if (m === "GET") {
      requireRole(c, ADMIN);
      if (!versions.length) throw err(404, "tariff_not_found", `tarif "${code}" tidak ditemukan`);
      return send(res, 200, { items: versions });
    }
    if (m === "POST") {
      requireRole(c, ["tenant_admin"]);
      const inp = normalizePlan({ ...(await readJSON(req)), code });
      const latest = versions[0];
      if (!latest) throw err(404, "tariff_not_found", `tarif "${code}" tidak ditemukan`);
      if (inp.vehicle_type !== latest.vehicle_type)
        throw err(422, "vehicle_type_changed", `versi baru harus jenis kendaraan yang sama (${latest.vehicle_type}); untuk jenis lain buat kode tarif baru`);
      if (!(Date.parse(inp.valid_from) > Date.parse(latest.valid_from)))
        throw err(422, "invalid_valid_from", `valid_from versi baru harus setelah versi ${latest.version} (${latest.valid_from})`);
      if (!latest.valid_to || Date.parse(latest.valid_to) > Date.parse(inp.valid_from)) latest.valid_to = inp.valid_from;
      const pl = plan({ ...inp, version: latest.version + 1 });
      d.plans.push(pl);
      return send(res, 201, pl);
    }
  }
  if (p === "/v1/admin/tariffs/quote" && m === "POST") {
    requireRole(c, ADMIN);
    const b = await readJSON(req);
    const loc = d.locations.find((x) => x.id === b.location_id);
    if (!loc) throw err(404, "location_not_found", "lokasi tidak ditemukan");
    if (!b.entered_at || !b.exited_at) throw err(400, "invalid_time", "entered_at dan exited_at wajib diisi");
    if (Date.parse(b.exited_at) < Date.parse(b.entered_at)) throw err(400, "invalid_time", "exited_at sebelum entered_at");
    const pl = resolvePlan(d, loc.id, b.vehicle_type, Date.parse(b.entered_at));
    return send(res, 200, { plan: pl, quote: calculate(pl, Date.parse(b.entered_at), Date.parse(b.exited_at)) });
  }
  const am = p.match(/^\/v1\/admin\/locations\/([^/]+)\/tariffs$/);
  if (am) {
    const loc = d.locations.find((x) => x.id === am[1]);
    if (m === "GET") {
      requireRole(c, ADMIN);
      if (!loc) throw err(404, "location_not_found", "lokasi tidak ditemukan");
      const items = d.assignments
        .filter((a) => a.location_id === loc.id)
        .sort((a, b) => Date.parse(b.valid_from) - Date.parse(a.valid_from) || a.vehicle_type.localeCompare(b.vehicle_type));
      return send(res, 200, { items });
    }
    if (m === "POST") {
      requireRole(c, ["tenant_admin"]);
      const b = await readJSON(req);
      if (!loc) throw err(404, "location_not_found", "lokasi tidak ditemukan");
      const code = String(b.plan_code ?? "").trim().toUpperCase();
      const from = b.valid_from ?? new Date().toISOString();
      if (!["motor", "mobil", "truk_bus"].includes(b.vehicle_type)) throw err(422, "invalid_vehicle_type", "vehicle_type harus motor, mobil, atau truk_bus");
      if (Date.parse(from) < Date.now() - 60_000) throw err(422, "backdated", "valid_from tidak boleh di masa lalu");
      const latest = d.plans.filter((x) => x.code === code).sort((a, b) => b.version - a.version)[0];
      if (!latest) throw err(422, "tariff_not_found", `tarif "${code}" tidak ditemukan`);
      if (latest.vehicle_type !== b.vehicle_type) throw err(422, "vehicle_type_mismatch", `tarif "${code}" untuk ${latest.vehicle_type}, bukan ${b.vehicle_type}`);
      if (latest.scheme === "lost_ticket") throw err(422, "invalid_scheme", "denda tiket hilang tidak ditugaskan sebagai tarif lokasi");
      if (d.assignments.some((a) => a.location_id === loc.id && a.vehicle_type === b.vehicle_type && a.valid_from === from))
        throw err(409, "assignment_exists", "sudah ada penugasan dengan waktu mulai yang sama");
      const a = { location_id: loc.id, vehicle_type: b.vehicle_type, plan_code: code, valid_from: from };
      d.assignments.push(a);
      return send(res, 201, a);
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
