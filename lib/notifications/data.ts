import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Viewer } from "@/lib/auth/viewer";
import { accessOf } from "@/lib/entitlements";
import { PREP_LATER } from "./prep";
import { careDue } from "@/lib/shortlist/logistics";

export type InboxKind = "message" | "payment" | "pass" | "trial" | "application" | "system" | "announcement";
export type InboxItem = { id: string; kind: InboxKind; title: string; body: string | null; link: string | null; at: string; unread: boolean };
export type Inbox = { items: InboxItem[]; unread: number };

const HOUR = 3_600_000;

function previewInbox(): Inbox {
  const ago = (h: number) => new Date(Date.now() - h * HOUR).toISOString();
  const items: InboxItem[] = [
    { id: "p1", kind: "trial", title: "Your free trial ends tomorrow", body: "You have 3 tailored CVs left. Your experience and applications stay free after the trial.", link: "/pass", at: ago(2), unread: true },
    { id: "p2", kind: "announcement", title: "Graduate programme season is here", body: "Big banks and the Big 4 open their graduate programmes this month. Check each job before you apply: we'll tell you if you qualify.", link: null, at: ago(26), unread: true },
    { id: "p3", kind: "payment", title: "Payment confirmed", body: "Interview boost, ₦1,500. Interview prep is open for Audit Associate.", link: "/applications/r1/shortlist", at: ago(80), unread: false },
  ];
  return { items, unread: items.filter((i) => i.unread).length };
}

/** Messages from the team, payment receipts and account reminders, newest first. */
export async function getInbox(viewer: Viewer): Promise<Inbox> {
  if (viewer.preview) return previewInbox();
  const supabase = await createClient();
  await interviewCare(viewer, supabase).catch(() => {}); // a missed check-in must never break the app
  const [{ data: personal }, { data: live }, { data: reads }] = await Promise.all([
    supabase.from("notifications").select("id, kind, title, body, link, created_at, read_at").eq("user_id", viewer.id).order("created_at", { ascending: false }).limit(30),
    supabase.from("announcements").select("id, title, body, link, audience, starts_at").order("starts_at", { ascending: false }).limit(10),
    supabase.from("announcement_reads").select("announcement_id").eq("user_id", viewer.id),
  ]);
  const access = accessOf(viewer);
  const fits = (audience: string) =>
    audience === "everyone" || (audience === "pass" && access.kind === "pass") || (audience === "no_pass" && access.kind !== "pass") || (audience === "trial" && (access.kind === "trial" || access.kind === "trial_ready"));
  const read = new Set((reads ?? []).map((r) => r.announcement_id));

  const items: InboxItem[] = [
    ...(personal ?? []).map((n) => ({ id: n.id, kind: n.kind as InboxKind, title: n.title, body: n.body, link: n.link, at: n.created_at, unread: !n.read_at })),
    ...(live ?? []).filter((a) => fits(a.audience)).map((a) => ({ id: `a:${a.id}`, kind: "announcement" as const, title: a.title, body: a.body, link: a.link, at: a.starts_at, unread: !read.has(a.id) })),
  ]
    .sort((x, y) => y.at.localeCompare(x.at))
    .slice(0, 30);
  return { items, unread: items.filter((i) => i.unread).length };
}

type CareRow = { application_id: string; invite_details: { date?: string | null; time?: string | null } | null; applications: { status: string; job_snapshot: { parsed?: { employer_name?: string | null } | null } | null } | null };

/**
 * Care after an interview (founder round 52): 6 hours after the date and time the person
 * set, one message asking how it went, while the job is still at Interview.
 */
async function interviewCare(viewer: Viewer, supabase: Awaited<ReturnType<typeof createClient>>): Promise<void> {
  const weekAgo = new Date(Date.now() - 8 * 86_400_000).toISOString().slice(0, 10);
  const { data } = await supabase
    .from("shortlist_sessions")
    .select("application_id, invite_details, applications(status, job_snapshot)")
    .eq("user_id", viewer.id)
    .gte("invite_details->>date", weekAgo)
    .limit(20);
  const due = ((data ?? []) as unknown as CareRow[]).filter(
    (r) => r.invite_details && ["interview", "second_interview"].includes(r.applications?.status ?? "") && careDue({ date: r.invite_details.date ?? null, time: r.invite_details.time ?? null }),
  );
  if (!due.length) return;
  const key = (r: CareRow) => `interview_care:${r.application_id}:${r.invite_details?.date}`;
  const { data: sent } = await supabase.from("notifications").select("dedupe_key").eq("user_id", viewer.id).in("dedupe_key", due.map(key));
  const done = new Set((sent ?? []).map((n) => n.dedupe_key));
  for (const r of due.filter((d) => !done.has(key(d)))) {
    const employer = r.applications?.job_snapshot?.parsed?.employer_name;
    await notify(viewer.id, {
      kind: "application",
      title: employer ? `How did your interview at ${employer} go?` : "How did your interview go?",
      body: "We hope it went well. While it's fresh, note the questions they asked and how you answered. It helps with the next one, whatever they decide.",
      link: `/applications/${r.application_id}/debrief`,
      dedupeKey: key(r),
    });
  }
}

/** Opening the panel marks everything in it as read. */
export async function markInboxRead(viewer: Viewer, ids: string[]): Promise<void> {
  if (viewer.preview || !ids.length) return;
  const supabase = await createClient();
  const personal = ids.filter((i) => /^[0-9a-f-]{36}$/.test(i));
  const announcements = ids.filter((i) => i.startsWith("a:")).map((i) => i.slice(2)).filter((i) => /^[0-9a-f-]{36}$/.test(i));
  if (personal.length) await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", viewer.id).in("id", personal).is("read_at", null);
  if (announcements.length) await supabase.from("announcement_reads").upsert(announcements.map((announcement_id) => ({ user_id: viewer.id, announcement_id })), { onConflict: "user_id,announcement_id", ignoreDuplicates: true });
}

/**
 * Writes one personal notification with the service role. A dedupe key makes repeats
 * (a retried webhook, a daily job running twice) a no op.
 */
export async function notify(userId: string, n: { kind: Exclude<InboxKind, "announcement">; title: string; body?: string | null; link?: string | null; dedupeKey?: string }): Promise<void> {
  const { error } = await createAdminClient()
    .from("notifications")
    .insert({ user_id: userId, kind: n.kind, title: n.title.slice(0, 120), body: n.body?.slice(0, 600) ?? null, link: n.link ?? null, dedupe_key: n.dedupeKey ?? null });
  // 23505 is the dedupe key doing its job.
  if (error && error.code !== "23505") throw error;
}

export type PrepNudge = { title: string; body: string | null; link: string };

/**
 * The newest interview prep reminder not yet acted on (D-202), to pop up when the person
 * opens the app. Null when there is none.
 */
export async function getPrepNudge(viewer: Viewer): Promise<PrepNudge | null> {
  if (viewer.preview) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("title, body, link").eq("user_id", viewer.id).like("dedupe_key", `${PREP_LATER}%`).is("read_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.link ? { title: data.title, body: data.body, link: data.link } : null;
}

/** Preparation started (the prep screen opened): the reminder has done its job. */
export async function clearPrepNudge(viewer: Viewer, applicationId: string): Promise<void> {
  if (viewer.preview) return;
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", viewer.id).eq("dedupe_key", `${PREP_LATER}${applicationId}`).is("read_at", null);
}
