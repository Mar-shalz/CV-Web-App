import { scanFormFields, fillFormFields, isApplicationForm } from "./autofill.js";
import { APP_URL } from "./config.js";
import { detectJob, pickArea } from "./detect.js";
import { composeWithCv, blobToBase64 } from "./gmail.js";

// The side panel (D-144). It stays open while you browse, reads the job on the page you're
// on, and checks, saves or sends it to Receipts. It is built with DOM calls only: nothing
// from a web page or the server is ever turned into HTML.

const view = document.getElementById("view");
const $ = (id) => document.getElementById(id);

// Icons: our own fixed SVG, never page data.
const ICON = {
  shield: '<path d="M10.5 2.2 5.5 4.1C4.3 4.5 3.4 5.8 3.4 7.1v7.4c0 1.2.8 2.7 1.7 3.4l4.3 3.2c1.4 1 3.7 1 5.1 0l4.3-3.2c1-.7 1.7-2.2 1.7-3.4V7.1c0-1.3-.9-2.6-2.1-3l-5-1.9c-.8-.3-2.1-.3-2.9 0Z" fill="currentColor" opacity=".4"/><path d="m10.7 14.2-2-2a.8.8 0 1 1 1.1-1.1l1.4 1.4 3.6-3.6a.8.8 0 1 1 1.1 1.1l-4.1 4.2a.8.8 0 0 1-1.1 0Z" fill="currentColor"/>',
  magic: '<path d="m3.5 20.5 13-13-2-2-13 13 2 2Z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="m14.5 5.5 4 4M9 2.5l.6 1.4L11 4.5l-1.4.6L9 6.5l-.6-1.4L7 4.5l1.4-.6L9 2.5ZM19 2.5l.6 1.4 1.4.6-1.4.6L19 6.5l-.6-1.4-1.4-.6 1.4-.6.6-1.4ZM19 12.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" fill="none"/>',
  bookmark: '<path d="M16.8 2H7.2C5.1 2 3.4 3.7 3.4 5.8v14.1c0 1.8 1.3 2.5 2.8 1.7l4.4-2.5c.5-.3 1.3-.3 1.8 0l4.4 2.5c1.5.8 2.8.1 2.8-1.7V5.8C20.6 3.7 18.9 2 16.8 2Z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/>',
  briefcase: '<path d="M8 22h8c4 0 4.7-1.6 4.9-3.6l.8-8C22 8 21.3 6 17 6H7c-4.3 0-5 2-4.7 4.4l.8 8C3.3 20.4 4 22 8 22Z" fill="currentColor" opacity=".4"/><path d="M8 6v-.8C8 3.4 8 2 11.2 2h1.6C16 2 16 3.4 16 5.2V6M21.7 11A16.5 16.5 0 0 1 14 13.8v.7c0 1.1 0 1.1-2 1.1s-2 0-2-1.1v-.7a16.6 16.6 0 0 1-7.5-2.7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/>',
  scan: '<path d="M2 9V6.5C2 4 4 2 6.5 2H9M15 2h2.5C20 2 22 4 22 6.5V9M22 16v1.5c0 2.5-2 4.5-4.5 4.5H16M9 22H6.5C4 22 2 20 2 17.5V15M7 12h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/>',
  tick: '<path d="M12 22c5.5 0 10-4.5 10-10S17.5 2 12 2 2 6.5 2 12s4.5 10 10 10Z" fill="currentColor" opacity=".25"/><path d="m7.8 12 2.8 2.8 5.6-5.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  cross: '<path d="M12 22c5.5 0 10-4.5 10-10S17.5 2 12 2 2 6.5 2 12s4.5 10 10 10Z" fill="currentColor" opacity=".25"/><path d="m9.2 14.8 5.6-5.6M14.8 14.8 9.2 9.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
  minus: '<path d="M12 22c5.5 0 10-4.5 10-10S17.5 2 12 2 2 6.5 2 12s4.5 10 10 10Z" fill="currentColor" opacity=".25"/><path d="M8 12h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
  warn: '<path d="M12 22c5.5 0 10-4.5 10-10S17.5 2 12 2 2 6.5 2 12s4.5 10 10 10Z" fill="currentColor" opacity=".25"/><path d="M12 7.5v5M12 16h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>',
  user: '<path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z" fill="currentColor" opacity=".4"/><path d="M20.6 22c0-3.9-3.9-7-8.6-7s-8.6 3.1-8.6 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/>',
  key: '<path d="M19.8 14.9a7.4 7.4 0 0 1-7.4 1.8L7.7 21.4c-.3.4-1 .6-1.6.6H3.9c-.8 0-1.5-.7-1.5-1.5v-2.2c0-.6.3-1.3.7-1.6l4.7-4.7a7.4 7.4 0 1 1 12 3Z" fill="currentColor" opacity=".35"/><path d="M14.5 11.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" fill="currentColor"/>',
  share: '<path d="M16.96 6.17c2 1.39 3.38 3.6 3.66 6.15M3.49 12.37A8.6 8.6 0 0 1 7.1 6.22M8.19 20.94a8.6 8.6 0 0 0 7.56.05M12.05 7.7a2.47 2.47 0 1 0 0-4.94 2.47 2.47 0 0 0 0 4.94ZM4.83 19.92a2.47 2.47 0 1 0 0-4.94 2.47 2.47 0 0 0 0 4.94ZM19.17 19.92a2.47 2.47 0 1 0 0-4.94 2.47 2.47 0 0 0 0 4.94Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  close: '<path d="m7 7 10 10M17 7 7 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
  whatsapp: '<path fill="currentColor" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>',
  xlogo: '<path fill="currentColor" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/>',
  send: '<path d="m7.4 6.3 8.5-2.8c3.8-1.3 5.9.8 4.6 4.6l-2.8 8.5c-1.9 5.7-5 5.7-6.9 0l-.8-2.5-2.5-.8c-5.7-1.9-5.7-5 0-6.9ZM10.1 13.6l3.6-3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  external: '<path d="M13 11 21.2 2.8M22 6.8V2h-4.8M11 2H9C4 2 2 4 2 9v6c0 5 2 7 7 7h6c5 0 7-2 7-7v-2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
};
function icon(name, size = 20, cls = "") {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("width", size);
  s.setAttribute("height", size);
  s.setAttribute("aria-hidden", "true");
  if (cls) s.setAttribute("class", cls);
  s.innerHTML = ICON[name]; // fixed strings above only
  return s;
}

/** Element builder: text always goes in as text. */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(typeof kid === "string" ? document.createTextNode(kid) : kid);
  return el;
}
// The note that sits above an open job while you're on another page (set by showOpen).
let keptNote = null;
let formNote = null; // "Fill this form", on top whenever the page has an application form (D-217)
const show = (...nodes) => view.replaceChildren(...(formNote && token ? [formNote] : []), ...(keptNote ? [keptNote] : []), ...nodes.filter((n) => n != null && n !== false));

// ---------------------------------------------------------------------------------------
// Account
// ---------------------------------------------------------------------------------------
let token = null;
let me = null;

