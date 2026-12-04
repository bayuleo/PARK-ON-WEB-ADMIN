import dayjs from "dayjs";
import type { Schemas } from "@/api/client";

type Employee = Schemas["Employee"];
type Placement = Schemas["Placement"];
export type Position = NonNullable<Employee["position"]>;

export const POSITIONS: Position[] = ["jukir", "valet", "supervisor", "manager_ops"];

export const POSITION_LABEL: Record<Position, string> = {
  jukir: "Juru parkir",
  valet: "Valet",
  supervisor: "Supervisor",
  manager_ops: "Manajer operasional",
};

/** Akun yang dibuat untuk tiap jabatan (workforce.roleForPosition di backend). */
export const POSITION_LOGIN: Record<Position, string> = {
  jukir: "login di app jukir (HP terdaftar), tidak bisa ke web admin",
  valet: "login di app jukir (HP terdaftar), tidak bisa ke web admin",
  supervisor: "login web admin sebagai Supervisor",
  manager_ops: "login web admin sebagai Admin Operasional",
};

export const EMPLOYEE_STATUS: Record<NonNullable<Employee["status"]>, { label: string; color: string }> = {
  active: { label: "Aktif", color: "green" },
  leave: { label: "Cuti", color: "orange" },
  inactive: { label: "Nonaktif", color: "default" },
};

/** Penempatan berlaku pada tanggal `date` (YYYY-MM-DD), sama dengan aturan backend. */
export function placementActiveOn(p: Pick<Placement, "valid_from" | "valid_to">, date: string): boolean {
  return p.valid_from <= date && (!p.valid_to || p.valid_to >= date);
}

export type PlacementState = "active" | "upcoming" | "ended";

export const PLACEMENT_STATE: Record<PlacementState, { label: string; color: string }> = {
  active: { label: "Berlaku", color: "green" },
  upcoming: { label: "Akan datang", color: "blue" },
  ended: { label: "Selesai", color: "default" },
};

export function placementState(p: Pick<Placement, "valid_from" | "valid_to">, date = today()): PlacementState {
  if (p.valid_from > date) return "upcoming";
  if (p.valid_to && p.valid_to < date) return "ended";
  return "active";
}

/** "06:00–14:00", ditandai jika shift melewati tengah malam. */
export function shiftLabel(p: Pick<Placement, "shift_start" | "shift_end">): string {
  const overnight = p.shift_end < p.shift_start;
  return `${p.shift_start}–${p.shift_end}${overnight ? " (+1 hari)" : ""}`;
}

export function periodLabel(p: Pick<Placement, "valid_from" | "valid_to">): string {
  const f = (d: string) => dayjs(d).format("D MMM YYYY");
  return p.valid_to ? `${f(p.valid_from)} – ${f(p.valid_to)}` : `sejak ${f(p.valid_from)}`;
}

/** Tanggal hari ini (zona waktu perangkat) dalam YYYY-MM-DD. */
export function today(): string {
  return dayjs().format("YYYY-MM-DD");
}
