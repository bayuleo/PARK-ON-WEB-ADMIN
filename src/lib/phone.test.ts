import { describe, expect, it } from "vitest";
import { formatPhone, toE164 } from "./phone";

describe("toE164", () => {
  it.each([
    ["0812-3456-7890", "+6281234567890"],
    ["081234567890", "+6281234567890"],
    ["812 3456 7890", "+6281234567890"],
    ["6281234567890", "+6281234567890"],
    ["+62 812 3456 7890", "+6281234567890"],
    ["(0341) 123456", "+62341123456"],
  ])("%s", (i, want) => expect(toE164(i)).toBe(want));

  it.each(["", "abc", "0812", "+0812345678", "081234567890123456"])("menolak %s", (i) =>
    expect(toE164(i)).toBeNull(),
  );
});

describe("formatPhone", () => {
  it("nomor Indonesia", () => expect(formatPhone("+6281234567890")).toBe("0812-3456-7890"));
  it("kosong", () => expect(formatPhone(null)).toBe("—"));
});