async function api(path, body) {
  const res = await fetch(`${APP_URL}${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const isJson = (res.headers.get("content-type") || "").includes("application/json");
  // A protected deployment answers with its own sign in page, not our JSON: don't sign out for that.
  if (!isJson) throw new Error(`__APP_NAME__ at ${new URL(APP_URL).host} isn't answering the extension. If the site is protected (Vercel Deployment Protection), turn that off, or rebuild the extension for your live address.`);
  if (res.status === 401) {
    await signOutLocal();
    throw new Error("signin");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new Error(data.error || "Something didn't work on our side. Try again.");
  return data;
}

async function signOutLocal() {
  token = null;
  me = null;
  await chrome.storage.local.remove(["token", "name"]);
  $("profile").hidden = true;
  signedOut();
}

function setProfile() {
  $("profile").hidden = false;
  $("initials").textContent = me.initials;
  $("who-name").textContent = me.name;
  $("who-email").textContent = `${me.email} · ${new URL(APP_URL).host}`;
}

$("avatar").addEventListener("click", () => {
  const open = $("menu").hidden;
  $("menu").hidden = !open;
  $("avatar").setAttribute("aria-expanded", String(open));
});
document.addEventListener("click", (e) => {
  if (!$("profile").contains(e.target)) {
    $("menu").hidden = true;
    $("avatar").setAttribute("aria-expanded", "false");
  }
});
$("open-app").addEventListener("click", () => chrome.tabs.create({ url: `${APP_URL}/home` }));
$("sign-out").addEventListener("click", async () => {
  $("menu").hidden = true;
  try {
    await fetch(`${APP_URL}/api/ext/signout`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
  } catch {}
  await signOutLocal();
});

function signedOut() {
  show(
    h(
      "section",
      { class: "card hero" },
      h("div", { class: "art" }, icon("key", 30)),
      h("h1", {}, "Sign in to __APP_NAME__"),
      h("p", {}, "Sign in once, and the panel can check jobs and save them to your account while you browse."),
      h(
        "ul",
        { class: "points" },
        ["Is this job real? Checked right here", "Save any job for later", "Tailor your CV to it in one tap"].map((t) => h("li", {}, icon("tick", 18), t)),
      ),
      h("button", { class: "btn primary", type: "button", onclick: () => chrome.tabs.create({ url: `${APP_URL}/extension/connect` }) }, icon("user", 18), "Sign in"),
      h("p", { class: "small" }, "We open __APP_NAME__ in a tab. Sign in there, and this panel signs in by itself."),
    ),
  );
}

// ---------------------------------------------------------------------------------------
// Reading the page
// ---------------------------------------------------------------------------------------
let current = null; // what the page gave us: { url, host, title, company, location, text, source, jobLike, images }
const captured = new Map(); // page url + text length -> { jobId, title, employer, location }
const keyOf = (d) => `${d.url}|${d.text.length}|${d.image ? "img" : ""}`;

async function hasAllSites() {
  return chrome.permissions.contains({ origins: ["<all_urls>"] });
}

function allowCard() {
  show(
    h(
      "section",
      { class: "card hero" },
      h("div", { class: "art" }, icon("scan", 30)),
      h("h1", {}, "Let __APP_NAME__ read job pages"),
      h("p", {}, "Chrome asks once. __APP_NAME__ reads a page only when this panel is open on it, and only sends the job advert."),
      h(
        "button",
        {
          class: "btn primary",
          type: "button",
          onclick: async () => {
            const ok = await chrome.permissions.request({ origins: ["<all_urls>"] });
            if (ok) scan();
          },
        },
        "Allow",
      ),
    ),
  );
}

function scanning() {
  show(
    h(
      "section",
      { class: "card" },
      h("div", { class: "working" }, h("span", { class: "spin", "aria-hidden": "true" }), h("p", {}, h("strong", {}, "Scanning this page"))),
      h("div", { class: "skeleton", style: "margin-top:14px;width:80%" }),
      h("div", { class: "skeleton", style: "margin-top:8px;width:55%" }),
    ),
  );
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// ---------------------------------------------------------------------------------------
// The open job (founder, round 18): once a job is scanned, it stays in the panel while you
// browse, with its check results, until you close it. Kept in memory only, so closing the
// panel and opening it again starts afresh (founder, round 20).
// ---------------------------------------------------------------------------------------
let openJob = null; // { current, captured, view, saved }

async function keepOpen(patch = {}) {
  if (!current) return;
  openJob = { ...(openJob || {}), current, captured: captured.get(keyOf(current)) || openJob?.captured || null, ...patch };
}

async function closeJob() {
  openJob = null;
  current = null;
  keptNote = null;
  scanFresh();
}

/** The open job again, with a note when the page you're on isn't where you scanned it. */
async function showOpen() {
  current = openJob.current;
  if (openJob.captured) captured.set(keyOf(current), openJob.captured);
  const tab = await activeTab();
  const elsewhere = tab?.url && tab.url.split("#")[0] !== current.url.split("#")[0];
  keptNote = elsewhere
    ? h(
        "section",
        { class: "kept" },
        h("p", {}, h("strong", {}, "Still showing the job you scanned"), ` on ${current.host}. It stays here until you close it.`),
        h("button", { class: "btn ghost small-btn", type: "button", onclick: () => ((keptNote = null), closeJob()) }, icon("scan", 16), "Scan this page instead"),
      )
    : null;
  if (openJob.view && openJob.captured) return results(openJob.captured, openJob.view);
  return jobCard();
}

/** Tab or page changes: keep the open job, otherwise read the new page. */
async function scan() {
  if (!token) return signedOut();
  await findForm();
  if (openJob) return showOpen();
  return scanFresh();
}

/**
 * An application form on this page gets its own Fill button at the top of the panel, on
 * whatever else the panel shows (founder round 46, D-217). Before, the button lived only on
 * the last apply step, which the panel left as soon as the application page opened.
 */
async function findForm() {
  formNote = null;
  const tab = await activeTab();
  if (!tab?.id || !/^https?:/.test(tab.url || "") || tab.url.startsWith(APP_URL) || !(await hasAllSites())) return;
  const frames = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, func: scanFormFields }).catch(() => []);
  if (!isApplicationForm(frames.flatMap((f) => f.result || []))) return;
  const note = h("p", { class: "small", role: "status", style: "margin-top:8px" });
  const say = (text, bad) => {
    note.textContent = text;
    note.className = `small ${bad ? "error" : "okc"}`;
  };
  const more = h("div", {});
  // The job this form is for gives the CV to attach and the context for written answers:
  // the job scanned in the panel, or one the person pastes (D-218).
  const btn = h("button", { class: "btn primary", type: "button", style: "margin-top:10px" }, icon("tick", 18), "Fill this form");
  const fill = async () => {
    more.replaceChildren();
    let c = openJob?.captured || null;
    if (!c && openJob) {
      say("Reading the job…");
      c = await ensureCaptured().catch(() => null);
      if (c) keepOpen();
    }
    if (!c) return askJob(more, say, btn);
    await busy(btn, () => fillFor(c, say, more));
  };
  btn.addEventListener("click", fill);
  formNote = h(
    "section",
    { class: "card" },
    h("p", { class: "eyebrow" }, "Application form on this page"),
    h("p", { class: "small", style: "margin-top:6px;color:var(--ink-2)" }, "We fill in your details, attach your CV for this job and draft the written answers. You check it and press Submit."),
    btn,
    note,
    more,
  );
}

/**
 * The Fill button shows it is working until filling ends (round 52). The panel stays on this
 * form while it fills: switching tabs doesn't re-render it, and the fill keeps going in the
 * form's own tab, so the person can look elsewhere and come back.
 */
async function busy(btn, run) {
  const label = [...btn.childNodes];
  btn.disabled = true;
  btn.setAttribute("aria-busy", "true");
  btn.replaceChildren(h("span", { class: "spin small-spin", "aria-hidden": "true" }), "Filling the form…");
  working = true;
  try {
    await run();
  } finally {
    working = false;
    btn.disabled = false;
    btn.removeAttribute("aria-busy");
    btn.replaceChildren(...label);
  }
}

/** Fills for a job, then offers what's missing: its CV, or recording that it was submitted. */
async function fillFor(c, say, more) {
  let res = await fillPage(c, say);
  if (!res) return;
  // Your details go in first; the CV for this job is written last, then attached (round 52).
  if (!res.cv && c.jobId) {
    say("Your details are in. Now writing your CV for this job, from experience you've confirmed. Usually 20 to 60 seconds. You can switch tabs: we keep filling this form.");
    try {
      const { cv } = await api("/api/ext/apply", { step: "cv", jobId: c.jobId });
      // The same step as Accept in the app: lines with words we couldn't trace stay in the person's own words.
      await api("/api/ext/apply", { step: "accept", jobId: c.jobId, cvId: cv.cvId });
      keepOpen({ apply: { cv, mode: "form", accepted: true } });
    } catch (e) {
      if (e.message !== "signin") say(`${e.message || "We couldn't write your CV."} Your details are filled. Attach a CV yourself, or try again.`, true);
      return;
    }
    res = (await fillPage(c, say, res.tabId, res.filled)) || res;
  }
  more.replaceChildren(
    c.jobId ? h("button", { class: "btn ghost", type: "button", style: "margin-top:10px", onclick: () => chrome.tabs.create({ url: `${APP_URL}/jobs/${c.jobId}/cv` }) }, icon("external", 16), "Read the CV we attached") : null,
    h("button", { class: "btn outline", type: "button", style: "margin-top:10px", onclick: () => submitted(c, say) }, icon("tick", 18), "I've submitted it"),
  );
}

/** No job in the panel: ask for the advert, pasted here or scanned on its own page. */
function askJob(more, say, btn) {
  const box = h("textarea", { class: "paste", rows: "5", placeholder: "Paste the job description here", "aria-label": "Job description" });
  const use = async () => {
    const text = box.value.trim();
    if (text.length < 200) return say("Paste the whole job description: the title, what you'd do and what they ask for.", true);
    const tab = await activeTab();
    current = { url: tab?.url || "", host: tab?.url ? new URL(tab.url).hostname.replace(/^www\./, "") : "", title: "", company: "", location: "", text, source: "selection", jobLike: true, images: [] };
    say("Reading the job…");
    try {
      const c = await ensureCaptured();
      more.replaceChildren();
      jobCard();
      await busy(btn, () => fillFor(c, say, more));
    } catch (e) {
      if (e.message !== "signin") say(e.message, true);
    }
  };
  more.replaceChildren(
    h("p", { class: "small", style: "margin-top:12px" }, h("strong", {}, "Which job is this form for?"), " We need the job advert to attach the right CV and write answers that fit it."),
    box,
    h("button", { class: "btn primary", type: "button", style: "margin-top:8px", onclick: use }, "Use this job"),
    h("p", { class: "small muted", style: "margin-top:10px" }, "Or open the job advert in this window, press Scan this page there, then come back to this form. We keep the job while you browse."),
    h("button", { class: "btn ghost", type: "button", style: "margin-top:4px", onclick: () => (more.replaceChildren(), fillPage({ jobId: null }, say)) }, "Fill my details only"),
  );
  say("");
}

/** Applied on the employer's form: kept with the job post and the CV, like a sent email. */
async function submitted(c, say) {
  try {
    await api("/api/ext/apply", { step: "sent", jobId: c.jobId });
    keepOpen({ apply: { ...(openJob?.apply || {}), sent: true } });
    say("Saved to your applications, with the job post and the exact CV you sent. We'll check in with you about it.");
  } catch (e) {
    if (e.message !== "signin") say(e.message, true);
  }
}

async function scanFresh() {
  if (!token) return signedOut();
  keptNote = null;
  // Permission first: until Chrome grants it, it hides the page's address from us, so any
  // check on the address would wrongly say "no job here" (founder, round 17).
  if (!(await hasAllSites())) return allowCard();
  const tab = await activeTab();
  if (!tab?.id) return emptyCard("Open a job advert", "Go to a job on LinkedIn, a company's careers page or any job site, and __APP_NAME__ reads it here.");
  if (tab.url && tab.url.startsWith(APP_URL)) return emptyCard("You're on __APP_NAME__", "Open a job advert on another site, and this panel reads it.");
  if (tab.url && !/^https?:/.test(tab.url)) return emptyCard("Open a job advert", "This is one of Chrome's own pages. Go to a job advert on any website, and __APP_NAME__ reads it here.");
  scanning();
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: detectJob });
    current = res?.result || null;
  } catch {
    current = null;
  }
  if (!current) return emptyCard("We can't read this page", "Some pages block extensions. Scan what's on your screen instead, or highlight the job's text and read again.", true);
  if (current.jobLike || current.source === "selection" || current.source === "structured" || current.source === "linkedin") return jobCard();
  return noJobCard();
}

