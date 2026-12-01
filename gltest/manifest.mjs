// Live: Green Lane reads an ASYCUDA waybill printout (fictional test) as the manifest, and matches it to the invoice and air waybill. (rerun)
import fs from 'fs';
const BASE = 'https://askvincy.com/.netlify/functions/greenlane', H = { 'Content-Type': 'application/json', 'x-gl-pass': process.env.GL_PASS };
const call = async (a, b) => (await fetch(`${BASE}?action=${a}`, { method: 'POST', headers: H, body: JSON.stringify(b) })).json();
let fails = 0; const ok = (n, c, x = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, x); };
const dir = 'gltest/01-paint-air/';
const img = f => ({ name: f, mediaType: 'image/jpeg', data: fs.readFileSync(dir + f).toString('base64') });
const reads = await Promise.all(['invoice-photo.jpg', 'awb-photo.jpg', 'asycuda-waybill-photo.jpg'].map(f => call('read', { image: img(f) })));
const m = reads[2].manifest || {};
console.log('manifest read:', JSON.stringify(m));
ok('ASYCUDA waybill goes to manifest, not transport', !!m.bol_reference && !(reads[2].transport && reads[2].transport.number));
ok('manifest ref 2026 41', String(m.manifest_ref || '').replace(/\s+/g, ' ').includes('2026 41'), m.manifest_ref);
ok('waybill 000-12345675', String(m.bol_reference).includes('12345675'));
ok('3 packages, PX, 2095 kg', m.packages == 3 && String(m.package_code).toUpperCase() === 'PX' && Math.round(m.gross_kg) === 2095, `${m.packages} ${m.package_code} ${m.gross_kg}`);
ok('location AIACS, marks THP 1-3', String(m.location_code).toUpperCase().startsWith('AIACS') && /THP 1-3/.test(m.marks || ''), `${m.location_code} / ${m.marks}`);
// as the page does: invoice, transport and manifest from their photos; tariff lines from the answer key
const key = JSON.parse(fs.readFileSync(dir + 'answer-key.json', 'utf8'));
const inv = reads[0].invoice, t = reads[1].transport;
const draft = { invoice: inv, transport: t, manifest: m, permits: [], documents: [], exchangeRate: 2.717, overrides: {}, items: (inv.lines || []).map((l, i) => ({ code: ((key.lines || key.invoice?.lines || [])[i] || {}).svg || '32091010000', source: 'broker', confidence: 1 })) };
const P = await call('prepare', { draft });
console.log((P.checks || []).filter(c => /anifest|Packages|Gross weight|waybill/i.test(c.msg)).map(c => c.level + ': ' + c.msg).join('\n'));
ok('no manifest stops on a matching shipment', !(P.checks || []).some(c => c.level === 'stop' && /anifest|Packages/.test(c.msg)));
ok('XML carries manifest ref, box 40, location, PX', /<Manifest_reference_number>2026 ?41</.test(P.xml || '') && /12345675/.test((P.xml || '').match(/<Summary_declaration>[^<]*/)?.[0] || '') && /<Location_of_goods>AIACS/.test(P.xml || '') && /<Kind_of_packages_code>PX</.test(P.xml || ''), P.ready ? '' : 'not ready: ' + (P.checks || []).filter(c => c.level === 'stop').map(c => c.msg).join('; '));
process.exitCode = fails ? 1 : 0;
