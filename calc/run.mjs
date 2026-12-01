// Run SVG Customs' general calculator with the UAT paint item, auto and manual insurance, and save the results.
import fs from 'fs';
const base = 'https://customs.gov.vc/';
const s = await (await fetch(base + 'tariff-search.php?q=32091010')).json(); console.log('search', JSON.stringify(s).slice(0, 300));
const code = (s[0] || {}).code || '32091010';
const strip = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#36;/g, ' ').replace(/\s+/g, ' ');
const cases = [
  { name: 'auto, freight 127.23', 'good-value': '654.50', shipping: '127.23', insurance2: 'Auto', insurance: '' },
  { name: 'manual 8.90', 'good-value': '654.50', shipping: '127.23', insurance2: 'Manual', insurance: '8.90' },
  { name: 'auto, no freight', 'good-value': '654.50', shipping: '', insurance2: 'Auto', insurance: '' },
];
const out = {};
for (const c of cases) {
  const body = new URLSearchParams({ submit_cif: '', category: code, tariff_selected: code, 'good-value': c['good-value'], qty: '34', currency: 'USD', shipping: c.shipping, insurance: c.insurance || (c.insurance2 === 'Auto' ? (((+c['good-value']) + (+c.shipping || 0)) * 0.01).toFixed(2) : ''), insurance2: c.insurance2 });
  const r = await fetch(base + 'general-calculator.php', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  const h = await r.text(); fs.writeFileSync('data/calc/post-' + c.insurance2 + (c.shipping ? '' : '-nofreight') + '.html', h); const t = strip(h);
  const hits = [...t.matchAll(/(Insurance|C\.?I\.?F|Import Duty|Duty|CSC|Customs Service|VAT|Excise|Total)[^0-9]{0,40}[\d,]+\.\d{2}/gi)].map(m => m[0]); out[c.name] = hits; console.log('=== ' + c.name, r.status, hits.slice(0, 30).join(' | '));
}
fs.writeFileSync('data/calc/results.json', JSON.stringify({ code, out }, null, 2));