/** Every state has a way forward: read again, and scan the screen when a page can be shown. */
function emptyCard(title, body, canScan = false) {
  show(
    h(
      "section",
      { class: "card hero" },
      h("div", { class: "art" }, icon("briefcase", 30)),
      h("h1", {}, title),
      h("p", {}, body),
      canScan ? h("button", { class: "btn primary", type: "button", onclick: scanScreen }, icon("scan", 20), "Scan the screen") : null,
      h("button", { class: `btn ${canScan ? "ghost" : "primary"}`, type: "button", onclick: scanFresh }, "Scan this page"),
    ),
  );
}

/** The app couldn't be reached: say so, name the address, and offer to try again. */
function offline(message) {
  show(
    h(
      "section",
      { class: "card hero" },
      h("div", { class: "art" }, icon("warn", 30)),
      h("h1", {}, "Can't reach __APP_NAME__"),
      h("p", {}, message || "Check your connection, then try again."),
      h("p", { class: "small" }, `The extension talks to ${new URL(APP_URL).host}.`),
      h("button", { class: "btn primary", type: "button", onclick: start }, "Try again"),
    ),
  );
}

const SOURCE_LABEL = { linkedin: "Read the job you opened on LinkedIn", structured: "Found the job details on this page", site: "Found the job description", page: "Found what looks like the job description", selection: "Using the text you highlighted", image: "Read from the image" };

