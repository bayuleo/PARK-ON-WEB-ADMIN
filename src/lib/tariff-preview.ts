/**
 * Pratinjau biaya di form tarif, salinan dari `tariff.Calculate` di backend
 * (internal/tariff/calc.go). Hanya untuk contoh di layar saat mengisi tarif.
 * Biaya resmi selalu dihitung backend (`POST /v1/admin/tariffs/quote`).
 * Jika calc.go berubah, ubah juga file ini dan test-nya (kasus test disalin dari calc_test.go).
 */
export type PreviewRules = {
  scheme: string;
  base_amount: number;
  next_hour_amount?: number | null;
  max_daily_amount?: number | null;
  grace_minutes?: number | null;
};

export type PreviewQuote = {
  amount: number;
  graceApplied: boolean;
  billableHours: number;
  fullDays: number;
  capped: boolean;
};

const HOUR = 60;
const DAY = 24 * HOUR;

/** Biaya untuk sesi berdurasi `minutes` menit (boleh pecahan). */
export function previewFee(r: PreviewRules, minutes: number): PreviewQuote | null {
  const q: PreviewQuote = { amount: 0, graceApplied: false, billableHours: 0, fullDays: 0, capped: false };
  const grace = r.grace_minutes ?? 0;
  if (r.scheme !== "lost_ticket" && grace > 0 && minutes <= grace) {
    q.graceApplied = true;
    return q;
  }
  if (r.scheme !== "progressive") {
    q.amount = r.base_amount;
    return q;
  }
  if (r.next_hour_amount == null) return null;

  const block = (h: number) => {
    const fee = r.base_amount + (h - 1) * r.next_hour_amount!;
    return r.max_daily_amount != null && fee > r.max_daily_amount
      ? { fee: r.max_daily_amount, capped: true }
      : { fee, capped: false };
  };

  q.fullDays = Math.floor(minutes / DAY);
  const rem = minutes - q.fullDays * DAY;
  if (q.fullDays > 0) {
    const b = block(24);
    q.amount += q.fullDays * b.fee;
    q.capped ||= b.capped;
    q.billableHours += 24 * q.fullDays;
  }
  if (rem > 0 || q.fullDays === 0) {
    const hours = Math.max(Math.ceil(rem / HOUR), 1);
    const b = block(hours);
    q.amount += b.fee;
    q.capped ||= b.capped;
    q.billableHours += hours;
  }
  return q;
}
