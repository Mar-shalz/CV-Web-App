import { describe, expect, it } from "vitest";
import { noEmDash } from "@/lib/ai/run";
import { marketsFor, marketsLabel, reachOf, regionOf } from "@/lib/markets";
import { detectDestination } from "@/lib/rules/destination";
import { EMPTY_JOB } from "@/lib/jobs/schema";

describe("round 53", () => {
  it("strips em dashes from every string in a model reply, keeping en dashes", () => {
    expect(noEmDash({ a: "Led a team — of 4", b: ["x—y", 3], c: { d: "2019–2021" } })).toEqual({ a: "Led a team, of 4", b: ["x, y", 3], c: { d: "2019–2021" } });
  });

  it("works for people who live outside Nigeria", () => {
    expect(marketsFor("nigeria", "GH")).toEqual(["GH"]);
    expect(marketsFor("both", "KE")).toEqual(["KE", "INTL"]);
    expect(regionOf(["GH", "INTL"], "GH")).toBe("both");
    expect(regionOf(["GH"], "GH")).toBe("nigeria");
    expect(marketsLabel(["GH", "INTL"], "GH")).toBe("Ghana and abroad");
    expect(reachOf(["KE", "INTL"], "KE").away).not.toContain("KE");
    // Nigerian accounts read exactly as before.
    expect(marketsLabel(["NG", "INTL"])).toBe("Nigeria and abroad");
    expect(regionOf(["NG"])).toBe("nigeria");
  });

  it("falls back to the home country when a post gives no location", () => {
    expect(detectDestination(EMPTY_JOB, ["GH"]).country).toBe("GH");
  });
});
