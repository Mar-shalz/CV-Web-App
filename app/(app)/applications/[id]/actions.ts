"use server";

import { flash } from "@/lib/toast";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { z } from "zod";
import { getViewer } from "@/lib/auth/viewer";
import { getApplication } from "@/lib/applications/data";
import { changeStatus, unsend, type OutcomeSource } from "@/lib/applications/status";
import { notify } from "@/lib/notifications/data";
import { PREP_LATER } from "@/lib/notifications/prep";
import { readEmployerMessage, type InviteDetails, type OutcomeSuggestion } from "@/lib/applications/outcome";
import { saveInvite } from "@/lib/shortlist/data";
import { allow, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { STATUSES, opensShortlist } from "@/lib/rules/status-flow";
import { markSent } from "@/lib/applications/pack";
import { isSentVia } from "@/lib/applications/sent-via";

type Result = { ok: true; shortlist?: boolean } | { ok: false; error: string };

const statusSchema = z.enum(STATUSES);

function refresh(id: string) {
  revalidatePath(`/applications/${id}`);
  revalidatePath("/applications");
  revalidatePath("/home");
}

/** One tap status update from the detail screen. */
export async function setStatus(applicationId: string, to: string): Promise<Result> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Please sign in again." };
  const status = statusSchema.safeParse(to);
  if (!status.success) return { ok: false, error: "That isn't a status we know." };
  if (viewer.preview) return { ok: true, shortlist: opensShortlist(status.data) };
  const res = await changeStatus(viewer, applicationId, status.data, { source: "tap" });
  if ("error" in res) return { ok: false, error: res.error };
  refresh(applicationId);
  return { ok: true, shortlist: opensShortlist(status.data) };
}

/**
 * Sent, from the board (D-201): a draft or packed application dragged to "Sent". The CV on
 * the application becomes the record, as when "I've sent it" is tapped anywhere else.
 */
export async function markSentVia(applicationId: string, via: string, then?: string): Promise<Result> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Please sign in again." };
  if (!isSentVia(via)) return { ok: false, error: "Tell us how you sent it." };
  const next = then ? statusSchema.safeParse(then) : null;
  if (next && !next.success) return { ok: false, error: "That isn't a status we know." };
  if (viewer.preview) return { ok: true };
  const res = await markSent(viewer, applicationId, { via });
  if ("error" in res) return { ok: false, error: res.error };
  // Dragged past Sent (D-202): sent first, then straight to where they put it.
  if (next?.success && next.data !== "sent") {
    const moved = await changeStatus(viewer, applicationId, next.data, { source: "tap", correction: true });
    if ("error" in moved) return { ok: false, error: moved.error };
  }
  refresh(applicationId);
  return { ok: true };
}

/**
 * A move on the board (founder round 34, D-202): any stage, back or forward, except out of
 * Not selected. "unsent" undoes "sent". Interview prep isn't opened here: the board asks
 * first whether they're ready.
 */
export async function moveOnBoard(applicationId: string, to: string): Promise<Result> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Please sign in again." };
  if (to === "unsent") {
    if (viewer.preview) return { ok: true };
    const res = await unsend(viewer, applicationId);
    if ("error" in res) return { ok: false, error: res.error };
    refresh(applicationId);
    return { ok: true };
  }
  const status = statusSchema.safeParse(to);
  if (!status.success) return { ok: false, error: "That isn't a status we know." };
  if (viewer.preview) return { ok: true };
  const res = await changeStatus(viewer, applicationId, status.data, { source: "tap", correction: true });
  if ("error" in res) return { ok: false, error: res.error };
  refresh(applicationId);
  return { ok: true };
}

/**
 * "Later" on "Ready to prepare for your interview?" (D-202): a reminder that pops up the
 * next time they open the app, and sits behind the bell until they start preparing.
 */
