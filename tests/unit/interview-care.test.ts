import { describe, expect, it } from "vitest";
import { careDue } from "@/lib/shortlist/logistics";

describe("care check-in after an interview (round 52)", () => {
  const invite = { date: "2026-12-01", time: "10:00" }; // 09:00 UTC
  it("waits 6 hours after the set time", () => {
    expect(careDue(invite, new Date("2026-12-01T14:59:00Z"))).toBe(false);
    expect(careDue(invite, new Date("2026-12-01T15:00:00Z"))).toBe(true);
  });
  it("stops after a week, and needs both date and time", () => {
    expect(careDue(invite, new Date("2026-12-09T09:00:00Z"))).toBe(false);
    expect(careDue({ date: "2026-12-01", time: null }, new Date("2026-12-02T00:00:00Z"))).toBe(false);
    expect(careDue({ date: "bad", time: "10:00" }, new Date())).toBe(false);
  });
});
