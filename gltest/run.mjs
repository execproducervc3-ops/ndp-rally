// Green Lane live test: send each test shipment's photos to askvincy.com, classify, prepare, score against the answer key.
import fs from 'fs'; import path from 'path';
const BASE = 'https://askvincy.com/.netlify/functions', PASS = process.env.GL_PASS;
const H = { 'Content-Type': 'application/json', 'x-gl-pass': PASS };
const api = async (action, body, q = '') => { const r = await fetch(`${BASE}/greenlane?action=${action}${q}`, { method: body ? 'POST' : 'GET', headers: H, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t.slice(0, 300) }; } return { status: r.status, j }; };
async function job(kind, payload) {
  const id = 'gh' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const r = await fetch(`${BASE}/greenlane-work-background`, { method: 'POST', headers: H, body: JSON.stringify({ job: id, kind, ...payload }) });
  const t0 = Date.now();
  while (Date.now() - t0 < 600000) { await new Promise(r => setTimeout(r, 4000)); const { j } = await api('job', null, '&id=' + id); if (j.status === 'done') return { ok: true, result: j.result, secs: (Date.now() - t0) / 1000 }; if (j.status === 'error') return { ok: false, error: j.error }; }
  return { ok: false, error: 'timeout', bg: r.status };
}
// wait for deploy
let ok = false; for (let i = 0; i < 40; i++) { const r = await api('login'); if (r.status === 200) { ok = true; console.log('login', r.j); break; } console.log('waiting for deploy', r.status, JSON.stringify(r.j).slice(0, 120)); await new Promise(r => setTimeout(r, 15000)); }
const out = { at: new Date().toISOString(), login: ok, shipments: {} };
if (ok) for (const dir of fs.readdirSync('gltest').filter(d => /^\d\d-/.test(d)).sort()) {
  const key = JSON.parse(fs.readFileSync(path.join('gltest', dir, 'answer-key.json')));
  const images = fs.readdirSync(path.join('gltest', dir)).filter(f => f.endsWith('-photo.jpg')).sort().map(f => ({ name: f, mediaType: 'image/jpeg', data: fs.readFileSync(path.join('gltest', dir, f)).toString('base64') }));
  const res = { photos: images.map(i => i.name) };
  const rd = await job('read', { images }); res.read = rd;
  if (rd.ok) {
    const r = rd.result, inv = r.invoice || {};
    const draft = { invoice: inv, transport: r.transport || {}, permits: r.permits || [], documents: r.documents || [], exchangeRate: 2.717, overrides: {} };
    const items = (inv.lines || []).map(l => ({ description: l.description, origin: l.origin, unit: l.unit, quantity: l.quantity, unit_price: l.unit_price, hs_on_invoice: l.hs_on_invoice, supplier: (inv.seller || {}).name }));
    const cl = await job('classify', { items }); res.classify = cl;
    draft.items = cl.ok ? cl.result : [];
    const pr = await api('prepare', { draft }); res.prepare = { status: pr.status, checks: pr.j.checks, ready: pr.j.ready, totalDue: pr.j.assessment && pr.j.assessment.totalDue, totals: pr.j.assessment && pr.j.assessment.totals, xmlBytes: (pr.j.xml || '').length };
    // score reading
    const sc = { right: 0, total: 0, misses: [] }; const cmp = (n, g, w) => { sc.total++; if (String(g ?? '').trim().toLowerCase() === String(w ?? '').trim().toLowerCase() || (typeof w === 'number' && Math.abs(Number(g) - w) < 0.005)) sc.right++; else sc.misses.push(`${n}: got ${g} want ${w}`); };
    cmp('invoice', inv.number, key.invoice_number); cmp('date', inv.date, key.invoice_date); cmp('currency', inv.currency, key.currency); cmp('incoterm', inv.incoterm, key.incoterm);
    cmp('seller', (inv.seller || {}).name, key.seller); cmp('buyer', (inv.buyer || {}).name, key.buyer); cmp('subtotal', inv.subtotal, key.invoice_subtotal);
    key.lines.forEach((k, i) => { const g = (inv.lines || [])[i] || {}; cmp(`l${i + 1} qty`, g.quantity, k.quantity); cmp(`l${i + 1} price`, g.unit_price, k.unit_price); cmp(`l${i + 1} amount`, g.amount, k.amount); cmp(`l${i + 1} origin`, g.origin, k.origin); cmp(`l${i + 1} desc`, g.description, k.description); });
    cmp('transport no', (r.transport || {}).number, key.transport.number); cmp('pieces', (r.transport || {}).pieces, key.transport.pieces); cmp('gross', (r.transport || {}).gross_kg, key.transport.gross_kg); cmp('freight', (r.transport || {}).freight, key.transport.freight);
    if (key.permit) { cmp('permit no', ((r.permits || [])[0] || {}).number, key.permit.number); cmp('permit exp', ((r.permits || [])[0] || {}).expires, key.permit.expires); }
    res.score = sc;
    res.hs = key.lines.map((k, i) => ({ desc: k.description, key: k.hs_code, got: (draft.items[i] || {}).code, conf: (draft.items[i] || {}).confidence, alt: (draft.items[i] || {}).alternative, reason: (draft.items[i] || {}).reason, same6: ((draft.items[i] || {}).code || '').slice(0, 6) === k.hs_code.slice(0, 6) }));
  }
  out.shipments[dir] = res; console.log(dir, JSON.stringify(res.score || res.read.error));
}
fs.mkdirSync('results', { recursive: true }); fs.writeFileSync('results/greenlane-live.json', JSON.stringify(out, null, 2));
