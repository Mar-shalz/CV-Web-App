"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MatchView } from "@/lib/jobfeed/match";
import { acceptMatch, checkOpenNow, dismissMatch, searchMatches } from "@/app/(app)/matches/actions";
import { toast } from "@/components/ui/toaster";
import { Button, ButtonLink } from "@/components/ui/button";
import { Magicpen, Global, Calendar, Location, SearchStatus, TickCircle, ArrowRight2, CloseCircle, Export, Flash, ShieldTick } from "@/components/icons";

const HOUR = 3_600_000;
const daysAgo = (iso: string) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86_400_000));
const dayWord = (iso: string) => {
  const d = daysAgo(iso);
  return d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};
const when = (iso: string | null) => (iso ? `Posted ${dayWord(iso)}` : null);

/**
 * Jobs for you (founder rounds 34 to 40, D-205, D-208 to D-211): what the daily search found
 * with how well the person matches each: `minMatch`% or more first, then the rest for them
 * to decide (founder round 49). The search runs by itself every day, so
 * there's no Search button (round 40); opening the page runs it only when the cron hasn't
 * reached them in a day. Tailor moves a job to their CV and then My Applications (founder
 * round 52 removed Tailor ahead). The list comes newest first: jobs new on it, marked New, then the most recently posted (round 39).
 * Opening the page checks the jobs here are still listed; closed ones leave (round 42).
 */