function jobCard(note) {
  const c = captured.get(keyOf(current));
  const title = c?.title || current.title || "This job";
  const employer = c?.employer || current.company;
  const place = c?.location || current.location;
  show(
    h(
      "section",
      { class: "card job" },
      h("div", { class: "card-top" }, h("p", { class: "eyebrow" }, "Job you scanned"), h("button", { class: "close", type: "button", onclick: closeJob, "aria-label": "Close this job", title: "Close this job" }, icon("close", 16), "Close")),
      h("div", { class: "job-head" }, h("span", { class: "job-icon" }, icon("briefcase", 22)), h("div", {}, h("p", { class: "job-title" }, title), employer || place ? h("p", { class: "job-meta" }, [employer, place].filter(Boolean).join(" · ")) : null)),
      h("div", { class: "chips" }, h("span", { class: "chip good" }, icon("tick", 14), SOURCE_LABEL[current.source] || "Job found"), h("span", { class: "chip" }, current.host)),
      note ? h("p", { class: "small muted" }, note) : null,
    ),
    h(
      "section",
      { class: "actions" },
      h("button", { class: "btn primary", type: "button", onclick: checkReal }, icon("shield", 20), "Is this job real?"),
      h("div", { class: "row" }, h("button", { class: "btn outline", type: "button", onclick: tailor }, icon("magic", 18), "Tailor my CV"), h("button", { class: "btn outline", type: "button", onclick: save }, icon("bookmark", 18), "Save for later")),
    ),
    h(
      "p",
      { class: "foot" },
      "Not the right job? ",
      h("a", { class: "link", href: "#", onclick: (e) => (e.preventDefault(), scanArea()) }, "Select it on screen"),
      ", or highlight its text and ",
      h("a", { class: "link", href: "#", onclick: (e) => (e.preventDefault(), closeJob()) }, "scan again"),
      ".",
    ),
  );
  keepOpen();
}

function noJobCard() {
  const imgs = current.images || [];
  show(
    h(
      "section",
      { class: "card" },
      h("h2", {}, "No job advert found here"),
      h("p", { class: "muted small", style: "margin-top:4px" }, "Select the job on screen: drag over the advert and we read just that part. Or scan the whole screen, or highlight the job's text and scan this page again."),
      h(
        "div",
        { class: "actions", style: "margin-top:12px" },
        h("button", { class: "btn primary", type: "button", onclick: scanArea }, icon("scan", 20), "Select the job on screen"),
        h("button", { class: "btn outline", type: "button", onclick: scanScreen }, "Scan the whole screen"),
        h("button", { class: "btn ghost", type: "button", onclick: scanFresh }, "Scan this page again"),
      ),
    ),
    imgs.length
      ? h(
          "section",
          { class: "card" },
          h("p", { class: "eyebrow" }, "Is it one of these pictures?"),
          h(
            "div",
            { class: "thumbs", style: "margin-top:10px" },
            imgs.map((im) => h("button", { class: "thumb", type: "button", title: im.alt || "Read this image", onclick: () => readImage(im.src) }, h("img", { src: im.src, alt: im.alt || "Picture on this page" }), h("span", {}, "Read this one"))),
          ),
        )
      : null,
  );
}

// ---------------------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------------------
let working = false;
function busy(title, steps) {
  let i = 0;
  working = true;
  const bars = h("div", { class: "steps", "aria-hidden": "true" }, steps.map((_, n) => h("span", { class: n === 0 ? "on" : "" })));
  const line = h("p", { class: "small muted", style: "margin-top:2px" }, steps[0]);
  show(h("section", { class: "card" }, h("div", { class: "working" }, h("span", { class: "spin", "aria-hidden": "true" }), h("div", {}, h("p", {}, h("strong", {}, title)), line)), bars));
  const t = setInterval(() => {
    i = Math.min(i + 1, steps.length - 1);
    line.textContent = steps[i];
    bars.children[i]?.classList.add("on");
  }, 3500);
  return () => {
    clearInterval(t);
    working = false;
  };
}

function failed(message, retry) {
  show(h("section", { class: "card" }, h("div", { class: "banner bad" }, icon("warn", 20), h("span", {}, message)), h("div", { class: "actions", style: "margin-top:12px" }, retry ? h("button", { class: "btn primary", type: "button", onclick: retry }, "Try again") : null, h("button", { class: "btn ghost", type: "button", onclick: scan }, "Back"))));
}

/** Sends the job to Receipts once per page, then reuses it. */
async function ensureCaptured() {
  const k = keyOf(current);
  if (captured.has(k)) return captured.get(k);
  const body = current.image ? (current.image.startsWith("data:") ? { image: current.image, url: current.url } : { imageUrl: current.image, url: current.url }) : { text: current.text, url: current.url };
  const res = await api("/api/ext/capture", body);
  const c = { jobId: res.jobId, title: res.title, employer: res.employer, location: res.location };
  captured.set(k, c);
  return c;
}

async function checkReal() {
  const stop = busy("Checking this job", ["Reading the advert", "Looking up the company", "Checking its website and email", "Looking for warnings"]);
  try {
    const c = await ensureCaptured();
    const { view: v } = await api("/api/ext/check", { jobId: c.jobId });
    stop();
    results(c, v);
  } catch (e) {
    stop();
    if (e.message !== "signin") failed(e.message, checkReal);
  }
}

async function tailor() {
  const stop = busy("Sending the job to __APP_NAME__", ["Reading the advert", "Opening __APP_NAME__"]);
  try {
    const c = await ensureCaptured();
    stop();
    chrome.tabs.create({ url: `${APP_URL}/jobs/${c.jobId}` });
    jobCard("Opened in __APP_NAME__: check the details there, then tailor your CV.");
  } catch (e) {
    stop();
    if (e.message !== "signin") failed(e.message, tailor);
  }
}

async function save() {
  const stop = busy("Saving this job", ["Reading the advert", "Saving it to your account"]);
  try {
    const c = await ensureCaptured();
    await api("/api/ext/save", { jobId: c.jobId });
    stop();
    keepOpen({ saved: true });
    show(
      h(
        "section",
        { class: "card hero" },
        h("div", { class: "art", style: "color:var(--proof)" }, icon("bookmark", 30)),
        h("h1", {}, "Saved for later"),
        h("p", {}, `${c.title || "This job"}${c.employer ? ` at ${c.employer}` : ""} is in your Applications, under Saved for later.`),
        h("button", { class: "btn outline", type: "button", onclick: () => chrome.tabs.create({ url: `${APP_URL}/applications?status=saved` }) }, icon("external", 18), "See it in __APP_NAME__"),
        h("button", { class: "btn ghost", type: "button", onclick: () => (openJob?.view ? results(openJob.captured, openJob.view) : jobCard()) }, "Back to the job"),
      ),
    );
  } catch (e) {
    stop();
    if (e.message !== "signin") failed(e.message, save);
  }
}

async function scanScreen() {
  try {
    const tab = await activeTab();
    const shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 72 });
    current = { url: tab.url, host: new URL(tab.url).hostname.replace(/^www\./, ""), title: "", company: "", location: "", text: "", image: shot, source: "image", jobLike: true, images: [] };
    await readCaptured();
  } catch {
    failed("Chrome wouldn't let us take that screenshot. Try again on the job's tab.", scanScreen);
  }
}

/** Drag over the job on the page, then read just that part of the screen (D-219). */
async function scanArea() {
  const tab = await activeTab();
  if (!tab?.id || !/^https?:/.test(tab.url || "")) return failed("Open the job's page in this window, then try again.");
  const cancel = () => chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => document.getElementById("rcpt-pick")?.dispatchEvent(new Event("cancel")) }).catch(() => {});
  working = true;
  show(
    h(
      "section",
      { class: "card hero" },
      h("div", { class: "art" }, icon("scan", 30)),
      h("h1", {}, "Drag over the job"),
      h("p", {}, "On the page, drag a box around the job advert. We read only what's inside it. Scroll first if the advert is lower down."),
      h("button", { class: "btn ghost", type: "button", onclick: cancel }, "Cancel"),
    ),
  );
  try {
    const [{ result: area } = {}] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pickArea });
    working = false;
    if (!area) return scan();
    const shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
    current = { url: tab.url, host: new URL(tab.url).hostname.replace(/^www\./, ""), title: "", company: "", location: "", text: "", image: await crop(shot, area), source: "image", jobLike: true, images: [] };
    await readCaptured();
  } catch {
    working = false;
    failed("Chrome doesn't let us select on this page. Scan the whole screen instead.", scanScreen);
  }
}

