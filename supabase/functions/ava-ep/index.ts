// AVA on the Event Pal page (rohanbullock.com/ep). A visitor speaks or types; this decides which of AVA's
// recorded lines to say and what to do with the videos. She can only say lines from talk/lines.json, so
// nothing unapproved is ever spoken. Questions about features are answered by jumping to the step of the
// video that covers it: the step's own narration does the explaining.
//
//   POST { said, history: [{who:"visitor"|"ava", text}], video, step, playing }
//     -> { lines: ["jump"], do: [{ act: "play", video: "fete", step: 12 }] }
//   POST { enquiry: { kind: "info"|"consult", name, phone, event, when } }   -> passed to Rohan through AVA's admin channel
//
// Public (the page can't keep a secret), so: only from the Event Pal page's addresses, small inputs,
// a per-visitor rate limit, and a short answer budget.
// Secrets: ANTHROPIC_API_KEY (needed for understanding), MONITOR_KEY (Telegram alerts via AVA). Enquiries are always
// saved first to the private table ep_enquiries, so none are lost if Telegram isn't working.
const PAGES = "https://execproducervc3-ops.github.io/ndp-rally/eventpal/talk/";
const ALLOWED = [/^https:\/\/([a-z0-9-]+\.)*rohanbullock\.com$/, /^https:\/\/execproducervc3-ops\.github\.io$/, /^https:\/\/([a-z0-9-]+\.)*filesusr\.com$/, /^https:\/\/([a-z0-9-]+\.)*wixsite\.com$/, /^https:\/\/askvincy\.com$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const cors = (origin: string) => ({ "Access-Control-Allow-Origin": origin || "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" });

type Cat = Record<string, { title: string; chapters: string[]; intro: string; steps: { n: number; title: string; chapter: string; says: string }[] }>;
let CAT: Cat | null = null, LINES: Record<string, { text: string }> | null = null, loaded = 0;
async function load() {
  if (CAT && LINES && Date.now() - loaded < 10 * 60e3) return;
  const [c, l] = await Promise.all([fetch(PAGES + "catalog.json").then((r) => r.json()), fetch(PAGES + "lines.json").then((r) => r.json())]);
  CAT = c; LINES = Object.fromEntries(Object.entries(l).filter(([k]) => !k.startsWith("_"))) as Record<string, { text: string }>; loaded = Date.now();
}

const hits = new Map<string, { n: number; t: number }>();
function limited(ip: string) {
  const h = hits.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - h.t > 10 * 60e3) { h.n = 0; h.t = Date.now(); }
  h.n++; hits.set(ip, h);
  return h.n > 40;                                   // 40 turns per visitor per 10 minutes
}

function rules() {
  const vids = Object.entries(CAT!).map(([v, d]) => `VIDEO "${v}" (${d.title}). Chapters: ${d.chapters.join(", ")}.\n` +
    d.steps.map((s) => `  step ${s.n} [${s.chapter}] ${s.title}: ${s.says}`).join("\n")).join("\n\n");
  const lines = Object.entries(LINES!).map(([k, v]) => `  ${k}: "${v.text}"`).join("\n");
  return `You are AVA, the assistant on the Event Pal web page. Visitors (mostly event promoters, bands, sports officials)
watch three short videos about Event Pal and can talk to you. You cannot speak freely: you choose from your RECORDED LINES,
and you control the video player. Answer feature questions by showing the step that covers it (its narration explains it).

RECORDED LINES (id: words):
${lines}

ACTIONS:
  {"act":"play","video":"fete|sports|mas","step":N}  play a video from step N (omit step to start from the beginning)
  {"act":"pause"}   {"act":"resume"}
  {"act":"offer"}    show two buttons: "More information" and "Schedule a consultation"
  {"act":"info"}     open the form to send them more information
  {"act":"consult"}  open the form to schedule a consultation
  {"act":"close"}    they're done talking

THE VIDEOS AND WHAT EACH STEP SAYS:
${vids}

HOW TO DECIDE:
- A question about a feature: pick the single best step (prefer the video they're watching, else the best fit),
  lines ["jump"], do [play that video and step].
- "Show me the sport/mas/fete one": lines ["here_sports"|"here_mas"|"here_fete"], do [play, no step].
- Which video or what's on offer, unclear which: ["which"].
- What is Event Pal / who is it for / who are you / how does it start / is it private / where is it from:
  ["what_is"] / ["who_for"] / ["about_ava"] / ["start"] / ["private"] / ["local"].
- Price, contracts, availability, dates, anything not covered by a step: ["price"] or ["ask_rohan"], do [{"act":"offer"}].
- They're interested or want to be contacted: ["offer"], do [offer]. They want more information: ["info"], do [info].
  They want a consultation, meeting or appointment: ["consult"], do [consult]. Never give out a phone number.
- Stop/pause/wait: ["pause"], do [pause]. Continue/go on/play: ["resume"], do [resume].
- Nothing understandable: ["again"]. Unrelated to Event Pal or events: ["only_ep"]. Goodbye/thanks/that's all: ["bye"], do [close].
- At most 2 lines, at most 2 actions. Never invent line ids, videos or steps.
Reply with JSON only: {"lines":[...],"do":[...]}`;
}

