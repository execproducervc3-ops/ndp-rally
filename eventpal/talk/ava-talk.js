// Talk to AVA on the Event Pal page.
// Tap her disc (on the intro screen, or the small one that stays in the corner afterwards) and speak, or type.
// She answers with her own recorded lines and drives the player: "show me the sport one", "how do outlets work?"
// (she jumps to that step and its narration explains it), "pause", "carry on", "can someone call me?".
// When someone's interested she asks: more information, or schedule a consultation? and takes their details.
// What she says comes only from talk/lines.json. Understanding comes from the ava-ep cloud function; if that
// can't be reached she still follows simple requests (video and step names, pause, play) on her own.
(() => {
  const BRAIN = "https://qpctzuwveswsstzhjrfn.supabase.co/functions/v1/ava-ep";
  const BASE = new URL("talk/", document.currentScript ? document.currentScript.src.replace(/talk\/ava-talk\.js.*$/, "") : location.href).href;
  let LINES = {}, CAT = {}, ENV = {};
  Promise.all([fetch(BASE + "lines.json?v=1").then((r) => r.json()), fetch(BASE + "catalog.json?v=2").then((r) => r.json()), fetch(BASE + "audio/env.json?v=1").then((r) => r.json())])
    .then(([l, c, e]) => { LINES = l; CAT = c; ENV = e; }).catch(() => {});

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) => String(t).replace(/[<>&"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const inFrame = (() => { try { return window.top !== window; } catch (_) { return true; } })();
  const history = [];

  // ---------------------------------------------------------------- look
  const css = document.createElement("style");
  css.textContent = `
  #aiOrb{cursor:pointer;-webkit-tap-highlight-color:transparent}
  .orbw.listen i{border-color:#1FB46A;animation:aiRing 1.2s ease-out infinite}.orbw.listen i:nth-child(2){animation-delay:.4s}.orbw.listen i:nth-child(3){animation-delay:.8s}
  .orbw.listen #aiOrb,.avaDock.listen .dk{border-color:#1FB46A;box-shadow:0 0 30px 6px rgba(31,180,106,.45)}
  .orbw.think #aiOrb,.avaDock.think .dk{animation:avThink 1s ease-in-out infinite}@keyframes avThink{50%{box-shadow:0 0 34px 8px rgba(245,184,46,.5)}}
  .aiTalkHint{margin:-12px 0 0;color:#A3A7AE;font:600 14px Inter,sans-serif;text-align:center}.aiTalkHint b{color:#F5B82E}
  .avTyped{display:flex;gap:8px;width:min(520px,92vw)}
  .avTyped input{flex:1;min-width:0;height:48px;border-radius:12px;border:1px solid #3A3D44;background:#111214;color:#F4F7FA;padding:0 14px;font:500 16px Inter,sans-serif}
  .avTyped button{height:48px;padding:0 18px;border-radius:12px;border:0;background:#F5B82E;color:#1A1B1F;font:800 15px Inter,sans-serif;cursor:pointer;box-shadow:0 3px 0 #8F6510}
  .avaDock .avTyped{width:100%}
  .avYou{color:#A3A7AE;font:italic 500 15px Inter,sans-serif}
  .avaDock{position:fixed;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));z-index:40;display:flex;flex-direction:column;align-items:flex-end;gap:10px;font-family:Inter,system-ui,sans-serif}
  .vids .avaDock{position:absolute;right:10px;bottom:10px}
  .avaDock[hidden]{display:none}
  .avaDock .dk{width:68px;height:68px;border-radius:50%;border:3px solid #F5B82E;background:radial-gradient(circle at 40% 35%,#3A3D44,#1C1D21 70%);color:#fff;font:400 20px/1 Anton,Impact,sans-serif;letter-spacing:2px;cursor:pointer;
    box-shadow:0 0 calc(6px + var(--lv,0)*40px) calc(var(--lv,0)*8px) rgba(245,184,46,calc(.25 + var(--lv,0)*.6)),0 6px 18px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center}
  .avaDock .card{width:min(340px,calc(100vw - 28px));background:#1C1D21;border:1px solid #3A3D44;border-radius:16px;padding:14px;color:#F4F7FA;box-shadow:0 10px 30px rgba(0,0,0,.55);display:flex;flex-direction:column;gap:10px}
  .avaDock .card[hidden]{display:none}
  .avaDock .card p{margin:0;font-size:15px;line-height:1.45}.avaDock .card .avYou{font-size:14px}
  .avaDock .row{display:flex;gap:8px;flex-wrap:wrap}
  .avaDock .row a,.avaDock .row button{height:42px;padding:0 14px;border-radius:11px;font:800 14px Inter,sans-serif;cursor:pointer;display:inline-flex;align-items:center;text-decoration:none;border:1px solid #3A3D44;background:#111214;color:#F4F7FA}
  .avaDock .row .go{border:0;background:#F5B82E;color:#1A1B1F;box-shadow:0 2px 0 #8F6510}
  .avaDock .x{align-self:flex-end;background:none;border:0;color:#A3A7AE;font:700 13px Inter,sans-serif;cursor:pointer;padding:0}
  .avForm{display:grid;gap:8px}.avForm input,.avForm textarea{width:100%;border-radius:10px;border:1px solid #3A3D44;background:#111214;color:#F4F7FA;padding:10px 12px;font:500 15px Inter,sans-serif}
  .avForm textarea{min-height:64px;resize:vertical}.avErr{color:#F28C28;font-size:13px}
  .avaDock .bub{background:#1C1D21;border:1px solid #F5B82E;color:#F4F7FA;border-radius:14px 14px 4px 14px;padding:8px 12px;font:600 13px Inter,sans-serif;animation:aiIn .4s both}
  .avaDock .bub[hidden]{display:none}
  `;
  document.head.appendChild(css);

  // the docked disc + card, shown once the intro is over
  const dock = document.createElement("div");
  dock.className = "avaDock"; dock.hidden = true;
  dock.innerHTML = `<div class="card" hidden aria-live="polite"></div><div class="bub" hidden>Tap me to ask a question</div><button class="dk" type="button" aria-label="Talk to AVA">AVA</button>`;
  (document.querySelector(".vids") || document.body).appendChild(dock);
  const card = $(".card", dock), dk = $(".dk", dock), bub = $(".bub", dock);

  // ---------------------------------------------------------------- her voice
  const V = new Audio(); V.preload = "auto";
  const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
  let unlocked = false;
  function unlock() {                     // inside a tap: lets her voice and the videos' voice play later without another tap
    if (unlocked) return; unlocked = true;
    for (const a of [V, window.EP_AUDIO].filter(Boolean)) { try { a.src = SILENT; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
  }
  let glowRaf = 0, curLine = "";
  function glow(on) {
    cancelAnimationFrame(glowRaf);
    const orb = $("#aiOrb"), orbw = $("#aiOrbW");
    const f = () => {
      const e = ENV[curLine]; let lv = 0;
      if (!V.paused && e) lv = e[Math.min(e.length - 1, Math.floor(V.currentTime * 30))] || 0;
      for (const el of [orb, dk].filter(Boolean)) el.style.setProperty("--lv", lv.toFixed(3));
      if (orbw) orbw.classList.toggle("talk", !V.paused);
      if (!V.paused) glowRaf = requestAnimationFrame(f);
      else { for (const el of [orb, dk].filter(Boolean)) el.style.setProperty("--lv", 0); if (orbw) orbw.classList.remove("talk"); }
    };
    if (on) glowRaf = requestAnimationFrame(f); else f();
  }
  function sayOne(id) {
    return new Promise((done) => {
      if (!LINES[id]) return done();
      curLine = id; V.onended = V.onerror = () => { glow(false); setTimeout(done, 250); };
      V.src = BASE + "audio/" + id + ".mp3?v=1"; V.muted = false;
      const p = V.play(); if (p && p.catch) p.catch(() => { glow(false); done(); });
      glow(true);
    });
  }
  let speaking = null;
  async function say(ids) {
    const mine = speaking = {};
    for (const id of ids) { if (speaking !== mine) return; show({ ava: LINES[id] && LINES[id].text }); await sayOne(id); }
  }
  const hush = () => { speaking = null; try { V.pause(); } catch (_) {} glow(false); };

  // ---------------------------------------------------------------- where words show up
  const introOpen = () => { const b = $("#avaIntro"); return b && !b.hidden && !b.classList.contains("gone"); };
  let lastYou = "", extra = "";
  function show({ you, ava, html }) {
    if (you !== undefined) lastYou = you;
    if (html !== undefined) extra = html;
    if (introOpen()) {
      const t = $("#aiText");
      t.innerHTML = (lastYou ? `<p class="avYou fade">“${esc(lastYou)}”</p>` : "") + (ava ? `<p class="fade">${esc(ava)}</p>` : "");
      // The typing box is always there on the intro screen too: inside the Wix box the microphone often isn't allowed.
      const b = $("#aiBtns"); b.innerHTML = extra + `<div class="row" style="justify-content:center;width:100%;margin-top:10px">${typedBox()}</div>`;
      wire(b);
    } else {
      card.hidden = false; bub.hidden = true;
      card.innerHTML = `<button class="x" type="button" aria-label="Close">Close ✕</button>` + (lastYou ? `<p class="avYou">“${esc(lastYou)}”</p>` : "") +
        (ava ? `<p>${esc(ava)}</p>` : "") + extra + typedBox();
      $(".x", card).onclick = () => { card.hidden = true; extra = ""; lastYou = ""; hush(); stopListening(); };
      wire(card);
    }
  }
  const typedBox = () => `<form class="avTyped" data-typed><input name="q" placeholder="Or type to AVA…" autocomplete="off" maxlength="200" aria-label="Type to AVA"><button>Send</button></form>`;
  function wire(el) {
    el.querySelectorAll("[data-typed]").forEach((f) => (f.onsubmit = (e) => { e.preventDefault(); unlock(); const q = f.q.value.trim(); if (q) { f.q.value = ""; heard(q); } }));
    el.querySelectorAll("[data-watch]").forEach((b) => (b.onclick = () => { hush(); leaveIntro(); }));
    el.querySelectorAll("[data-enq]").forEach((b) => (b.onclick = () => openForm(b.dataset.enq)));
    el.querySelectorAll("[data-form]").forEach((f) => (f.onsubmit = (e) => { e.preventDefault(); sendForm(f); }));
  }

  // ---------------------------------------------------------------- listening
  let rec = null, listening = false;
  const mode = (m) => {
    for (const el of [$("#aiOrbW"), dock].filter(Boolean)) { el.classList.toggle("listen", m === "listen"); el.classList.toggle("think", m === "think"); }
  };
  function stopListening() { listening = false; try { rec && rec.abort(); } catch (_) {} mode(""); }
  function listen() {
    unlock(); hush(); pauseVideo();
    if (introOpen() && window.EP_INTRO) window.EP_INTRO.stop();
    if (!SR) { show({ you: "", html: "" }); say(["type"]); focusTyped(); return; }
    if (listening) { stopListening(); return; }
    rec = new SR(); rec.lang = "en-US"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let final = "", gotAny = false;
    rec.onresult = (e) => {
      let interim = ""; gotAny = true;
      for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? (final += e.results[i][0].transcript) : (interim += e.results[i][0].transcript));
      show({ you: (final + " " + interim).trim() });
    };
    rec.onerror = (e) => {
      listening = false; mode("");
      if (/not-allowed|service-not-allowed|audio-capture/.test(e.error)) {
        // inside the Wix box the browser may not let the page use the microphone: offer the full page, and typing
        const own = new URL(location.href); own.searchParams.delete("embed"); own.searchParams.set("talk", "1"); own.searchParams.set("nointro", "1");
        show({ you: "", html: inFrame ? `<div class="row"><a class="go" href="${esc(own.href)}" target="_blank" rel="noopener">Talk to AVA in a full window</a></div>` : "" });
        say(["type"]); focusTyped();
      } else if (e.error === "no-speech") { say(["again"]); }
    };
    rec.onend = () => { const was = listening; listening = false; mode(""); if (was && final.trim()) heard(final.trim()); else if (was && !gotAny) { /* tapped and said nothing */ } };
    try { rec.start(); listening = true; mode("listen"); show({ you: "", ava: "I'm listening…", html: "" }); } catch (_) { listening = false; mode(""); }
  }
  const focusTyped = () => setTimeout(() => { const i = document.querySelector(introOpen() ? "#avaIntro [data-typed] input" : ".avaDock [data-typed] input"); if (i) i.focus(); }, 50);

  // ---------------------------------------------------------------- the videos
  const frame = () => $("#v");
  const curVideo = () => { const b = $('.vid[aria-current="true"]'); return b ? b.dataset.v : "fete"; };
  const child = () => { try { return frame().contentWindow; } catch (_) { return null; } };
  const childDoc = () => { try { return frame().contentDocument; } catch (_) { return null; } };
  const isPlaying = () => { const d = childDoc(), pp = d && d.getElementById("pp"); return !!pp && pp.getAttribute("aria-label") === "Pause"; };
  const curStep = () => { const d = childDoc(), sb = d && d.getElementById("stepBtns"); if (!sb) return 0; const i = [...sb.children].findIndex((b) => b.classList.contains("on")); return Math.max(0, i - 1); };
  function pauseVideo() { if (isPlaying()) { const pp = childDoc().getElementById("pp"); pp && pp.click(); } }
  function resumeVideo() { if (!isPlaying()) { const d = childDoc(), pp = d && d.getElementById("pp"); if (pp) pp.click(); else play(curVideo()); } }
  function play(video, step) {
    if (introOpen()) leaveIntro(true);
    const f = frame(), loadedWithSound = /autoplay/.test(f.getAttribute("src") || "");
    const cw = child();
    if (video === curVideo() && loadedWithSound && cw && typeof cw.run === "function") { cw.run(step || 0, true); return; }
    // load the video with its voice routed through the page's (already unlocked) player, starting at the step
    document.querySelectorAll(".vid").forEach((b) => { const on = b.dataset.v === video; b.setAttribute("aria-current", String(on)); b.querySelector("em").textContent = on ? "NOW PLAYING" : ""; });
    f.title = (CAT[video] && CAT[video].title) || f.title;
    f.src = video + "/?embed&r=4&autoplay=1" + (step ? "&s=" + step : "");
    if (innerWidth < 900) f.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // ---------------------------------------------------------------- understanding
  async function heard(text) {
    stopListening(); show({ you: text, ava: "", html: "" });
    history.push({ who: "visitor", text });
    mode("think");
    let out = null;
    try {
      const r = await fetch(BRAIN, { method: "POST", headers: { "content-type": "text/plain" },
        body: JSON.stringify({ said: text, history: history.slice(-7, -1), video: curVideo(), step: curStep(), playing: isPlaying() }), signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined });
      if (r.ok) out = await r.json();
    } catch (_) {}
    if (!out || !Array.isArray(out.lines)) out = simple(text);
    mode("");
    history.push({ who: "ava", text: out.lines.map((l) => (LINES[l] || {}).text || "").join(" ") });
    await act(out);
  }
  async function act(out) {
    const acts = out.do || [];
    const later = [];
    let html = "";
    for (const a of acts) {
      if (a.act === "offer") html += offerBtns();
      else if (a.act === "info" || a.act === "consult") { html = form(a.act) + html; }
      else later.push(a);
    }
    if (introOpen() && !later.some((a) => a.act === "play")) html += `<div class="row aiBtns" style="justify-content:center"><button class="aiGo" type="button" data-watch>Watch the videos</button></div>`;
    show({ html });
    if (later.some((a) => a.act === "pause")) pauseVideo();
    await say(out.lines);
    for (const a of later) {
      if (a.act === "play") play(a.video, a.step);
      else if (a.act === "resume") resumeVideo();
      else if (a.act === "close") { card.hidden = true; extra = ""; }
    }
  }
  // no cloud brain: follow plain requests
  function simple(t) {
    const s = " " + t.toLowerCase().replace(/[^a-z0-9' ]/g, " ") + " ";
    const has = (...w) => w.some((x) => s.includes(" " + x));
    if (has("pause", "stop", "wait", "hold on")) return { lines: ["pause"], do: [{ act: "pause" }] };
    if (has("continue", "carry on", "resume", "keep going", "go on", "play")) return { lines: ["resume"], do: [{ act: "resume" }] };
    if (has("price", "cost", "how much", "charge", "fee")) return { lines: ["price"], do: [{ act: "offer" }] };
    if (has("consult", "meeting", "book", "appointment", "schedule")) return { lines: ["consult"], do: [{ act: "consult" }] };
    if (has("more information", "more info", "information", "brochure", "details", "send me")) return { lines: ["info"], do: [{ act: "info" }] };
    if (has("call me", "contact", "phone", "speak to", "talk to someone", "rohan", "interested", "sign up")) return { lines: ["offer"], do: [{ act: "offer" }] };
    if (has("bye", "thank", "that's all", "done")) return { lines: ["bye"], do: [{ act: "close" }] };
    let video = has("mas", "band", "carnival", "costume", "masquerade") ? "mas" : has("sport", "cricket", "football", "netball", "tournament", "match", "game") ? "sports" : has("fete", "party", "concert") ? "fete" : null;
    // a step whose title matches best (in the named video, else the one they're watching, then the rest)
    const words = s.split(" ").filter((w) => w.length > 3 && !/^(what|when|where|show|does|about|with|that|this|have|your|their|work|works|tell|how's|there|video|sport|sports|fete|fetes|band|bands|carnival|cricket|football|netball|party|concert|event|pal)$/.test(w));
    let best = null;
    const order = [video || curVideo(), ...Object.keys(CAT).filter((v) => v !== (video || curVideo()))];
    for (const v of order) for (const st of (CAT[v] || { steps: [] }).steps) {
      const title = st.title.toLowerCase(), says = st.says.toLowerCase();
      const score = words.reduce((n, w) => n + (title.includes(w.replace(/s$/, "")) ? 3 : says.includes(w.replace(/s$/, "")) ? 1 : 0), 0) + (v === order[0] ? 0.5 : 0);
      if (score >= 3 && (!best || score > best.score)) best = { v, n: st.n, score };
    }
    if (best && !(video && best.v !== video && best.score < 4)) return { lines: ["jump"], do: [{ act: "play", video: best.v, step: best.n }] };
    if (video) return { lines: ["here_" + video], do: [{ act: "play", video }] };
    if (has("who are you", "what are you", "are you a", "are you real", "are you human", "your name", "robot", "ai ", "ava", "yourself", "what can you do", "what do you do")) return { lines: ["about_ava"], do: [] };
    if (has("who is it for", "who's it for", "who can use", "who uses", "for me", "wedding", "funeral", "conference", "church", "school")) return { lines: ["who_for"], do: [] };
    if (has("how do i start", "get started", "start", "set up", "setup", "sign on", "brief", "how does it work", "how do i use")) return { lines: ["start"], do: [] };
    if (has("private", "privacy", "secure", "security", "safe", "my data", "who can see")) return { lines: ["private"], do: [] };
    if (has("where", "who made", "who built", "built", "made", "saint vincent", "st vincent", "svg", "local", "caribbean")) return { lines: ["local"], do: [] };
    if (has("what is", "what's", "whats", "what does", "tell me about", "explain", "event pal", "about")) return { lines: ["what_is"], do: [] };
    if (has("video", "show me", "watch", "demo")) return { lines: ["which"], do: [] };
    if (has("hello", "hi ", "hey", "good morning", "good afternoon", "good evening")) return { lines: ["invite"], do: [] };
    // Heard them clearly but have no matching answer: don't ask them to repeat it.
    return { lines: ["ask_rohan"], do: [{ act: "offer" }] };
  }

  // ---------------------------------------------------------------- more information or a consultation
  const offerBtns = () => `<div class="row"><button class="go" type="button" data-enq="info">More information</button><button type="button" data-enq="consult">Schedule a consultation</button></div>`;
  const form = (kind) => `<form class="avForm" data-form data-kind="${kind}"><input name="name" placeholder="Your name" autocomplete="name" maxlength="60" required>
    <input name="phone" placeholder="Phone, WhatsApp or email" autocomplete="tel" maxlength="60" required>
    <textarea name="event" placeholder="Your event: what, where, roughly how many people" maxlength="300"></textarea>
    ${kind === "consult" ? `<input name="when" placeholder="Best days and times for you" maxlength="60">` : `<input name="when" placeholder="When is your event?" maxlength="60">`}<div class="avErr" hidden></div>
    <div class="row"><button class="go" type="submit">${kind === "consult" ? "Request consultation" : "Send me information"}</button></div></form>`;
  function openForm(kind) { lastYou = ""; show({ you: "", html: form(kind) }); say([kind]); }
  async function sendForm(f) {
    const err = $(".avErr", f), btn = $("button[type=submit]", f);
    const enquiry = { kind: f.dataset.kind, name: f.name.value, phone: f.phone.value, event: f.event.value, when: f.when.value };
    btn.disabled = true; btn.textContent = "Sending…";
    let ok = false, msg = "That didn't go through. Please try again in a moment.";
    try { const r = await fetch(BRAIN, { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify({ enquiry }) }); const j = await r.json().catch(() => ({})); ok = r.ok && j.ok; if (j.error) msg = j.error; } catch (_) {}
    if (ok) { show({ html: "" }); say(["thanks"]); return; }
    btn.disabled = false; btn.textContent = f.dataset.kind === "consult" ? "Request consultation" : "Send me information"; err.hidden = false; err.textContent = msg;
  }

  // ---------------------------------------------------------------- the intro screen and the corner disc
  let quietClose = false;
  function dockUp(quiet) { dock.hidden = false; extra = ""; lastYou = ""; if (!quiet) { bub.hidden = false; setTimeout(() => (bub.hidden = true), 6000); } }
  function leaveIntro(quiet) { quietClose = !!quiet; if (window.EP_INTRO && introOpen()) window.EP_INTRO.close(); else dockUp(quiet); }
  function onIntroReady() {
    const orb = $("#aiOrb");
    if (!orb) { dock.hidden = false; return; }
    orb.setAttribute("role", "button"); orb.setAttribute("tabindex", "0"); orb.setAttribute("aria-label", "Talk to AVA");
    orb.addEventListener("click", (e) => { if (window.EP_INTRO && window.EP_INTRO.waiting()) return; e.stopPropagation(); listen(); });
    orb.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); listen(); } });
    const hint = document.createElement("p"); hint.className = "aiTalkHint"; hint.innerHTML = SR ? "<b>Tap AVA</b> to ask her anything, or tell her what to show you" : "<b>Tap AVA</b> to type her a question";
    $("#aiOrbW").after(hint);
  }
  dk.onclick = () => { bub.hidden = true; card.hidden = false; listen(); };
  // the intro closes by itself when she finishes: then she moves to the corner
  if (window.EP_INTRO) { onIntroReady(); window.EP_INTRO.onclose = () => { dockUp(quietClose); quietClose = false; }; }
  else dock.hidden = false;
  // ?talk opens straight into a conversation (the "full window" link from inside the Wix box)
  if (/[?&]talk\b/.test(location.search)) { dock.hidden = false; card.hidden = false; show({ you: "", ava: "Tap me and ask your question, or type it here.", html: "" }); }
})();
