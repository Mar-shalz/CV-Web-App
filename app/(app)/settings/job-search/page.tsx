import type { Metadata } from "next";
import Link from "next/link";
import { requireReadyViewer } from "@/lib/auth/viewer";
import { SettingsShell } from "@/components/settings/settings-shell";
import { RolesForm } from "@/components/matches/roles-form";
import { searchRoles } from "@/lib/jobfeed/match";
import { LIMITS, MARKETS } from "@/lib/config";
import { marketsLabel } from "@/lib/markets";

export const metadata: Metadata = { title: "Your Job Search" };

/** Your job search (founder round 55: its own screen): the roles Jobs for You looks for, and where. */
export default async function JobSearchPage() {
  const viewer = await requireReadyViewer();
  const roles = await searchRoles(viewer);
  const home = MARKETS.countries.find((x) => x.code === viewer.homeCountry)?.label ?? viewer.homeCountry;
  return (
    <SettingsShell title="Your job search" intro="What Jobs for You looks for, and where.">
      <section className="space-y-5 rounded-[var(--radius-card)] border border-ink-150 bg-white p-5 shadow-card lg:p-6">
        <RolesForm roles={roles.roles} chosen={roles.chosen} max={LIMITS.matches.roles} inline />
        <div className="flex items-center justify-between gap-3 border-t border-ink-150 pt-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink-900">Where you live and apply</p>
            <p className="text-[0.8125rem] leading-5 text-ink-500">Live in {home}. Applying in {marketsLabel(viewer.targetMarkets, viewer.homeCountry) || home}.</p>
          </div>
          <Link href="/onboarding/setup" className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">
            Change
          </Link>
        </div>
      </section>
    </SettingsShell>
  );
}