export async function prepLater(applicationId: string): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false };
  if (viewer.preview) return { ok: true };
  const app = await getApplication(viewer, applicationId);
  if (!app) return { ok: false };
  try {
    await notify(viewer.id, {
      kind: "application",
      title: `Get ready for your interview at ${app.employer}`.slice(0, 120),
      body: `You're invited to interview for ${app.title}. Practise the likely questions and a mock interview when you have ten minutes.`,
      link: `/applications/${app.id}/shortlist`,
      dedupeKey: `${PREP_LATER}${app.id}`,
    });
  } catch {
    return { ok: false };
  }
  return { ok: true };
}

/** Paste their reply: the model reads it and suggests, nothing changes yet. */
export async function readMessage(applicationId: string, message: string): Promise<{ ok: true; suggestion: OutcomeSuggestion } | { ok: false; error: string }> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Please sign in again." };
  const text = message.trim();
  if (text.length < 10) return { ok: false, error: "Paste the whole message so we can read it." };
  if (text.length > 6000) return { ok: false, error: "That message is very long. Paste just the part from the employer." };
  if (!(await allow("classify"))) return { ok: false, error: RATE_LIMITED_MESSAGE };
  const app = await getApplication(viewer, applicationId);
  if (!app) return { ok: false, error: "We couldn't find this application." };
  return { ok: true, suggestion: await readEmployerMessage(viewer, app, text) };
}

const confirmSchema = z.object({
  to: statusSchema,
  evidence: z.string().max(400).nullable(),
  source: z.enum(["forwarded_email", "pasted_sms"]),
  invite: z
    .object({ date: z.string().nullable(), time: z.string().nullable(), placeOrLink: z.string().max(300).nullable(), format: z.enum(["in_person", "video", "phone", "test", "unknown"]) })
    .nullable(),
});

/** The person confirmed what their message says. Verified when we found the quote in it. */
export async function confirmFromMessage(applicationId: string, input: { to: string; evidence: string | null; source: OutcomeSource; invite: InviteDetails | null }): Promise<Result> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Please sign in again." };
  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That didn't work on our side. Try again in a moment." };
  const { to, evidence, source, invite } = parsed.data;
  if (viewer.preview) return { ok: true, shortlist: opensShortlist(to) };
  const res = await changeStatus(viewer, applicationId, to, { source, evidence, verified: Boolean(evidence) });
  if ("error" in res) return { ok: false, error: res.error };
  // Only what the message says: an unknown field must not wipe what they typed on the prep page.
  if (invite && (to === "interview" || to === "second_interview" || to === "assessment")) await saveInvite(viewer, applicationId, Object.fromEntries(Object.entries(invite).filter(([, v]) => v !== null && v !== "unknown")));
  refresh(applicationId);
  return { ok: true, shortlist: opensShortlist(to) || to === "second_interview" };
}

/**
 * Deletes an application for good: its record, pack, prep and the CV file they logged.
 * The back office keeps only a count of deleted applications (D-108).
 */
export async function deleteApplication(applicationId: string): Promise<{ ok: false; error: string } | void> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Please sign in again." };
  if (viewer.preview) {
    await flash("Application deleted.");
    redirect("/applications");
  }
  const app = await getApplication(viewer, applicationId);
  if (!app) return { ok: false, error: "We couldn't find this application." };
  const supabase = await createClient();
  const { data: row } = await supabase.from("applications").select("*").eq("id", app.id).eq("user_id", viewer.id).maybeSingle();
  const file = (row as { external_cv_path?: string | null } | null)?.external_cv_path;
  if (file) await supabase.storage.from("cv-exports").remove([file]);
  const { error } = await supabase.from("applications").delete().eq("id", app.id).eq("user_id", viewer.id);
  if (error) return { ok: false, error: "We couldn't delete it just now. Try again." };
  try {
    await createAdminClient().rpc("count_deleted_application", { p_user: viewer.id });
  } catch {
    // The count is for the back office only; never block the delete on it.
  }
  revalidatePath("/applications");
  revalidatePath("/home");
  await flash("Application deleted.");
  redirect("/applications");
}
