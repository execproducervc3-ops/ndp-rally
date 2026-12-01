// Save SVG Customs pages that carry code lists (procedure codes, forms, exemptions, news on 4.4.0), plus any linked PDFs/XLS.
import fs from 'fs';
fs.mkdirSync('data/codes', { recursive: true });
const base = 'https://customs.gov.vc/';
const pages = ['customs-legislations', 'customs-legislation', 'legislation', 'returning-nationals', 'asycuda-world', 'e-services', 'xml-xsd-integration', 'cargo-manifest-xml-message-description', 'general-cargo', 'importation-of-goods', 'customs-procedure-codes', 'customs-forms', 'exemptions-concessions', 'customs-news-press-release-for-asycudaw-4.4.0', 'warehouse-bonded-goods', 'registration-of-importers', 'brokers-list', 'downloads'];
const files = new Set();
for (const p of pages) { try { const r = await fetch(base + p); const h = await r.text(); fs.writeFileSync(`data/codes/${p}.html`, h); console.log(p, r.status, h.length);
  for (const m of h.matchAll(/href=["']([^"']+\.(pdf|xlsx?|csv|docx?|xml|xsd))["']/gi)) files.add(new URL(m[1], base).href); } catch (e) { console.log(p, e.message); } }
files.add(base + 'downloads/general-cargo.pdf'); files.add(base + 'downloads/DRAFT-SVG-AW-XML-Manifest-Structure-Description.pdf'); for (const g of ['SAD', 'Sad', 'sad', 'SVG-AW-XML-SAD-Structure-Description', 'DRAFT-SVG-AW-XML-SAD-Structure-Description', 'DRAFT-SVG-AW-XML-Declaration-Structure-Description']) files.add(base + 'downloads/' + g + '.pdf');
for (const f of files) { try { const r = await fetch(f); if (!r.ok) { console.log('file', r.status, f); continue; } const b = Buffer.from(await r.arrayBuffer()); if (b.length > 15e6) continue; fs.writeFileSync('data/codes/' + decodeURIComponent(f.split('/').pop()).replace(/[^\w.-]/g, '_'), b); console.log('file', b.length, f); } catch (e) {} }
