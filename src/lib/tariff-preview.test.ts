import { describe, expect, it } from "vitest";
import { previewFee, type PreviewRules } from "./tariff-preview";
import { durationLabel, tariffSummary, versionStatus } from "./tariff";

// Kasus disalin dari PARK-ON-BACKEND internal/tariff/calc_test.go (angka contoh, bukan tarif resmi).
const flat: PreviewRules = { scheme: "flat", base_amount: 2000, grace_minutes: 5 };
const prog: PreviewRules = { scheme: "progressive", base_amount: 5000, next_hour_amount: 2000, max_daily_amount: 25000, grace_minutes: 5 };
const progNoCap: PreviewRules = { scheme: "progressive", base_amount: 3000, next_hour_amount: 1000 };
const period: PreviewRules = { scheme: "period", base_amount: 3000 };
const lost: PreviewRules = { scheme: "lost_ticket", base_amount: 20000, grace_minutes: 5 };

const S = 1 / 60;
const H = 60;

describe("previewFee sama dengan tariff.Calculate", () => {
  it.each([
    ["flat: putar balik dalam toleransi", flat, 4, 0, 0, 0, true, false],
    ["flat: tepat batas toleransi masih gratis", flat, 5, 0, 0, 0, true, false],
    ["flat: lewat toleransi", flat, 5 + S, 2000, 0, 0, false, false],
    ["flat: 10 jam tetap sekali bayar", flat, 10 * H, 2000, 0, 0, false, false],
    ["progresif: dalam toleransi", prog, 3, 0, 0, 0, true, false],
    ["progresif: 30 menit = jam pertama", prog, 30, 5000, 1, 0, false, false],
    ["progresif: tepat 1 jam", prog, H, 5000, 1, 0, false, false],
    ["progresif: 1 jam 1 menit = 2 jam", prog, H + 1, 7000, 2, 0, false, false],
    ["progresif: 3 jam", prog, 3 * H, 9000, 3, 0, false, false],
    ["progresif: 12 jam kena batas harian", prog, 12 * H, 25000, 12, 0, false, true],
    ["progresif: 24 jam", prog, 24 * H, 25000, 24, 1, false, true],
    ["progresif: 25 jam = 1 hari + jam pertama", prog, 25 * H, 30000, 25, 1, false, true],
    ["progresif: 2 hari 3 jam", prog, 51 * H, 25000 * 2 + 9000, 51, 2, false, true],
    ["progresif tanpa toleransi: 0 menit tetap jam pertama", progNoCap, 0, 3000, 1, 0, false, false],
    ["progresif tanpa batas: 30 jam", progNoCap, 30 * H, 3000 + 23 * 1000 + (3000 + 5 * 1000), 30, 1, false, false],
    ["periode: sekali bayar", period, 8 * H, 3000, 0, 0, false, false],
    ["denda tiket hilang tidak kena toleransi", lost, 1, 20000, 0, 0, false, false],
  ] as const)("%s", (_, r, min, amount, hours, days, grace, capped) => {
    expect(previewFee(r, min)).toEqual({ amount, billableHours: hours, fullDays: days, graceApplied: grace, capped });
  });

  it("progresif tanpa next_hour_amount tidak bisa dihitung", () => {
    expect(previewFee({ scheme: "progressive", base_amount: 1 }, 60)).toBeNull();
  });
});

describe("format", () => {
  it("durasi", () => {
    expect(durationLabel(1440)).toBe("24 jam");
    expect(durationLabel(90)).toBe("1 jam 30 menit");
    expect(durationLabel(10080)).toBe("7 hari");
    expect(durationLabel(30)).toBe("30 menit");
  });
  it("ringkasan", () => {
    expect(
      tariffSummary({ name: "x", vehicle_type: "mobil", scheme: "progressive", base_amount: 5000, next_hour_amount: 2000, max_daily_amount: 25000 }),
    ).toBe("Rp 5.000 jam pertama, +Rp 2.000/jam, maks Rp 25.000/24 jam");
  });
  it("status versi", () => {
    const now = Date.parse("2027-01-01T00:00:00Z");
    expect(versionStatus({ valid_from: "2027-02-01T00:00:00Z" }, now)).toBe("scheduled");
    expect(versionStatus({ valid_from: "2026-01-01T00:00:00Z", valid_to: "2026-06-01T00:00:00Z" }, now)).toBe("ended");
    expect(versionStatus({ valid_from: "2026-01-01T00:00:00Z", valid_to: "2027-06-01T00:00:00Z" }, now)).toBe("active");
  });
});
