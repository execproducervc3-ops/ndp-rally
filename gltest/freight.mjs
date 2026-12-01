// Live: a freight bill broken into parts (pickup, ocean freight, fuel, security, handling, documentation) plus packing. (rerun)
// Expect: external freight 475.50, inland 45.00, other 30.00; no insurance → 1% of C&F (1,621 + 45 + 475.50 = 2,141.50) = 21.42
import fs from 'fs';
const BASE = 'https://askvincy.com/.netlify/functions/greenlane', H = { 'Content-Type': 'application/json', 'x-gl-pass': process.env.GL_PASS };
const call = async (a, b) => (await fetch(`${BASE}?action=${a}`, { method: 'POST', headers: H, body: JSON.stringify(b) })).json();
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, x); };
for (let run = 1; run <= 3; run++) {
  const r = await call('read', { image: { name: 'invoice-photo.jpg', mediaType: 'image/jpeg', data: fs.readFileSync('gltest/05-freight-breakdown/invoice-photo.jpg').toString('base64') } });
  const ch = (r.invoice || {}).charges || {}; console.log(`run ${run} charges:`, JSON.stringify(ch));
  ok(`run ${run}: freight parts added up to 475.50`, Number(ch.external_freight) === 475.5, ch.external_freight);
  ok(`run ${run}: pickup as inland freight 45`, Number(ch.internal_freight) === 45, ch.internal_freight);
  ok(`run ${run}: packing as other 30`, Number(ch.other) === 30, ch.other);
  const inv = r.invoice; const p = await call('prepare', { draft: { invoice: inv, transport: { kind: 'bl', number: 'T1' }, exchangeRate: 2.717, items: inv.lines.map(() => ({ code: '32091010000', source: 'broker', confidence: 1 })) } });
  const insMsg = (p.checks || []).find(c => /No insurance declared/.test(c.msg)); console.log('   ', insMsg && insMsg.msg);
  ok(`run ${run}: insurance 1% of C&F = 21.42`, insMsg && /21\.42 added/.test(insMsg.msg));
}
process.exitCode = fails ? 1 : 0;
