// Click every download button on St Kitts & Nevis Customs' manifest XML page and save the files.
import fs from 'fs'; import { chromium } from 'playwright';
fs.mkdirSync('data/skn', { recursive: true });
const b = await chromium.launch(); const ctx = await b.newContext({ acceptDownloads: true }); const p = await ctx.newPage();
const seen = []; p.on('request', r => { const u = r.url(); if (/\.(xml|xsd|pdf)(\?|$)|download|file|storage/i.test(u)) seen.push(u); });
await p.goto('https://skncustoms.com/asycuda-world/manifest-xml', { waitUntil: 'networkidle', timeout: 60000 }); await p.waitForTimeout(3000);
const btns = await p.locator('text=download').all(); console.log('buttons', btns.length);
for (let i = 0; i < btns.length; i++) {
  try { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), btns[i].click()]); const name = `${i}-${dl.suggestedFilename()}`; await dl.saveAs('data/skn/' + name); console.log('FILE', name, dl.url()); }
  catch (e) { const pg = ctx.pages(); console.log('no download for', i, e.message.slice(0, 80), pg.length > 1 ? pg[pg.length - 1].url() : ''); if (pg.length > 1) { const u = pg[pg.length - 1].url(); try { const r = await fetch(u); fs.writeFileSync(`data/skn/${i}-` + decodeURIComponent(u.split('/').pop().split('?')[0]).replace(/[^\w.-]/g, '_'), Buffer.from(await r.arrayBuffer())); console.log('FILE(tab)', u); } catch (e2) {} await pg[pg.length - 1].close(); } }
}
console.log('REQUESTS', [...new Set(seen)].join('\n'));
await b.close();
