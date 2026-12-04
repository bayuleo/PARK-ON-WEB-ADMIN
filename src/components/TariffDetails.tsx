import { Descriptions } from "antd";
import dayjs from "dayjs";
import {
  MOMENT_LABEL,
  SCHEME_META,
  VEHICLE_LABEL,
  durationLabel,
  rupiah,
  usesGrace,
  usesPeriod,
  type TariffPlan,
} from "@/lib/tariff";

const dt = (s?: string | null) => (s ? dayjs(s).format("D MMM YYYY HH:mm") : "—");

/** Rincian satu versi tarif (read-only). */
export function TariffDetails({ plan, column = 2 }: { plan: TariffPlan; column?: number }) {
  const p = plan;
  const items = [
    { key: "name", label: "Nama", children: p.name },
    { key: "vehicle", label: "Kendaraan", children: VEHICLE_LABEL[p.vehicle_type] },
    { key: "scheme", label: "Skema", children: SCHEME_META[p.scheme].label },
    {
      key: "base",
      label: p.scheme === "progressive" ? "Jam pertama" : p.scheme === "lost_ticket" ? "Denda" : "Nominal",
      children: rupiah(p.base_amount),
    },
    ...(p.scheme === "progressive"
      ? [
          { key: "next", label: "Per jam berikutnya", children: rupiah(p.next_hour_amount) },
          {
            key: "max",
            label: "Maks per 24 jam",
            children: p.max_daily_amount != null ? rupiah(p.max_daily_amount) : "Tanpa batas",
          },
        ]
      : []),
    ...(usesPeriod(p.scheme) ? [{ key: "period", label: "Periode", children: durationLabel(p.period_minutes) }] : []),
    ...(p.scheme === "ticket_qr"
      ? [{ key: "uses", label: "Maks pemakaian", children: p.max_uses ? `${p.max_uses} kali` : "Tanpa batas" }]
      : []),
    ...(usesGrace(p.scheme) ? [{ key: "grace", label: "Toleransi", children: `${p.grace_minutes ?? 0} menit` }] : []),
    { key: "moment", label: "Saldo dipotong", children: p.charge_moment ? MOMENT_LABEL[p.charge_moment] : "—" },
    { key: "from", label: "Berlaku mulai", children: dt(p.valid_from) },
    { key: "to", label: "Berakhir", children: p.valid_to ? dt(p.valid_to) : "Belum ada versi pengganti" },
  ];
  return <Descriptions size="small" bordered column={{ xs: 1, md: column }} items={items} />;
}
