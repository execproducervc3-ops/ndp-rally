// Open St Kitts & Nevis Customs' ASYCUDA manifest XML page in a real browser, save its text and every linked file.
import fs from 'fs'; import { chromium } from 'playwright';
fs.mkdirSync('data/skn', { recursive: true });
const b = await chromium.launch(); const p = await b.newPage();
const pages = ['https://skncustoms.com/asycuda-world/manifest-xml', 'https://skncustoms.com/asycuda-world'];
const links = new Set();
for (const u of pages) { try { await p.goto(u, { waitUntil: 'networkidle', timeout: 60000 }); await p.waitForTimeout(3000);
  const text = await p.evaluate(() => document.body.innerText); fs.writeFileSync('data/skn/' + u.split('/').pop() + '.txt', text); console.log('PAGE', u, text.length);
  for (const h of await p.$$eval('a[href]', as => as.map(a => a.href))) links.add(h); } catch (e) { console.log('fail', u, e.message); } }
const want = [...links].filter(h => /\.(xml|xsd|pdf|xls|xlsx|csv|doc|docx|zip)(\?|$)/i.test(h) || /manifest|asycuda|xml|declar|sad|code/i.test(h));
console.log('LINKS', want.join('\n'));
for (const h of want.filter(h => /\.(xml|xsd|pdf|xls|xlsx|csv|doc|docx|zip)(\?|$)/i.test(h)).slice(0, 40)) { try { const r = await fetch(h); if (!r.ok) continue; const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 15e6) continue; fs.writeFileSync('data/skn/' + decodeURIComponent(h.split('/').pop().split('?')[0]).replace(/[^\w.-]/g, '_'), buf); console.log('FILE', buf.length, h); } catch (e) {} }
await b.close();
