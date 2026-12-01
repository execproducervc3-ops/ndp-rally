// Live: Green Lane reads approval letters (fictional, marked TEST) and suggests the procedure code.
import fs from 'fs';
const BASE = 'https://askvincy.com/.netlify/functions/greenlane', H = { 'Content-Type': 'application/json', 'x-gl-pass': process.env.GL_PASS };
const call = async (a, b, q = '') => (await fetch(`${BASE}?action=${a}${q}`, { method: b ? 'POST' : 'GET', headers: H, body: b ? JSON.stringify(b) : undefined })).json();
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, x); };
const img = f => ({ name: f, mediaType: 'image/jpeg', data: fs.readFileSync('gltest/06-approvals/' + f).toString('base64') });
const cases = [
  ['cabinet.jpg', 'Grand View Hotel Ltd (TEST)', 'Commercial gas range, 6 burner', '4700 W27', 'CAB/TEST/412/2026'],
  ['hotels-aid.jpg', 'Seabreeze Villas (TEST)', 'Split air conditioner 12000 BTU', '4300 T03', 'HA-TEST-2026-031'],
  ['returning-national.jpg', 'Marcia Joseph (TEST)', 'Toyota RAV4 2021 used motor vehicle', '4700 P10', 'RN-TEST-2026-0219'],
];
for (const [f, buyer, goods, want, ref] of cases) {
  const r = await call('read', { image: img(f) });
  const a = (r.approvals || [])[0] || {};
  console.log(f, 'read:', JSON.stringify({ kind: a.kind, reference: a.reference, percent: a.percent, taxes: a.taxes, issued_by: a.issued_by, beneficiary: a.beneficiary }));
  if (f === 'returning-national.jpg') ok(`${f}: percent recorded as the share relieved (75)`, Number(a.percent) === 75, a.percent);
  ok(`${f}: filed as an approval, not a permit`, !!a.reference && !(r.permits || []).length);
  ok(`${f}: reference ${ref}`, String(a.reference || '').replace(/\s/g, '') === ref.replace(/\s/g, ''), a.reference);
  const draft = { invoice: { buyer: { name: buyer }, lines: [{ description: goods, quantity: 1, unit_price: 1000, amount: 1000 }] }, approvals: r.approvals || [] };
  const s = await call('procSuggest', { draft });
  console.log('   suggested:', (s.suggestions || []).map(x => `${x.code} — ${x.why}`).join(' | '));
  ok(`${f}: suggests ${want}`, (s.suggestions || [])[0] && s.suggestions[0].code === want);
  // the full entry with that code: relief applied, reference picked up
  const sg = s.suggestions && s.suggestions[0];
  if (sg && sg.code) { const d = { ...draft, invoice: { ...draft.invoice, number: 'T', date: '2026-11-20', currency: 'USD', incoterm: 'CIF', seller: { name: 'S' }, charges: {} }, transport: {}, exchangeRate: 2.717, items: [{ code: '84181010000', source: 'broker', confidence: 1 }], procedure: { cpc: sg.cpc, add: sg.add, ref: sg.ref } };
    const p = await call('prepare', { draft: d }); console.log('   relieved', p.assessment && p.assessment.totalRelieved, 'due', p.assessment && p.assessment.totalDue, '|', (p.checks || []).filter(c => c.level !== 'ok').map(c => c.level + ': ' + c.msg.slice(0, 80)).join(' || '));
    ok(`${f}: relief applied and no reference stop`, p.assessment && p.assessment.totalRelieved > 0 && !(p.checks || []).some(c => c.level === 'stop' && /reference/.test(c.msg))); }
}
const L = await call('procList', null, '&q=returning%20national'); ok('search finds returning national codes', (L.rows || []).some(r => r.code === '4700 P10'), (L.rows || []).map(r => r.code).join(' '));
process.exitCode = fails ? 1 : 0;
