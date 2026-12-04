import type { Schemas } from "@/api/client";

export type TariffPlan = Schemas["TariffPlan"];
export type TariffPlanInput = Schemas["TariffPlanInput"];
export type VehicleType = TariffPlanInput["vehicle_type"];
export type Scheme = TariffPlanInput["scheme"];
export type ChargeMoment = NonNullable<TariffPlanInput["charge_moment"]>;

export const VEHICLE_TYPES: VehicleType[] = ["motor", "mobil", "truk_bus"];

export const VEHICLE_LABEL: Record<VehicleType, string> = {
  motor: "Motor",
  mobil: "Mobil",
  truk_bus: "Truk/Bus",
};

export const SCHEME_META: Record<Scheme, { label: string; help: string }> = {
  flat: { label: "Flat", help: "Sekali bayar per masuk, tanpa melihat durasi." },
  progressive: {
    label: "Progresif",
    help: "Jam pertama + tarif per jam berikutnya (jam yang baru dimulai dihitung penuh), bisa dibatasi per 24 jam.",
  },
  period: {
    label: "Periode lintas area",
    help: "Sekali bayar, lalu bebas parkir di lokasi lain selama periode berlaku.",
  },
  ticket_qr: { label: "Karcis QR", help: "Karcis QR cetak (Kota Batu), dibayar saat karcis dicetak." },
  lost_ticket: {
    label: "Denda karcis hilang",
    help: "Nominal denda. Tidak ditetapkan ke lokasi sebagai tarif parkir.",
  },
};

export const SCHEMES = Object.keys(SCHEME_META) as Scheme[];

export const MOMENT_LABEL: Record<ChargeMoment, string> = {
  tap_in: "Saat Tap In",
  tap_out: "Saat Tap Out",
  issue: "Saat karcis dicetak",
};

/** Sama dengan tariff.allowedMoments / defaultMoment di backend. Urutan pertama = bawaan. */
export const ALLOWED_MOMENTS: Record<Scheme, ChargeMoment[]> = {
  flat: ["tap_in", "tap_out"],
  period: ["tap_in", "tap_out"],
  progressive: ["tap_out"],
  lost_ticket: ["tap_out"],
  ticket_qr: ["issue"],
};

export const usesPeriod = (s: Scheme) => s === "period" || s === "ticket_qr";
export const usesGrace = (s: Scheme) => s !== "lost_ticket";

const rupiahFmt = new Intl.NumberFormat("id-ID");

/** Rupiah integer -> "Rp 2.000". */
export function rupiah(n: number | null | undefined): string {
  return typeof n === "number" ? `Rp ${rupiahFmt.format(n)}` : "-";
}

/** 1440 -> "24 jam", 90 -> "1 jam 30 menit", 10080 -> "7 hari". */
export function durationLabel(min: number | null | undefined): string {
  if (typeof min !== "number") return "-";
  if (min % 1440 === 0 && min >= 2880) return `${min / 1440} hari`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h && m) return `${h} jam ${m} menit`;
  return h ? `${h} jam` : `${m} menit`;
}

/** Ringkasan nominal satu tarif dalam satu baris. */
export function tariffSummary(p: TariffPlanInput): string {
  switch (p.scheme) {
    case "progressive": {
      const cap = p.max_daily_amount != null ? `, maks ${rupiah(p.max_daily_amount)}/24 jam` : "";
      return `${rupiah(p.base_amount)} jam pertama, +${rupiah(p.next_hour_amount ?? 0)}/jam${cap}`;
    }
    case "period":
      return `${rupiah(p.base_amount)} per ${durationLabel(p.period_minutes)}`;
    case "ticket_qr": {
      const uses = p.max_uses ? `, maks ${p.max_uses}x masuk` : "";
      return `${rupiah(p.base_amount)} per karcis, ${durationLabel(p.period_minutes)}${uses}`;
    }
    default:
      return rupiah(p.base_amount);
  }
}

export type VersionStatus = "scheduled" | "active" | "ended";

export const VERSION_STATUS: Record<VersionStatus, { label: string; color: string }> = {
  scheduled: { label: "Terjadwal", color: "blue" },
  active: { label: "Berlaku", color: "green" },
  ended: { label: "Berakhir", color: "default" },
};

export function versionStatus(p: Pick<TariffPlan, "valid_from" | "valid_to">, now = Date.now()): VersionStatus {
  if (p.valid_from && Date.parse(p.valid_from) > now) return "scheduled";
  if (p.valid_to && Date.parse(p.valid_to) <= now) return "ended";
  return "active";
}