const json = (b: unknown, origin: string, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);

function check(out: { lines?: unknown; do?: unknown }) {
  const lines = (Array.isArray(out.lines) ? out.lines : []).filter((l) => typeof l === "string" && LINES![l]).slice(0, 2) as string[];
  const acts = (Array.isArray(out.do) ? out.do : []).filter((a: any) => a && ["play", "pause", "resume", "offer", "info", "consult", "close"].includes(a.act)).slice(0, 2)
    .map((a: any) => a.act !== "play" ? { act: a.act } : (CAT![a.video] ? { act: "play", video: a.video, ...(Number.isInteger(a.step) && a.step >= 0 && a.step < CAT![a.video].steps.length ? { step: a.step } : {}) } : null))
    .filter(Boolean);
  return { lines: lines.length ? lines : ["again"], do: acts };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const ok = ALLOWED.some((r) => r.test(origin));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(ok ? origin : "") });
  if (req.method !== "POST" || !ok) return json({ error: "not here" }, "", 403);
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
  if (limited(ip)) return json({ lines: ["offer"], do: [{ act: "offer" }], slow: true }, origin);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad json" }, origin, 400); }

  if (b.enquiry) {                                      // a promoter left their details for Rohan
    const e = b.enquiry, kind = e.kind === "consult" ? "Consultation request" : "Information request";
    const name = clean(e.name, 60), reach = clean(e.phone, 60), event = clean(e.event, 300), when = clean(e.when, 60);
    if (!name || !(reach.replace(/\D/g, "").length >= 7 || /^\S+@\S+\.\S+$/.test(reach))) return json({ error: "Please add your name and a phone number or email." }, origin, 400);
    // 1. keep it, whatever happens next (Supabase table ep_enquiries, private)
    const SB = Deno.env.get("SUPABASE_URL") || "", SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const db = (path: string, init: RequestInit) => fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { apikey: SR, Authorization: `Bearer ${SR}`, "content-type": "application/json", ...(init.headers || {}) } }).catch(() => null);
    const saved = SB && SR ? await db("ep_enquiries", { method: "POST", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ kind: e.kind === "consult" ? "consult" : "info", name, contact: reach, event: event || null, timing: when || null }) }) : null;
    const row = saved && saved.ok ? (await saved.json())[0] : null;
    // 2. tell Rohan on Telegram, through AVA's admin channel
    const key = Deno.env.get("MONITOR_KEY") || "";
    const r = key ? await fetch("https://askvincy.com/api/contact-admin", {
      method: "POST", headers: { "content-type": "application/json", "x-monitor-key": key },
      body: JSON.stringify({ app: "Event Pal website", from: { name, role: "Visitor", business: "rohanbullock.com/ep" },
        screen: "Website enquiry", text: `Event Pal: ${kind}\nName: ${name}\nContact: ${reach}\nEvent: ${event || "-"}\n${e.kind === "consult" ? "Best times" : "Event date"}: ${when || "-"}` }),
      signal: AbortSignal.timeout(20000),
    }).catch(() => null) : null;
    if (r && r.ok && row) await db(`ep_enquiries?id=eq.${row.id}`, { method: "PATCH", body: JSON.stringify({ sent_to_telegram: true }) });
    if (!(r && r.ok)) console.log("contact-admin answered", r ? r.status : "nothing", r ? (await r.text()).slice(0, 200) : "");
    if (row || (r && r.ok)) return json({ ok: true }, origin);
    return json({ ok: false, error: "That didn't go through. Please try again in a moment.", why: r ? r.status : 0 }, origin, 502);
  }

  const said = clean(b.said, 300);
  if (!said) return json({ lines: ["again"], do: [] }, origin);
  try { await load(); } catch { return json({ error: "catalog" }, origin, 503); }
  const history = (Array.isArray(b.history) ? b.history : []).slice(-6).map((h: any) => ({ role: h.who === "ava" ? "assistant" : "user", content: clean(h.text, 300) || "…" }));
  const where = b.video && CAT![b.video] ? `The visitor is on the "${b.video}" video, step ${Number(b.step) || 0}, ${b.playing ? "playing" : "paused"}.` : "The visitor hasn't started a video yet.";
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: "no brain" }, origin, 503);       // the page falls back to its own simple matching
  const msgs = [...history, { role: "user", content: `${where}\nVisitor said: "${said}"` }];
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 150, system: rules(), messages: msgs }),
    signal: AbortSignal.timeout(9000),
  }).catch(() => null);
  if (!r || !r.ok) return json({ error: "brain" }, origin, 502);
  const j = await r.json();
  const text: string = (j.content || []).map((c: { text?: string }) => c.text || "").join("");
  let out = {};
  try { out = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); } catch { /* falls to "again" */ }
  return json(check(out), origin);
});