export function MatchesView({ items: initial, searchedAt, preview, minMatch }: { items: MatchView[]; searchedAt: string | null; preview: boolean; minMatch: number }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [searching, setSearching] = useState(false);
  const [busy, start] = useTransition();
  const started = useRef(false);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setItems(initial), [initial]);

  function search() {
    setSearching(true);
    start(async () => {
      const res = await searchMatches();
      setSearching(false);
      if ("error" in res) return toast(res.error, "error");
      if (res.matched) toast(`${res.matched} new ${res.matched === 1 ? "job fits" : "jobs fit"} you.`);
      router.refresh();
    });
  }

  // The daily search, when the last one is a day old (once per visit).
  useEffect(() => {
    if (started.current || preview) return;
    started.current = true;
    // Runs once on open; search() reads nothing that changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!searchedAt || Date.now() - Date.parse(searchedAt) > 20 * HOUR) search();
    // The search checks the list itself, so this runs only without one.
    else
      checkOpenNow()
        .then((r) => {
          if (r.closed) {
            toast(`${r.closed} ${r.closed === 1 ? "job has" : "jobs have"} closed and left your list.`);
            router.refresh();
          }
        })
        .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function tailor(m: MatchView) {
    start(async () => {
      const res = await acceptMatch(m.id);
      if (!res.ok) {
        if (res.closed) setItems((xs) => xs.filter((x) => x.id !== m.id));
        return toast(res.error, "error");
      }
      router.push(res.href);
    });
  }

  function dismiss(m: MatchView) {
    setItems((xs) => xs.filter((x) => x.id !== m.id));
    start(async () => {
      await dismissMatch(m.id);
      toast("Taken off your list.");
    });
  }

  return (
    <div className="space-y-3">
      {searching ? (
        <p aria-live="polite" className="flex items-center gap-3 rounded-[var(--radius-card)] border border-brand-200 bg-brand-50 p-4 text-sm font-medium text-brand-800">
          <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-brand-600 border-r-transparent" aria-hidden="true" />
          Looking for new jobs that fit you and checking each one against your experience. This can take a few minutes.
        </p>
      ) : null}

      {items.length ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {items.map((m) => (
            <li key={m.id} className="@container flex flex-col rounded-[var(--radius-card)] border border-ink-150 bg-white p-4 shadow-card">
              <div className="flex flex-wrap items-center gap-2">
                {m.isNew ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-fresh-600 py-0.5 pl-1.5 pr-2 text-[0.6875rem] font-bold uppercase tracking-[0.06em] text-white">
                    <Flash size={12} variant="bulk" />
                    New
                  </span>
                ) : null}
                {m.percent >= minMatch ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-proof-50 px-2.5 py-1 text-xs font-bold text-proof-700 ring-1 ring-proof-100">
                    <TickCircle size={14} variant="bulk" />
                    {m.percent}% match
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-ink-75 px-2.5 py-1 text-xs font-bold text-ink-700 ring-1 ring-ink-150">{m.percent}% match</span>
                )}
                {m.postedAt ? (
                  <span className="inline-flex items-center gap-1 text-xs text-ink-500">
                    <Calendar size={14} />
                    {when(m.postedAt)}
                  </span>
                ) : null}
                {m.listedAt ? (
                  <span className="inline-flex items-center gap-1 text-xs text-ink-500">
                    <ShieldTick size={14} />
                    Still listed {dayWord(m.listedAt)}
                  </span>
                ) : null}
                {m.tailored ? (
                  <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800">CV ready</span>
                ) : null}
              </div>
              <h3 className="mt-2 text-[1.0625rem] font-semibold leading-6 text-ink-900">{m.title}</h3>
              <p className="text-sm text-ink-600">{m.employer}</p>
              {m.location ? (
                <p className="mt-1 flex items-center gap-1 text-[0.8125rem] text-ink-500">
                  {m.remote ? <Global size={14} /> : <Location size={14} />}
                  {m.location}
                </p>
              ) : null}
              {/* An office job abroad is listed only when the post offers visa sponsorship or relocation (founder round 42). */}
              {m.sponsor ? (
                <p className="mt-1.5 inline-flex w-fit items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800">
                  <Global size={14} />
                  Offers visa sponsorship or relocation
                </p>
              ) : null}
              <p className="mt-2 text-xs text-ink-500">
                {m.credit ? (
                  <a href={m.credit.link} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                    {m.credit.text}
                  </a>
                ) : (
                  "From the employer's own careers page"
                )}
                {m.jobId ? (
                  <>
                    {" · "}
                    <Link href={`/jobs/${m.jobId}/check`} className="font-semibold text-brand-700 hover:underline">
                      See how you match
                    </Link>
                  </>
                ) : null}
              </p>
              {/* Not for me first and Tailor last (founder round 40): the main action sits at the end, nearest the thumb. */}
              <div className="mt-auto grid gap-2 pt-4 @md:grid-cols-3">
                <button type="button" onClick={() => dismiss(m)} disabled={busy} className="inline-flex min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-3 text-sm font-semibold text-ink-500 hover:bg-ink-75 hover:text-ink-800">
                  <CloseCircle size={16} />
                  Not for me
                </button>
                <a href={m.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-ink-200 px-3 text-sm font-semibold text-ink-800 hover:bg-ink-75">
                  View job <Export size={16} />
                </a>
                <Button pending={busy} onClick={() => tailor(m)} disabled={busy} className="whitespace-nowrap @md:px-3">
                  <Magicpen size={18} variant="bulk" />
                  {m.tailored ? "Review my CV" : "Tailor my CV"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : !searching ? (
        <section className="mx-auto max-w-xl rounded-[var(--radius-card)] border border-ink-150 bg-white p-8 text-center shadow-card">
          <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-brand-50 text-brand-700">
            <SearchStatus size={30} variant="bulk" />
          </span>
          <h2 className="mt-4 font-display text-xl font-semibold text-ink-900">No Matches Yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-[0.9375rem] leading-6 text-ink-600">We look every day for jobs in the roles you go for, and show how well you match each one.</p>
          <ul className="mx-auto mt-4 max-w-sm space-y-2 text-left text-[0.8125rem] leading-5 text-ink-700">
            <li className="flex gap-2">
              <ArrowRight2 size={16} className="mt-0.5 shrink-0 text-brand-600" />
              Confirm more of your experience: the fuller it is, the better we can match you.
            </li>
            <li className="flex gap-2">
              <ArrowRight2 size={16} className="mt-0.5 shrink-0 text-brand-600" />
              Check a job you like: we search for roles like the ones you go for.
            </li>
          </ul>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Link href="/experience" className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700">
              My experience
            </Link>
            <Link href="/jobs/new" className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-ink-200 px-5 text-sm font-semibold text-ink-800 hover:bg-ink-75">
              Check a job
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
