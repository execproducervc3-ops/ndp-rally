// Robot-browser test of the real Green Lane page on askvincy.com. (rerun)
// Duty, checks, XML, tariff search and lists go to the live server; the AI steps (reading, classifying)
// and saving are answered with canned data from the test shipments, so it costs no AI credit and writes nothing.
// Every scenario is run with variations; any script error on the page, or any "Problem:" message, fails the test.
import fs from 'fs'; import { chromium } from 'playwright';
const PAGE = 'https://askvincy.com/greenlane/';
const C = JSON.parse(fs.readFileSync('gltest/page-codes.json', 'utf8'));
const SCN = ['01-paint-air', '02-groceries-sea', '03-plants-permit', '04-mas-costumes-air'];
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const pick = a => a[Math.floor(rnd() * a.length)]; const chance = p => rnd() < p;
const shuffle = a => a.map(x => [rnd(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
const messy = (x, unit) => chance(0.3) ? (chance(0.5) ? Number(x).toLocaleString('en-US', { minimumFractionDigits: 2 }) : `${x}${unit ? ' ' + unit : ''}`) : x;

// answer key → what the reader would return for each photo
function reads(s, v) {
  const k = JSON.parse(fs.readFileSync(`gltest/${s}/answer-key.json`, 'utf8'));
  const ch = {}; for (const [name, val] of Object.entries(k.charges_on_invoice || {})) { const n = name.toLowerCase(); const key = /insur/.test(n) ? 'insurance' : /inland|to (the )?(air)?port|pick ?up/.test(n) ? 'internal_freight' : /freight/.test(n) ? 'external_freight' : 'other'; ch[key] = (ch[key] || 0) + val; }
  const invoice = { number: k.invoice_number, date: k.invoice_date, currency: k.currency, incoterm: k.incoterm, seller: { name: k.seller }, buyer: { name: k.buyer }, subtotal: k.invoice_subtotal, charges: Object.fromEntries(Object.entries(ch).map(([a, b]) => [a, messy(b)])),
    lines: k.lines.map(l => ({ description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price, amount: messy(l.amount), origin: l.origin, net_kg: l.net_kg ?? null, hs_on_invoice: l.hs_code })) };
  if (v.discount) invoice.lines.push({ description: 'Volume discount', quantity: 1, unit: 'EA', unit_price: -25, amount: -25, origin: '' });
  const t = { ...k.transport, pieces: messy(k.transport.pieces, 'pcs'), gross_kg: messy(k.transport.gross_kg, 'KG'), freight: k.transport.freight == null ? null : messy(k.transport.freight), consignee: k.buyer };
  const out = {};
  const invPhoto = fs.readdirSync(`gltest/${s}`).find(f => /invoice/.test(f));
  out[invPhoto] = { invoice, transport: v.quote ? { kind: t.kind, number: t.number, freight: null } : null, documents: [{ type: 'invoice' }], uncertain: [] };
  const tPhoto = fs.readdirSync(`gltest/${s}`).find(f => /awb|lading/.test(f));
  if (tPhoto) out[tPhoto] = { transport: t, documents: [{ type: t.kind }], uncertain: [] };
  const pPhoto = fs.readdirSync(`gltest/${s}`).find(f => /permit/.test(f));
  if (pPhoto && k.permit) { const p = k.permit;
    out[pPhoto] = { permits: [{ type: p.type, number: p.number, importer: p.importer, issued: p.issued, expires: v.expired ? '2026-11-01' : p.expires, invoice_ref: null,
      goods: p.goods.map(g => { const m = g.match(/^(.*?),?\s*not more than\s*([\d,]+)\s*(\w+)/i); return m ? { what: m[1], max: Number(m[2].replace(/,/g, '')), unit: m[3] } : { what: g }; }),
      requires_documents: (p.conditions || []).filter(c => /accompanied by|certificate/i.test(c)), conditions: (p.conditions || []).filter(c => !/accompanied by|certificate/i.test(c)) }], documents: [{ type: 'permit' }], uncertain: [] }; }
  const mPhoto = fs.readdirSync(`gltest/${s}`).find(f => /asycuda/.test(f));
  if (mPhoto) out[mPhoto] = { manifest: { manifest_ref: '2026 41', bol_reference: k.transport.number, packages: v.mfOff ? k.transport.pieces + 1 : k.transport.pieces, package_code: 'PX', gross_kg: k.transport.gross_kg, marks: 'THP 1-3', location_code: 'AIACS', bol_nature: '23 Import', consignee: k.buyer }, documents: [{ type: 'asycuda_waybill' }], uncertain: [] };
  return out;
}

const errors = []; let step = '';
const b = await chromium.launch(); const ctx = await b.newContext({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
page.on('pageerror', e => errors.push(`[${step}] page error: ${e.message}`));
page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(`[${step}] console: ${m.text()}`); });
page.on('dialog', d => d.accept());
let READS = {}, CODES = [], SAVED = null;
await page.route('**/.netlify/functions/greenlane?**', async (route) => {
  const u = new URL(route.request().url()), a = u.searchParams.get('action'); let body = {}; try { body = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
  const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
  if (a === 'read') { const n = body.image && body.image.name; return json(READS[n] || { documents: [{ type: 'other' }], uncertain: [] }); }
  if (a === 'classifyA') return json({ lines: (body.items || []).map((it, i) => {
    const idx = CODES.descs.indexOf(it.description); const code = CODES.list[idx >= 0 ? idx : 0];
    if (it.fresh || (it.exclude || []).length || (it.answers || []).length) return { stageA: { hs6: code.slice(0, 6), alt_hs6: null, reason: 'canned', facts_needed: [], candidates: [{ code }] } };
    return { final: { code, reason: 'canned suggestion', confidence: pick([0.95, 0.6, 0.3]), alternative: chance(0.6) ? pick(C.pool) : null, alt_reason: 'canned alternative', questions: chance(0.5) ? ['Is it for retail sale?', 'What is it made of?'] : [], source: 'suggested' } }; }) });
  if (a === 'classifyB') return json({ lines: (body.items || []).map(it => ({ code: pick(C.pool.filter(c => !(it.exclude || []).includes(c))), reason: 'canned B', confidence: 0.7, alternative: null, questions: [], source: 'suggested' })) });
  if (a === 'save') { SAVED = { ...body.entry, id: body.entry.id || 'test-' + Date.now(), at: new Date().toISOString() }; return json({ id: SAVED.id }); }
  if (a === 'list' && SAVED) return json({ entries: [{ id: SAVED.id, updated: SAVED.at, status: 'draft', importer: (SAVED.draft.invoice.buyer || {}).name, supplier: (SAVED.draft.invoice.seller || {}).name, invoice: SAVED.draft.invoice.number, total: SAVED.totalDue }] });
  if (a === 'get' && SAVED) return json(SAVED);
  if (a === 'decide' || a === 'forget' || a === 'lane' || a === 'procRemember') return json({ ok: true });
  return route.continue();
});

await page.goto(PAGE, { waitUntil: 'networkidle' });
step = 'login'; await page.fill('#pw', process.env.GL_PASS); await page.click('#go'); await page.waitForSelector('#nav:not(.hide)', { timeout: 20000 });

const variants = [];
for (const s of SCN) for (let r = 0; r < 6; r++) variants.push({ s, proc: r % 2 === 1, quote: r % 2 === 0, discount: r % 3 === 1, expired: chance(0.3), mfOff: chance(0.4), xml: s === '01-paint-air' && chance(0.5), order: 'shuffled' });
let n = 0;
for (const v of variants) {
  n++; step = `${v.s} #${n}`;
  READS = reads(v.s, v);
  const k = JSON.parse(fs.readFileSync(`gltest/${v.s}/answer-key.json`, 'utf8'));
  CODES = { descs: k.lines.map(l => l.description).concat(v.discount ? ['Volume discount'] : []), list: C[v.s].concat(v.discount ? [C.pool[0]] : []) };
  if (chance(0.3)) CODES.list = CODES.list.map((c, i) => i === 0 ? pick([C.excise, C.vatNull].filter(Boolean)) : c);
  const files = shuffle(fs.readdirSync(`gltest/${v.s}`).filter(f => /\.jpg$/.test(f)).map(f => `gltest/${v.s}/${f}`));
  if (v.xml) files.push('data/xsd/Full-Cargo-SVG-Sample.xml');
  await page.setInputFiles('#files', files);
  await page.click('#read'); await page.waitForSelector('#review:not(.hide)', { timeout: 60000 });
  await page.waitForTimeout(800);
  step = `${v.s} #${n} classify`; await page.click('#doCls'); await page.waitForFunction(() => document.querySelectorAll('#clsOut .cls').length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  // tariff line buttons: use the alternative, suggest another, answer questions, confirm
  for (const sel of ['[data-alt]', '[data-another]', '[data-ok]']) { const el = page.locator('#clsOut ' + sel).first(); if (await el.count()) { await el.click(); await page.waitForTimeout(1200); } }
  const ans = page.locator('#clsOut [data-ans]'); if (await ans.count()) { await ans.first().fill('Yes, retail packs'); const re = page.locator('#clsOut [data-re]').first(); if (await re.count()) { await re.click(); await page.waitForTimeout(1500); } }
  const chg = page.locator('#clsOut [data-chg]').first(); if (await chg.count()) { await chg.click(); await page.waitForTimeout(300); }
  // procedure: answer the question, search, use a code, give the reference, sometimes go back to normal
  step = `${v.s} #${n} procedure`;
  if (await page.locator('#proc [data-pask="yes"]').count()) {
    if (v.proc) {
      await page.click('#proc [data-pask="yes"]'); await page.waitForTimeout(400);
      await page.fill('#pq', pick(['fertiliser', 'returning national', 'hotel equipment', '75% duty', 'diplomatic'])); await page.waitForTimeout(2500);
      const use = page.locator('#pres [data-pres]').first(); if (await use.count()) { await use.click(); await page.waitForTimeout(1500); } else errors.push(`[${step}] code search found nothing`);
      if (await page.locator('#pref').count()) { await page.fill('#pref', 'TEST-REF-' + n); await page.dispatchEvent('#pref', 'change'); await page.waitForTimeout(1200); }
      if (await page.locator('#ppct').count() && chance(0.5)) { await page.fill('#ppct', '50'); await page.dispatchEvent('#ppct', 'change'); await page.fill('#ptax', 'ICD VAT'); await page.dispatchEvent('#ptax', 'change'); await page.waitForTimeout(1200); }
      if (chance(0.3)) { const back = page.locator('#proc [data-pnormal]'); if (await back.count()) { await back.click(); await page.waitForTimeout(1000); } }
    } else { await page.click('#proc [data-pask="no"]'); await page.waitForTimeout(800); }
  } else errors.push(`[${step}] procedure section missing`);
  // checks: fill every box, note everything, undo one, follow a link
  step = `${v.s} #${n} checks`;
  for (let round = 0; round < 3; round++) {
    const fx = page.locator('#checks [data-fixp]'); const cnt = await fx.count();
    for (let i = 0; i < cnt; i++) { const f = fx.nth(i); if (!(await f.count())) break; const p = await f.getAttribute('data-fixp'); const txt = await f.getAttribute('data-txt');
      const val = txt ? (/date/.test(p) ? '2026-11-20' : /incoterm/.test(p) ? 'FOB' : /packaging/.test(p) ? 'PX' : /manifest_ref/.test(p) ? '2026 41' : /location/.test(p) ? 'AIACS' : /bol_nature/.test(p) ? '23' : 'TEST') : (/exchangeRate/.test(p) ? '2.717' : '25');
      await f.fill(val); await f.dispatchEvent('change'); await page.waitForTimeout(700); break; }
    const ack = page.locator('#checks [data-ack]'); if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(700); }
  }
  const un = page.locator('#checks [data-unack]').first(); if (await un.count()) { await un.click(); await page.waitForTimeout(600); }
  const go = page.locator('#checks [data-go]').first(); if (await go.count()) { await go.click(); await page.waitForTimeout(300); }
  // outputs
  step = `${v.s} #${n} outputs`;
  if (await page.locator('#dlXml:not([disabled])').count()) { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#dlXml')]); const x = fs.readFileSync(await dl.path(), 'utf8'); if (!/<\/?[A-Za-z]/.test(x) || /undefined|NaN/.test(x)) errors.push(`[${step}] XML looks wrong: ${x.slice(0, 120)}`); }
  else errors.push(`[${step}] XML button still disabled after resolving checks: ${(await page.locator('#checks').innerText()).slice(0, 300)}`);
  if (await page.locator('#dlNote:not([disabled])').count()) { await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#dlNote')]); }
  if (await page.locator('#copyQuote:not([disabled])').count()) await page.click('#copyQuote');
  await page.click('#save'); await page.waitForTimeout(800);
  // problems shown on the page
  const shown = await page.evaluate(() => [...document.querySelectorAll('#readState,#clsState,#saveState,[id^=cm]')].map(e => e.textContent).filter(t => /Problem|error|undefined|NaN/i.test(t)));
  for (const t of shown) errors.push(`[${step}] page says: ${t.slice(0, 200)}`);
  // entries page and back, then a new entry
  step = `${v.s} #${n} entries`; await page.click('#tList'); await page.waitForTimeout(2500);
  const open = page.locator('#rows [data-open]').first();
  if (await open.count()) { step = `${v.s} #${n} open saved`; await open.click(); await page.waitForTimeout(1200); await page.click('#aOpen'); await page.waitForTimeout(2000);
    if (!(await page.locator('#review:not(.hide)').count())) errors.push(`[${step}] saved entry did not reopen`);
    const x = page.locator('#dlXml:not([disabled])'); if (await x.count()) { await Promise.all([page.waitForEvent('download', { timeout: 15000 }), x.click()]); } else errors.push(`[${step}] reopened entry has no XML`); }
  else { await page.click('#tNew'); await page.waitForTimeout(300); }
  step = `${v.s} #${n} reset`; await page.click('#reset'); await page.waitForTimeout(500);
  console.log(`done ${v.s} ${JSON.stringify(v)} — errors so far ${errors.length}`);
}
await b.close();
console.log(`\n${variants.length} runs through the page`); if (!errors.length) console.log('NO PAGE ERRORS');
for (const e of [...new Set(errors)]) console.log('ERROR', e);
process.exitCode = errors.length ? 1 : 0;
