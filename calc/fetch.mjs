// Save SVG Customs' general calculator page and its scripts, to read how it works out insurance.
import fs from 'fs';
fs.mkdirSync('data/calc', { recursive: true });
const base = 'https://customs.gov.vc/';
const r = await fetch(base + 'general-calculator.php'); const html = await r.text();
fs.writeFileSync('data/calc/general-calculator.html', html); console.log('page', r.status, html.length);
const srcs = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map(m => m[1]).filter(s => !/googletag|gtag|analytics|jquery\.min|bootstrap/i.test(s));
for (const s of srcs) { try { const u = new URL(s, base).href; const t = await (await fetch(u)).text(); fs.writeFileSync('data/calc/' + u.split('/').pop().split('?')[0], t); console.log('script', u, t.length); } catch (e) { console.log('fail', s, e.message); } }
const links = [...html.matchAll(/href=["']([^"']*(insurance|calculat)[^"']*)["']/gi)].map(m => m[1]);
for (const l of [...new Set(links)]) { try { const u = new URL(l, base).href; const t = await (await fetch(u)).text(); fs.writeFileSync('data/calc/link-' + u.split('/').pop().split('?')[0].replace(/[^\w.-]/g, '_') + '.html', t); console.log('link', u, t.length); } catch (e) {} }