/** The dragged area of a screenshot, as a JPEG data address. Screenshot pixels per CSS pixel come from the widths. */
async function crop(shot, a) {
  const img = await createImageBitmap(await (await fetch(shot)).blob());
  const k = img.width / a.vw;
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(a.w * k)), Math.max(1, Math.round(a.h * k)));
  canvas.getContext("2d").drawImage(img, a.x * k, a.y * k, a.w * k, a.h * k, 0, 0, canvas.width, canvas.height);
  return `data:image/jpeg;base64,${await blobToBase64(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 }))}`;
}

async function readImage(src, pageUrl) {
  const tab = await activeTab();
  const url = pageUrl || tab?.url || "";
  current = { url, host: url ? new URL(url).hostname.replace(/^www\./, "") : "", title: "", company: "", location: "", text: "", image: src, source: "image", jobLike: true, images: [] };
  await readCaptured();
}

async function readText(text, pageUrl) {
  current = { url: pageUrl, host: new URL(pageUrl).hostname.replace(/^www\./, ""), title: "", company: "", location: "", text, source: "selection", jobLike: true, images: [] };
  await readCaptured();
}

/** Images and highlights are read on our side first, so the card can show the real title. */
async function readCaptured() {
  keptNote = null;
  const stop = busy("Reading the job", ["Reading the words", "Finding the title and employer"]);
  try {
    await ensureCaptured();
    stop();
    jobCard();
  } catch (e) {
    stop();
    if (e.message !== "signin") failed(e.message);
  }
}

/** Share the verdict (D-147): a public link with the job and what was checked, never who checked it. */
// ---------------------------------------------------------------------------------------
// How well you match (D-164): the same fit check and percentage as the app
// ---------------------------------------------------------------------------------------
// The match as a bar with the number in front; low matches in amber or red (round 21).
function matchBar(pct) {
  const tone = pct >= 70 ? "good" : pct >= 45 ? "mid" : "low";
  return h("div", { class: `mbar ${tone}`, role: "img", "aria-label": `${pct}% match to this job` }, h("span", { class: "mbar-pct" }, `${pct}%`), h("span", { class: "mbar-track" }, h("span", { class: "mbar-fill", style: `width:${Math.max(3, pct)}%` })));
}

function fitBox(c) {
  const box = h("section", { class: "card" });
  // replaceChildren prints null as "null", so empty parts are dropped first.
  const showResult = (f) =>
    box.replaceChildren(
      ...[
        h("p", { class: "eyebrow" }, "Your match"),
        h("p", { class: "fit-label", style: "margin-top:6px" }, f.label),
        f.pct === null || f.pct === undefined ? null : matchBar(f.pct),
        h("p", { class: "small muted", style: "margin-top:4px" }, `${f.met} of ${f.total} requirements met`),
        f.line ? h("p", { class: "small", style: "margin-top:8px;color:var(--ink-2)" }, f.line) : null,
        f.gaps && f.gaps.length ? h("p", { class: "small muted", style: "margin-top:6px" }, `Missing: ${f.gaps.join("; ")}`) : null,
        h("button", { class: "btn ghost", type: "button", style: "margin-top:6px", onclick: () => chrome.tabs.create({ url: `${APP_URL}/jobs/${c.jobId}/check` }) }, icon("external", 16), "Open the full fit check"),
        applyChoice(c, f),
      ].filter(Boolean),
    );
  const run = async () => {
    box.replaceChildren(h("div", { class: "working" }, h("span", { class: "spin", "aria-hidden": "true" }), h("p", {}, "Comparing the job with your experience")));
    try {
      const f = await api("/api/ext/fit", { jobId: c.jobId });
      keepOpen({ fit: f });
      showResult(f);
    } catch (e) {
      box.replaceChildren(h("p", { class: "error" }, e.message || "We couldn't check your match."), h("button", { class: "btn outline", type: "button", style: "margin-top:8px", onclick: run }, "Try again"));
    }
  };
  if (openJob?.fit) showResult(openJob.fit);
  else
    box.replaceChildren(
      h("p", { class: "eyebrow" }, "Your match"),
      h("p", { class: "small muted", style: "margin-top:2px" }, "See what percentage of this job's requirements your experience meets."),
      h("button", { class: "btn primary", type: "button", style: "margin-top:10px", onclick: run }, icon("magic", 18), "See how well I match"),
    );
  return box;
}

// ---------------------------------------------------------------------------------------
// Apply from the panel (D-178): write the CV, accept it, prepare the email, send it from
// your own Gmail. Anyone who wants to review or change the wording continues in the app.
// ---------------------------------------------------------------------------------------
function applyChoice(c, f) {
  const a = openJob?.apply;
  const resume = a?.pack ? () => packScreen(c, a.pack) : a?.accepted ? () => formStep(c, a.cv) : a?.cv ? () => cvReady(c, a.cv, a.mode) : null;
  return h(
    "div",
    { class: "apply-box" },
    h("p", { class: "apply-title" }, f.verdict === "skip" ? "Still want to apply?" : "How will you apply?"),
    h(
      "p",
      { class: "small muted" },
      resume
        ? "You've started this application. Pick up where you left off."
        : "We write your CV for this job from your experience, then prepare your email or help you fill their online form. Want to review or change the wording first? Open it in the app.",
    ),
    resume
      ? h("button", { class: "btn primary", type: "button", style: "margin-top:10px", onclick: resume }, icon("send", 18), "Continue")
      : h(
          "div",
          { class: "row", style: "margin-top:10px" },
          h("button", { class: "btn primary", type: "button", onclick: () => applyNow(c, "email") }, icon("send", 18), "Send an email"),
          h("button", { class: "btn primary", type: "button", onclick: () => applyNow(c, "form") }, icon("tick", 18), "Fill their form"),
        ),
    h("button", { class: "btn ghost", type: "button", style: "margin-top:6px", onclick: () => chrome.tabs.create({ url: `${APP_URL}/jobs/${c.jobId}/${a?.cv ? "cv" : "check"}` }) }, icon("external", 16), "Edit in the app"),
  );
}

/** The job's header with Close, then the step's card. Back goes to the job's results. */
function applyShow(c, ...cards) {
  show(
    h(
      "section",
      { class: "card job" },
      h("div", { class: "card-top" }, h("p", { class: "eyebrow" }, "Applying for"), h("button", { class: "close", type: "button", onclick: closeJob, "aria-label": "Close this job", title: "Close this job" }, icon("close", 16), "Close")),
      h("div", { class: "job-head" }, h("span", { class: "job-icon" }, icon("briefcase", 22)), h("div", {}, h("p", { class: "job-title" }, c.title || current?.title || "This job"), c.employer ? h("p", { class: "job-meta" }, c.employer) : null)),
    ),
    ...cards,
    h("button", { class: "btn ghost", type: "button", onclick: () => (openJob?.view ? results(c, openJob.view) : jobCard()) }, "Back to the job"),
  );
}

function applyWorking(c, title, body) {
  applyShow(c, h("section", { class: "card" }, h("div", { class: "working" }, h("span", { class: "spin", "aria-hidden": "true" }), h("div", {}, h("p", {}, h("strong", {}, title)), h("p", { class: "small muted", style: "margin-top:2px" }, body)))));
}

