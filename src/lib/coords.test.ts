import { describe, expect, it } from "vitest";
import { isValidCoord, parseCoordinates } from "./coords";

describe("parseCoordinates", () => {
  it.each([
    ["-8.130100, 112.572700", { lat: -8.1301, lng: 112.5727 }],
    ["-8.1301,112.5727", { lat: -8.1301, lng: 112.5727 }],
    ["-8.1301 112.5727", { lat: -8.1301, lng: 112.5727 }],
    ["-8,1301 112,5727", { lat: -8.1301, lng: 112.5727 }],
    ["-8,1301; 112,5727", { lat: -8.1301, lng: 112.5727 }],
    ["https://maps.google.com/?q=-8.1301,112.5727", { lat: -8.1301, lng: 112.5727 }],
    ["https://www.google.com/maps/@-7.8671,112.5239,17z", { lat: -7.8671, lng: 112.5239 }],
  ])("membaca %s", (input, want) => {
    expect(parseCoordinates(input)).toEqual(want);
  });

  it.each(["", "abc", "0,0", "-91, 112", "-8.1, 181", "-8.1"])("menolak %s", (input) => {
    expect(parseCoordinates(input)).toBeNull();
  });
});

describe("isValidCoord", () => {
  it("menolak (0,0) seperti backend", () => {
    expect(isValidCoord(0, 0)).toBe(false);
    expect(isValidCoord(-8.13, 112.57)).toBe(true);
  });
});
