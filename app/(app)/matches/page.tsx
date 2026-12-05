import type { Metadata } from "next";
import { requireReadyViewer } from "@/lib/auth/viewer";
import { listMatches } from "@/lib/jobfeed/match";
import { MatchesView } from "@/components/matches/matches-view";
import Link from "next/link";
import { JobsSwitch } from "@/components/shell/jobs-switch";
import { LIMITS } from "@/lib/config";
import { countryNames, reachOf } from "@/lib/markets";
import { searchRoles } from "@/lib/jobfeed/match";

export const metadata: Metadata = { title: "Jobs for You" };

// Opening the page runs the search, fit checks included, when the cron hasn't reached them (D-205, D-211).
export const maxDuration = 300;

export default async function MatchesPage() {
  const viewer = await requireReadyViewer();
  const [m, roles] = await Promise.all([listMatches(viewer), searchRoles(viewer)]);
  const home = countryNames([viewer.homeCountry]);
  const { away } = reachOf(viewer.targetMarkets, viewer.homeCountry);
  return (
    <div className="space-y-3">
      <JobsSwitch on="matches" />
      <header className="animate-rise">
        <h1 className="font-display text-[1.75rem] font-semibold leading-9 tracking-[-0.03em] text-ink-900 lg:text-[2.125rem] lg:leading-10">Jobs for You</h1>
        <p className="mt-1 text-[0.9375rem] text-ink-600">
          Every day we search employers&apos; own careers pages and remote job boards for jobs like the ones you go for, posted in the last {LIMITS.matches.max_age_days} days. Each shows how well you match it: jobs you match {LIMITS.matches.min_match}% or more come first, and you decide on the rest. Tailor one and it moves to My Applications. We never apply for you.
        </p>
        {/* One line for what we search and where, edited in one place: the profile (founder round 53). */}
        <p className="mt-3 rounded-[var(--radius-card)] border border-ink-150 bg-white p-4 text-[0.8125rem] leading-5 text-ink-600 shadow-card">
          {roles.roles.length ? <>Searching for {roles.roles.join(", ")}{roles.chosen ? "" : " (from your experience)"}: </> : <>Add a job you&apos;ve done, or name the roles you want. We search </>}
          jobs in {home}, {away.length ? <>office jobs abroad that offer visa sponsorship ({countryNames(away)}), </> : null}and remote jobs open to people in {home}.{" "}
          <Link href="/settings/profile#job-search" className="font-semibold text-brand-700 hover:underline">
            Edit your job search
          </Link>
        </p>
      </header>
      {m.ready ? (
        <MatchesView items={m.items} searchedAt={m.searchedAt} preview={viewer.preview} minMatch={LIMITS.matches.min_match} />
      ) : (
        <p className="rounded-[var(--radius-card)] border border-ink-150 bg-white p-5 text-sm text-ink-600 shadow-card">Jobs for You is almost ready. It switches on after the next app update.</p>
      )}
    </div>
  );
}