function applyError(c, e, retry) {
  const pass = /trial|pass|CVs/i.test(e.message || "");
  applyShow(
    c,
    h(
      "section",
      { class: "card" },
      h("div", { class: "banner bad" }, icon("warn", 20), h("span", {}, e.message || "That didn't work. Try again.")),
      h(
        "div",
        { class: "actions", style: "margin-top:12px" },
        pass ? h("button", { class: "btn primary", type: "button", onclick: () => chrome.tabs.create({ url: `${APP_URL}/pass?from=tailor` }) }, "See the pass") : h("button", { class: "btn primary", type: "button", onclick: retry }, "Try again"),
        h("button", { class: "btn outline", type: "button", onclick: () => chrome.tabs.create({ url: `${APP_URL}/jobs/${c.jobId}/check` }) }, "Finish in the app"),
      ),
    ),
  );
}

/** mode "email" prepares the email after the CV; "form" doesn't write one (D-218). */
async function applyNow(c, mode = "email") {
  applyWorking(c, "Writing your CV for this job", "Only from experience you've confirmed. Usually 20 to 60 seconds.");
  try {
    const { cv } = await api("/api/ext/apply", { step: "cv", jobId: c.jobId });
    keepOpen({ apply: { cv, mode } });
    cvReady(c, cv, mode);
  } catch (e) {
    if (e.message !== "signin") applyError(c, e, () => applyNow(c, mode));
  }
}

function cvReady(c, cv, mode = "email") {
  const accept = async () => {
    applyWorking(c, mode === "form" ? "Saving your CV" : "Preparing your email", "Using the CV you just accepted.");
    try {
      await api("/api/ext/apply", { step: "accept", jobId: c.jobId, cvId: cv.cvId });
      if (mode === "form") {
        keepOpen({ apply: { cv, mode, accepted: true } });
        return formStep(c, cv);
      }
      const { pack } = await api("/api/ext/apply", { step: "pack", jobId: c.jobId });
      keepOpen({ apply: { cv, pack } });
      packScreen(c, pack);
    } catch (e) {
      if (e.message !== "signin") applyError(c, e, accept);
    }
  };
  applyShow(
    c,
    h(
      "section",
      { class: "card" },
      h("div", { class: "banner good" }, icon("tick", 20), h("span", {}, "Your CV for this job is ready")),
      h("p", { class: "small", style: "margin-top:10px;color:var(--ink-2)" }, `${cv.tailored} of ${cv.lines} lines rewritten for this job, from your own experience.`),
      cv.summary ? h("div", { class: "quote" }, h("p", { class: "eyebrow" }, "Profile summary"), h("p", { class: "small" }, cv.summary)) : null,
      h(
        "p",
        { class: "small muted", style: "margin-top:10px" },
        cv.toCheck
          ? `Accepting uses the new wording. ${cv.toCheck} ${cv.toCheck === 1 ? "line has" : "lines have"} words we couldn't trace to your experience, so ${cv.toCheck === 1 ? "it stays" : "they stay"} in your own words.`
          : "Accepting uses the new wording. Every line comes from your experience.",
      ),
      h(
        "div",
        { class: "actions", style: "margin-top:12px" },
        h("button", { class: "btn primary", type: "button", onclick: accept }, icon("tick", 18), mode === "form" ? "Accept and fill their form" : "Accept and prepare my email"),
        h("button", { class: "btn outline", type: "button", onclick: () => chrome.tabs.create({ url: `${APP_URL}/jobs/${c.jobId}/cv` }) }, icon("external", 16), "Review and edit in the app"),
      ),
    ),
  );
}

/** Applying on the employer's form: the CV is ready, no email is written (D-218). */
function formStep(c, cv) {
  const note = h("p", { class: "small", role: "status", style: "margin-top:8px" });
  const say = (text, bad) => {
    note.textContent = text;
    note.className = `small ${bad ? "error" : "okc"}`;
  };
  const link = cv.applyUrl && /^https?:\/\//.test(cv.applyUrl) ? cv.applyUrl : null;
  applyShow(
    c,
    h(
      "section",
      { class: "card" },
      h("div", { class: "banner good" }, icon("tick", 20), h("span", {}, "Your CV for this job is ready")),
      h(
        "p",
        { class: "small", style: "margin-top:10px;color:var(--ink-2)" },
        formNote
          ? "Press Fill this form at the top: we fill in your details, attach this CV and draft the written answers. You check it and press Submit."
          : "Open their application form, then press Fill this form at the top of this panel: we fill in your details, attach this CV and draft the written answers. You check it and press Submit.",
      ),
      h(
        "div",
        { class: "actions", style: "margin-top:12px" },
        !formNote && link ? h("button", { class: "btn primary", type: "button", onclick: () => chrome.tabs.create({ url: link }) }, icon("external", 16), "Open their application form") : null,
        h("button", { class: "btn outline", type: "button", onclick: () => downloadCv(cv.cvId, cv.file, "classic").then(() => say("Your CV is in Downloads.")).catch((e) => say(e.message, true)) }, "Download my CV"),
        h("button", { class: "btn outline", type: "button", onclick: () => submitted(c, say) }, icon("tick", 18), "I've submitted it"),
      ),
      note,
    ),
  );
}

