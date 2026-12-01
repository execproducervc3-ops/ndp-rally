// Green Lane classification benchmark on public US Customs (CBP) rulings: the first 6 digits of a tariff code are international (HS).
// Also downloads SVG Customs' manifest/bill-of-lading XML schemas and samples.
import fs from 'fs';
const BASE = 'https://askvincy.com/.netlify/functions/greenlane', H = { 'Content-Type': 'application/json', 'x-gl-pass': process.env.GL_PASS };
fs.mkdirSync('data/xsd', { recursive: true }); fs.mkdirSync('results', { recursive: true });
if (!fs.existsSync('data/xsd/Awmds-SVG.xsd')) for (const f of ['Awbolds.xsd', 'Awmds.xsd', 'Awamend.xsd', 'Awmcds.xsd', 'Awbolds-SVG.xsd', 'Awmds-SVG.xsd', 'Degroupage-SVG-Sample.xml', 'Full-Cargo-SVG-Sample.xml']) {
  try { const r = await fetch('https://customs.gov.vc/downloads/' + f); if (r.ok) fs.writeFileSync('data/xsd/' + f, Buffer.from(await r.arrayBuffer())); console.log(f, r.status); } catch (e) { console.log(f, e.message); }
}
if (!fs.existsSync('data/xsd/cargo-manifest-xml-message-description.html')) try { const r = await fetch('https://customs.gov.vc/cargo-manifest-xml-message-description.php'); fs.writeFileSync('data/xsd/cargo-manifest-xml-message-description.html', await r.text()); } catch (e) {}

const terms = ['ceramic tile adhesive', 'LED light bulb', 'cotton t-shirt knitted', 'running shoes rubber sole', 'stainless steel cooking pot', 'plastic storage container', 'laptop computer', 'mobile phone case', 'lithium ion battery', 'frozen chicken leg quarters',
  'canned tuna', 'hot sauce pepper', 'rum', 'energy drink', 'shampoo', 'lipstick', 'hair extensions human hair', 'synthetic wig', 'feather boa', 'sequin fabric',
  'rhinestone', 'artificial flowers', 'wooden chair', 'mattress', 'ceiling fan', 'air conditioner split', 'solar panel', 'car tire new', 'brake pads', 'engine oil',
  'paint roller', 'garden hose', 'fertilizer NPK', 'potting soil', 'vegetable seeds', 'dog food', 'toy doll', 'bicycle', 'wristwatch', 'sunglasses',
  'baby diapers', 'toilet paper', 'printer ink cartridge', 'extension cord', 'kitchen sink', 'water pump', 'drill power tool', 'padlock', 'umbrella', 'backpack'];
// The rulings site's API wants the same request context its own web page sends.
const CBP = { 'Accept': 'application/json, text/plain, */*', 'Referer': 'https://rulings.cbp.gov/search', 'Origin': 'https://rulings.cbp.gov', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36' };
const getJSON = async (u) => { const r = await fetch(u, { headers: CBP }); const t = await r.text(); try { return JSON.parse(t); } catch (e) { return { _status: r.status, _text: t.slice(0, 300) }; } };
// probe alternatives once, so a failed run tells us what the site wants
try { const r = await fetch('https://rulings.cbp.gov/search?term=tile%20adhesive', { headers: CBP }); console.log('page', r.status, (r.headers.get('set-cookie') || '').slice(0, 200)); const t = await r.text(); console.log('page scripts', (t.match(/src="[^"]+\.js"/g) || []).slice(0, 5).join(' ')); } catch (e) { console.log('page err', e.message); }
const strip = t => String(t || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const rows = [];
for (const term of terms) {
  try {
    const s = await getJSON(`https://rulings.cbp.gov/api/search?term=${encodeURIComponent(term)}&collection=ALL&commodityGrouping=ALL&pageSize=10&page=1&sortBy=RELEVANCE`);
    const list = s.rulings || s.results || [];
    if (!rows.length && !list.length) console.log('search shape', JSON.stringify(s).slice(0, 400));
    const hit = list.find(x => (x.tariffs || []).length);
    if (!hit) { rows.push({ term, skip: 'no ruling with a tariff' }); continue; }
    const truth = String(hit.tariffs[0]).replace(/\D/g, '').slice(0, 6);
    let text = '';
    try { const d = await getJSON(`https://rulings.cbp.gov/api/ruling/${encodeURIComponent(hit.rulingNumber)}`); text = strip(d.text || d.rulingText || ''); } catch (e) {}
    // description of the goods only: cut before the decision, remove any tariff numbers
    let desc = text.replace(/^.*?Dear [^:]*:/i, '').split(/The applicable (sub)?heading|The applicable tariff|HTSUS (sub)?heading \d|In your letter.*?you requested.*?classification/i)[0];
    desc = desc.replace(/\b\d{4}\.\d{2}(\.\d{2,4})?\b/g, '').replace(/\b\d{4}\b(?=,? HTSUS)/g, '').replace(/HTSUS|Harmonized Tariff Schedule[^.]*\./gi, '').trim().slice(0, 900);
    if (desc.length < 60) desc = (hit.subject || term) + '. ' + desc;
    rows.push({ term, ruling: hit.rulingNumber, subject: hit.subject, truth, desc });
  } catch (e) { rows.push({ term, skip: e.message }); }
}
console.log('rulings found', rows.filter(r => r.truth).length);
const call = async (action, body) => { const r = await fetch(`${BASE}?action=${action}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); return r.json(); };
const todo = rows.filter(r => r.truth);
for (let i = 0; i < todo.length; i += 5) {
  const chunk = todo.slice(i, i + 5); const items = chunk.map(r => ({ description: r.desc, origin: '', unit: '', quantity: null, unit_price: null }));
  try {
    const A = (await call('classifyA', { items })).lines || [];
    const need = A.map((a, k) => ({ a, k })).filter(x => x.a && x.a.stageA);
    const B = need.length ? ((await call('classifyB', { items: need.map(x => ({ ...items[x.k], stageA: x.a.stageA })) })).lines || []) : [];
    chunk.forEach((r, k) => { const a = A[k]; r.hs6A = a && a.stageA ? String(a.stageA.hs6).replace(/\D/g, '') : null; r.altA = a && a.stageA ? String(a.stageA.alt_hs6 || '').replace(/\D/g, '') : null; const j = need.findIndex(x => x.k === k); const b = j >= 0 ? B[j] : null; r.svg = b && b.code; r.conf = b && b.confidence; r.alt = b && b.alternative; });
  } catch (e) { chunk.forEach(r => r.err = e.message); }
}
const scored = todo.filter(r => r.hs6A);
const at = (n) => scored.filter(r => (r.svg || r.hs6A || '').slice(0, n) === r.truth.slice(0, n)).length;
const alt6 = scored.filter(r => (r.svg || '').slice(0, 6) === r.truth || (r.alt || '').slice(0, 6) === r.truth || r.altA === r.truth).length;
const summary = { rulings: todo.length, scored: scored.length, heading4: at(4), subheading6: at(6), chapter2: at(2), sixIncludingAlternative: alt6 };
console.log(JSON.stringify(summary));
fs.writeFileSync('results/benchmark-cbp.json', JSON.stringify({ at: new Date().toISOString(), summary, rows }, null, 2));
