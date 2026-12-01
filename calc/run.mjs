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
  const body = new URLSearchParams({ category: code, tariff_selected: code, 'good-value': c['good-value'], qty: '34', currency: 'USD', shipping: c.shipping, insurance: c.insurance, insurance2: c.insurance2 });
  const r = await fetch(base + 'general-calculator.php', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  const t = strip(await r.text()); const i = t.search(/Import Duty|Duty \(|Results|Calculation Result/i);
  out[c.name] = t.slice(Math.max(0, i - 200), i + 1500); console.log('=== ' + c.name, r.status, out[c.name].slice(0, 1200));
}
fs.writeFileSync('data/calc/results.json', JSON.stringify({ code, out }, null, 2));