/** Downloads the CV file through the extension's key; resolves when the file is saved. */
async function downloadCv(cvId, file, style) {
  const res = await fetch(`${APP_URL}/api/ext/cv?cvId=${encodeURIComponent(cvId)}&style=${encodeURIComponent(style)}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("We couldn't get your CV file. Try again.");
  const blob = await res.blob();
  const a = h("a", { href: URL.createObjectURL(blob), download: file || "CV.pdf" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function copyButton(text, label) {
  const b = h("button", { class: "copy", type: "button", "aria-label": `Copy ${label}` }, "Copy");
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      b.textContent = "Copied";
      setTimeout(() => (b.textContent = "Copy"), 1500);
    } catch {
      b.textContent = "Select and copy";
    }
  });
  return b;
}

/**
 * Fills the employer's application form in the open tab (founder round 35, D-206): their
 * details, the CV file and the cover note, plus first drafts of written questions marked
 * for them to read. We never press Submit. Personal details stay for them to fill.
 */
async function fillPage(c, say, tabId = null, prior = 0) {
  try {
    if (!(await hasAllSites()) && !(await chrome.permissions.request({ origins: ["<all_urls>"] }))) return say("Allow __APP_NAME__ on this site so it can fill the form.", true);
    const tab = tabId ? await chrome.tabs.get(tabId) : await activeTab();
    if (!tab?.id || !/^https?:/.test(tab.url || "")) return say("Open the employer's application form in this window, then try again.", true);
    say("Reading the form…");
    const frames = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, func: scanFormFields });
    const fields = frames.flatMap((f) => (f.result || []).map((x) => ({ ...x, frameId: f.frameId })));
    if (!fields.length) return say("We couldn't find a form on this page. Open the employer's application form, then try again.", true);
    say(`Filling the form. Written answers take a few seconds…`);
    const res = await api("/api/ext/autofill", { jobId: c.jobId, pageUrl: tab.url, fields: fields.map(({ key, label, type, autocomplete, name, placeholder }) => ({ key, label, type, autocomplete, name, placeholder })) });
    let file = null;
    if (res.cv && res.values.some((v) => v.kind === "cv_file")) {
      const blob = await fetch(`${APP_URL}/api/ext/cv?cvId=${encodeURIComponent(res.cv.cvId)}&style=classic`, { headers: { authorization: `Bearer ${token}` } }).then((r) => (r.ok ? r.blob() : null));
      if (blob) file = { name: res.cv.file, mime: "application/pdf", base64: await blobToBase64(blob) };
    }
    let filled = prior; // a second pass, after the CV is written, adds to the first
    let review = 0;
    for (const frameId of [...new Set(fields.map((f) => f.frameId))]) {
      const keys = new Set(fields.filter((f) => f.frameId === frameId).map((f) => f.key));
      const values = res.values.filter((v) => keys.has(v.key));
      if (!values.length) continue;
      const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [frameId] }, func: fillFormFields, args: [values, file] });
      filled += r?.result?.filled || 0;
      review += r?.result?.review || 0;
    }
    if (!filled) return say("We couldn't match this form's fields to your details. Fill it in yourself, using the CV you downloaded.", true);
    const parts = [`Filled ${filled} ${filled === 1 ? "field" : "fields"}, outlined in green.`];
    if (review) parts.push(`${review} written ${review === 1 ? "answer is" : "answers are"} outlined in orange: drafted from your CV, so read and make ${review === 1 ? "it" : "them"} yours.`);
    // With a job but no CV yet, the form card offers to write it (D-218).
    if (!file && !c.jobId && fields.some((f) => f.type === "file")) parts.push("Attach your CV yourself.");
    if (res.skipped) parts.push(`${res.skipped} personal ${res.skipped === 1 ? "question is" : "questions are"} left for you.`);
    if (res.needsCv && !c.jobId) parts.push("Written questions are left for you.");
    parts.push("We never press Submit: check every field, then submit it yourself.");
    say(parts.join(" "));
    return { ...res, tabId: tab.id, filled };
  } catch (e) {
    if (e.message !== "signin") say(e.message || "We couldn't fill this form. Try again.", true);
  }
}

function packScreen(c, pack) {
  const file = pack.attachments?.[0] || "CV.pdf";
  const style = h(
    "select",
    { class: "select", "aria-label": "CV design" },
    ["classic", "modern", "executive", "signature"].map((x) => h("option", { value: x }, x.charAt(0).toUpperCase() + x.slice(1))),
  );
  const note = h("p", { class: "small", role: "status", style: "margin-top:8px" });
  const say = (text, bad) => {
    note.textContent = text;
    note.className = `small ${bad ? "error" : "okc"}`;
  };
  // Gmail opens with everything filled in and the CV attached (D-181).
  const gmail = async () => {
    say("Opening Gmail and attaching your CV…");
    try {
      const res = await fetch(`${APP_URL}/api/ext/cv?cvId=${encodeURIComponent(pack.cvId)}&style=${encodeURIComponent(style.value)}`, { headers: { authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error("We couldn't get your CV file. Try again.");
      const base64 = await blobToBase64(await res.blob());
      const result = await composeWithCv({ to: pack.toEmail || "", subject: pack.subject, body: pack.body }, { name: file, base64, mime: "application/pdf" });
      if (result.ok) return say("Gmail is open with your CV attached and everything filled in. Check it, then press Send.");
      if (result.reason === "signed_out") return say("Sign in to Gmail in the tab we opened, then press Send via Gmail again.", true);
      await downloadCv(pack.cvId, file, style.value).catch(() => {});
      say("Gmail has changed its page, so we couldn't attach your CV this time. Our team has been told and is fixing it. We saved your CV to Downloads: attach it in Gmail with the paperclip.", true);
      api("/api/ext/report", { reason: result.reason || "unknown", method: result.method || null }).catch(() => {});
    } catch (e) {
      say(e.message, true);
    }
  };
  const sent = async () => {
    try {
      await api("/api/ext/apply", { step: "sent", jobId: c.jobId, applicationId: pack.applicationId });
      keepOpen({ apply: { ...(openJob?.apply || {}), sent: true } });
      applyShow(
        c,
        h(
          "section",
          { class: "card" },
          h("div", { class: "banner good" }, icon("tick", 20), h("span", {}, "Application saved")),
          h("p", { class: "small", style: "margin-top:10px;color:var(--ink-2)" }, "We kept the job post and the exact CV you sent. We'll check in with you about it."),
          h("button", { class: "btn outline", type: "button", style: "margin-top:12px", onclick: () => chrome.tabs.create({ url: `${APP_URL}/applications/${pack.applicationId}` }) }, icon("external", 16), "See it in __APP_NAME__"),
        ),
      );
    } catch (e) {
      if (e.message !== "signin") say(e.message, true);
    }
  };
  const email = pack.channel === "email";
  applyShow(
    c,
    h(
      "section",
      { class: "card" },
      h("p", { class: "eyebrow" }, email ? "Your application email" : "How to apply"),
      email
        ? h(
            "div",
            { class: "fields" },
            pack.toEmail ? h("div", { class: "field" }, h("p", { class: "label" }, "To"), h("div", { class: "value" }, h("span", {}, pack.toEmail), copyButton(pack.toEmail, "address"))) : null,
            h("div", { class: "field" }, h("p", { class: "label" }, "Subject"), h("div", { class: "value" }, h("span", {}, pack.subject), copyButton(pack.subject, "subject"))),
            h("div", { class: "field" }, h("p", { class: "label" }, "Message"), h("pre", { class: "message" }, pack.body), copyButton(pack.body, "message")),
          )
        : h("p", { class: "small", style: "margin-top:6px;color:var(--ink-2)" }, "This employer takes applications on their own page. Open it, then press Fill this form at the top of this panel: we fill in your details and attach your CV, and you check it and press Submit."),
      h("div", { class: "field", style: "margin-top:10px" }, h("p", { class: "label" }, "CV design"), style),
      h(
        "div",
        { class: "actions", style: "margin-top:12px" },
        email
          ? h("button", { class: "btn primary", type: "button", onclick: gmail }, icon("send", 18), "Send via Gmail")
          : pack.applyUrl
            ? h("button", { class: "btn primary", type: "button", onclick: () => chrome.tabs.create({ url: pack.applyUrl }) }, icon("external", 16), "Open their application page")
            : null,
        h("button", { class: "btn outline", type: "button", onclick: () => downloadCv(pack.cvId, file, style.value).then(() => say("Your CV is in Downloads.")).catch((e) => say(e.message, true)) }, "Download my CV"),
      ),
      note,
      h("p", { class: "small muted", style: "margin-top:10px" }, "We never send anything for you. Press Send in your own email, then tell us here."),
      h("button", { class: "btn outline", type: "button", style: "margin-top:8px", onclick: sent }, icon("tick", 18), "I've sent it"),
    ),
  );
}

function shareBox(c, v) {
  const box = h("section", { class: "card" });
  const make = async () => {
    box.replaceChildren(h("div", { class: "working" }, h("span", { class: "spin", "aria-hidden": "true" }), h("p", {}, "Making the link")));
    try {
      const res = await api("/api/ext/share", { jobId: c.jobId, title: c.title || current.title || undefined, employer: c.employer || current.company || undefined, state: v.state, calm: Boolean(v.calm), mostly: Boolean(v.mostly) });
      const wa = `https://wa.me/?text=${encodeURIComponent(`${res.text} ${res.url}`)}`;
      const x = `https://x.com/intent/post?text=${encodeURIComponent(res.text)}&url=${encodeURIComponent(res.url)}`;
      const copied = h("span", {}, "Copy link");
      box.replaceChildren(
        h("p", { class: "eyebrow" }, "Share the check"),
        h("p", { class: "small muted", style: "margin-top:2px" }, "Shows the job and what we found. Never your name or details."),
        h(
          "div",
          { class: "row", style: "margin-top:10px" },
          h("button", { class: "btn wa", type: "button", "aria-label": "Share on WhatsApp", title: "Share on WhatsApp", onclick: () => chrome.tabs.create({ url: wa }) }, icon("whatsapp", 24)),
          h("button", { class: "btn xbtn", type: "button", "aria-label": "Post on X", title: "Post on X", onclick: () => chrome.tabs.create({ url: x }) }, icon("xlogo", 19)),
        ),
        h(
          "button",
          {
            class: "btn ghost",
            type: "button",
            onclick: async () => {
              await navigator.clipboard.writeText(res.url).catch(() => {});
              copied.textContent = "Copied";
            },
          },
          copied,
        ),
      );
    } catch (e) {
      if (e.message !== "signin") box.replaceChildren(h("p", { class: "error" }, e.message), h("button", { class: "btn ghost", type: "button", onclick: make }, "Try again"));
    }
  };
  box.append(h("button", { class: "btn outline", type: "button", onclick: make }, icon("share", 18), "Share this check"));
  return box;
}

