import { MARKETS } from "@/lib/config";

// Where someone applies: the country they live in, abroad, or both (D-085; any home country
// since founder round 53, so the region id "nigeria" now means "where I live"). No country list: the job post
// decides the country for each CV (lib/rules/destination.ts).

/** Stored in users.target_markets for "abroad". Older accounts may hold country codes. */
export const ABROAD = "INTL";

export type Region = "nigeria" | "abroad" | "both";

export function regionOf(markets: string[], homeCountry: string = MARKETS.home_default): Region | null {
  const home = markets.includes(homeCountry);
  const away = markets.some((m) => m !== homeCountry);
  if (home && away) return "both";
  if (home) return "nigeria";
  if (away) return "abroad";
  return null;
}

export function marketsFor(region: Region, homeCountry: string = MARKETS.home_default): string[] {
  return region === "nigeria" ? [homeCountry] : region === "abroad" ? [ABROAD] : [homeCountry, ABROAD];
}

export function marketsLabel(markets: string[], homeCountry: string = MARKETS.home_default): string {
  const r = regionOf(markets, homeCountry);
  const home = countryNames([homeCountry]);
  return r === "both" ? `${home} and abroad` : r === "abroad" ? "Abroad" : r === "nigeria" ? home : "";
}

/** Real country codes only, for destination detection. */
export function countryMarkets(markets: string[]): string[] {
  return markets.filter((m) => m !== ABROAD);
}

/**
 * Where Jobs for You looks for someone (founder rounds 40 to 42, D-211 to D-213): the country
 * they live in, the countries they apply to for office jobs ("Abroad" means the countries in
 * markets.json abroad_default; older accounts may name their own), and the countries they've
 * said they can already work in (profiles.right_to_work), where no visa is needed.
 */
export type Reach = { home: string; away: string[]; canWork: string[] };

export function reachOf(markets: string[], home: string, canWork: string[] = []): Reach {
  const named = countryMarkets(markets);
  const away = markets.includes(ABROAD) && !named.some((c) => c !== home) ? [...named, ...MARKETS.abroad_default] : named;
  return { home, away: [...new Set(away)].filter((c) => c !== home), canWork };
}

/** Country names from codes, for copy: "United Kingdom, Canada". */
export function countryNames(codes: string[]): string {
  return codes.map((c) => MARKETS.countries.find((m) => m.code === c)?.label ?? c).join(", ");
}
