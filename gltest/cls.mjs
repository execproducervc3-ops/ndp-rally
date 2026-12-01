// Classification scenarios on the live classifier: 60 everyday goods with clear-cut HS 2022 subheadings. (rerun)
import fs from 'fs';
const BASE = 'https://askvincy.com/.netlify/functions/greenlane', H = { 'Content-Type': 'application/json', 'x-gl-pass': process.env.GL_PASS };
const call = async (a, b) => { const r = await fetch(`${BASE}?action=${a}`, { method: 'POST', headers: H, body: JSON.stringify(b) }); return r.json(); };
const items = JSON.parse(fs.readFileSync('gltest/cls-items.json', 'utf8')).slice(0, process.env.ONLY ? +process.env.ONLY : 999);
const rows = [];
const chunks = []; for (let i = 0; i < items.length; i += 6) chunks.push(items.slice(i, i + 6));
// like the page: two batches at a time, a failed batch retried item by item
const tryEach = async (action, its) => { for (let t = 0; t < 2; t++) { const r = await call(action, { items: its }); if (r.lines) return r; } const rs = await Promise.all(its.map(x => call(action, { items: [x] }))); return { lines: rs.map(r => (r.lines || [null])[0]), error: rs.find(r => r.error)?.error }; };
let next = 0;
await Promise.all([0, 1].map(async () => { while (next < chunks.length) { const ch = chunks[next++];
  const its = ch.map(([d]) => ({ description: d, origin: 'US', fresh: true }));
  const A = await tryEach('classifyA', its);
  const need = (A.lines || []).map((a, k) => ({ a, k })).filter(x => x.a && x.a.stageA);
  const B = need.length ? await tryEach('classifyB', need.map(x => ({ ...its[x.k], stageA: x.a.stageA }))) : {};
  ch.forEach(([d, truth], k) => { const a = (A.lines || [])[k]; const j = need.findIndex(x => x.k === k); const b = j >= 0 ? (B.lines || [])[j] : null;
    rows.push({ d, truth, hs6A: a && a.stageA && String(a.stageA.hs6).replace(/\D/g, ''), altA: a && a.stageA && String(a.stageA.alt_hs6 || '').replace(/\D/g, ''), code: b && b.code, conf: b && b.confidence, alt: b && b.alternative, err: A.error || B.error }); });
} }));
const got = rows.filter(r => r.code);
const at = n => got.filter(r => r.code.slice(0, n) === r.truth.slice(0, n)).length;
const withAlt = got.filter(r => r.code.slice(0, 6) === r.truth || (r.alt || '').slice(0, 6) === r.truth || r.altA === r.truth).length;
const hi = got.filter(r => (r.conf ?? 0) >= 0.85), hiOk = hi.filter(r => r.code.slice(0, 6) === r.truth).length;
const summary = { items: rows.length, answered: got.length, chapter: at(2), heading: at(4), subheading: at(6), sixWithAlternative: withAlt, highConfidence: hi.length, highConfidenceRight: hiOk };
console.log(JSON.stringify(summary));
for (const r of rows.filter(r => !r.code || r.code.slice(0, 6) !== r.truth)) console.log('MISS', r.truth, '->', r.code, `(conf ${r.conf}, alt ${r.alt}, A ${r.hs6A}/${r.altA})`, r.d, r.err || '');
fs.mkdirSync('results', { recursive: true }); fs.writeFileSync('results/classification-60.json', JSON.stringify({ at: new Date().toISOString(), summary, rows }, null, 2));