const STATE = {
  verified: { cls: "good", icon: "tick", title: "Looks genuine on the checks we could run" },
  unverified: { cls: "warn", icon: "warn", title: "We couldn't confirm it. Be careful." },
  red_flags: { cls: "bad", icon: "cross", title: "Red flags found" },
};
// Couldn't fully confirm, but the company is real and nothing looks wrong (D-156).
const CALM = { cls: "info", icon: "shield", title: "No warning signs found" };
const CHECK = { pass: { icon: "tick", cls: "pass", word: "Yes" }, warn: { icon: "warn", cls: "warnc", word: "Check this" }, fail: { icon: "cross", cls: "fail", word: "No" }, unknown: { icon: "minus", cls: "unknown", word: "Couldn't check" } };

function results(c, v) {
  const s = v.calm && v.state === "unverified" ? CALM : v.mostly && v.state === "unverified" ? { cls: "warn", icon: "shield", title: `Mostly checks out: ${v.mostly.toLook} ${v.mostly.toLook === 1 ? "thing" : "things"} to look at` } : STATE[v.state] || STATE.unverified;
  const flags = (v.signals || []).filter((x) => String(x.id).startsWith("L1") && x.severity !== "info");
  keepOpen({ view: v });
  show(
    h(
      "section",
      { class: "card job" },
      h("div", { class: "card-top" }, h("p", { class: "eyebrow" }, `Job you scanned · ${current.host}`), h("button", { class: "close", type: "button", onclick: closeJob, "aria-label": "Close this job", title: "Close this job" }, icon("close", 16), "Close")),
      h("div", { class: "job-head" }, h("span", { class: "job-icon" }, icon("briefcase", 22)), h("div", {}, h("p", { class: "job-title" }, c.title || current.title || "This job"), c.employer ? h("p", { class: "job-meta" }, c.employer) : null)),
    ),
    h(
      "section",
      { class: "card" },
      h("h2", { style: "display:flex;align-items:center;gap:8px" }, icon("shield", 22, "brand-ic"), "Is this job real?"),
      h("div", { class: `banner ${s.cls}`, style: "margin-top:12px" }, icon(s.icon, 20), h("span", {}, s.title)),
      h("p", { class: "small", style: "margin-top:10px;color:var(--ink-2)" }, v.headline || ""),
      // "6 of 8 checks passed", one coloured segment per check (founder round 21).
      (v.checks || []).length
        ? h(
            "div",
            { class: "score" },
            h("p", {}, h("strong", {}, `${v.checks.filter((k) => k.status === "pass").length} of ${v.checks.length}`), " checks passed"),
            h("div", { class: "score-bar", "aria-hidden": "true" }, v.checks.map((k) => h("span", { class: `seg ${k.status}` }))),
          )
        : null,
      flags.length ? h("ul", { class: "checks", style: "margin-top:8px" }, flags.map((f) => h("li", {}, icon(f.severity === "red" ? "cross" : "warn", 18, `ic ${f.severity === "red" ? "fail" : ""}`), h("div", {}, h("p", { class: "detail", style: "margin:0;color:var(--ink)" }, f.text))))) : null,
      h("p", { class: "eyebrow", style: "margin-top:14px" }, "What we checked"),
      h(
        "ul",
        { class: "checks" },
        (v.checks || []).map((k) => {
          const m = CHECK[k.status] || CHECK.unknown;
          return h("li", {}, icon(m.icon, 18, `ic ${m.cls}`), h("div", { style: "flex:1;min-width:0" }, h("div", { style: "display:flex" }, h("span", { class: "label" }, k.label), h("span", { class: `word ${m.cls}` }, k.word || m.word)), h("p", { class: "detail" }, k.detail)));
        }),
      ),
      h("p", { class: "small muted", style: "margin-top:10px" }, "We describe what we found online. We can't prove a job is real, so never pay to apply and never share your bank PIN or ID numbers before an offer."),
    ),
    c.jobId ? fitBox(c) : null,
    shareBox(c, v),
    h("section", { class: "row" }, h("button", { class: "btn outline", type: "button", onclick: save }, icon("bookmark", 18), "Save"), h("button", { class: "btn primary", type: "button", onclick: tailor }, icon("magic", 18), "Tailor my CV")),
    h("button", { class: "btn ghost", type: "button", onclick: () => chrome.tabs.create({ url: `${APP_URL}/jobs/${c.jobId}/real` }) }, icon("external", 16), "Open the full check in __APP_NAME__"),
  );
}

// ---------------------------------------------------------------------------------------
// Start, and keep up with tab changes, sign in and right-click requests
// ---------------------------------------------------------------------------------------
async function takePending() {
  const { pending } = await chrome.storage.session.get("pending");
  if (!pending || Date.now() - pending.at > 60_000) return false;
  await chrome.storage.session.remove("pending");
  if (pending.kind === "image") await readImage(pending.imageUrl, pending.pageUrl);
  else if (pending.kind === "text") await readText(pending.text, pending.pageUrl);
  return true;
}

async function start() {
  ({ token } = await chrome.storage.local.get("token"));
  if (!token) return signedOut();
  try {
    me = await api("/api/ext/me");
    setProfile();
  } catch (e) {
    if (e.message !== "signin") offline(e.message === "Failed to fetch" ? null : e.message);
    return;
  }
  if (await takePending()) return;
  // Versions before round 20 kept the open job for the browser session; clear what they left.
  await chrome.storage.session.remove("openJob");
  await scan();
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.token) start();
  if (area === "session" && changes.pending?.newValue && token) takePending();
});
// A new tab, a new page, or a job board that changes the job without reloading (LinkedIn).
let again = null;
const rescan = (delay = 0) => {
  if (!token || working) return;
  clearTimeout(again);
  again = setTimeout(scan, delay);
};
chrome.tabs.onActivated.addListener(() => rescan());
chrome.tabs.onUpdated.addListener((_id, info, tab) => {
  if (!tab.active) return;
  if (info.status === "complete") rescan();
  else if (info.url) rescan(900);
});
start();
