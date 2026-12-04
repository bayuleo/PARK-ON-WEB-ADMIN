/** Peran web admin (klaim `roles` di token). `jukir` tidak bisa login ke web admin. */
export type Role = "tenant_admin" | "ops_admin" | "supervisor" | "finance";

export const ROLE_LABEL: Record<string, string> = {
  tenant_admin: "Admin Tenant",
  ops_admin: "Admin Operasional",
  supervisor: "Supervisor",
  finance: "Keuangan",
};

/**
 * Hak akses per area, disalin dari aturan backend (internal/<modul>/http.go).
 * Ini hanya untuk menyembunyikan tombol; backend tetap yang menolak (403 `forbidden`).
 */
export const PERMISSIONS = {
  // org (lokasi, grup area) dan tariff
  masterRead: ["tenant_admin", "ops_admin", "supervisor", "finance"],
  masterWrite: ["tenant_admin"],
  // workforce: pegawai dan penempatan
  staffRead: ["tenant_admin", "ops_admin", "supervisor"],
  staffWrite: ["tenant_admin", "ops_admin"],
  // workforce: rekap presensi
  attendanceRead: ["tenant_admin", "ops_admin", "supervisor", "finance"],
  // iam: perangkat HP jukir
  devices: ["tenant_admin", "ops_admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(roles: readonly string[] | undefined, p: Permission): boolean {
  if (!roles) return false;
  return (PERMISSIONS[p] as readonly string[]).some((r) => roles.includes(r));
}
