// Mas costumes: Green Lane's live classifier on the 5 invoice lines (for the Broker Genius comparison)
import fs from 'fs';
const BASE = 'https://askvincy.com/.netlify/functions/greenlane', H = { 'Content-Type': 'application/json', 'x-gl-pass': process.env.GL_PASS };
const call = async (a, b) => { const r = await fetch(`${BASE}?action=${a}`, { method: 'POST', headers: H, body: JSON.stringify(b) }); return r.json(); };
const k = JSON.parse(fs.readFileSync('gltest/04-mas-costumes-air/answer-key.json', 'utf8'));
const out = [];
for (let run = 0; run < 3; run++) for (const l of k.lines) {
  const it = [{ description: l.description, origin: 'CN', quantity: l.quantity, unit: l.unit, fresh: true }];
  const A = await call('classifyA', { items: it }); const a = (A.lines || [])[0];
  const B = a && a.stageA ? await call('classifyB', { items: [{ ...it[0], stageA: a.stageA }] }) : {}; const b = (B.lines || [])[0] || {};
  out.push({ run, d: l.description, code: b.code, conf: b.confidence, alt: b.alternative, q: (b.questions || []).map(x => x.q || x).slice(0, 2), reason: String(b.reason || '').slice(0, 300), err: A.error || B.error });
}
for (const r of out) console.log(r.run, r.code, r.conf, r.alt || '', '|', r.d, '|', r.reason, r.err || '');
fs.mkdirSync('results', { recursive: true }); fs.writeFileSync('results/mas-cls.json', JSON.stringify({ at: new Date().toISOString(), out }, null, 2));
