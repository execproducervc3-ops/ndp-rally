// Live check: the classifier's questions can be answered, and the answers change the line when they should.
import fs from 'fs';
const BASE = 'https://askvincy.com/.netlify/functions/greenlane', H = { 'Content-Type': 'application/json', 'x-gl-pass': process.env.GL_PASS };
const call = async (a, b) => { const t0 = Date.now(); const r = await fetch(`${BASE}?action=${a}`, { method: 'POST', headers: H, body: JSON.stringify(b) }); const j = await r.json(); return { ...j, ms: Date.now() - t0, status: r.status }; };
const base = { description: 'Potting mix, peat based, 40 qt bag', origin: 'US', unit: 'bag', quantity: 40, unit_price: 12.5 };
const run = async (item) => { const A = await call('classifyA', { items: [item] }); const a = A.lines && A.lines[0]; if (!a || !a.stageA) return { A };
  const B = await call('classifyB', { items: [{ ...item, stageA: a.stageA }] }); return { hs6: a.stageA.hs6, msA: A.ms, msB: B.ms, ...(B.lines ? B.lines[0] : B) }; };
const out = {};
out.noAnswers = await run(base);
out.withFertilizer = await run({ ...base, answers: [{ q: 'What is the peat percentage?', a: 'About 60% peat, rest perlite and bark' }, { q: 'Is any fertilizer included?', a: 'Yes, slow-release NPK fertilizer added' }, { q: 'Does it contain added soil?', a: 'No' }] });
out.purePeat = await run({ ...base, answers: [{ q: 'What is the peat percentage?', a: '95% sphagnum peat, small amount of lime only' }, { q: 'Is any fertilizer included?', a: 'No' }, { q: 'Does it contain added soil?', a: 'No' }] });
out.another1 = await run({ ...base, exclude: ['27030000000'] });
out.another2 = await run({ ...base, exclude: ['27030000000', out.another1.code].filter(Boolean) });
// five-line shipment in one classify call (was timing out)
const five = ['Feathered headpiece, ostrich and pheasant plumes', 'Sequin fabric, polyester, 1.2 m wide', 'Rhinestone costume jewellery, glass stones on base metal', 'Wire frame for carnival backpiece, steel', 'Woven trimming braid, polyester'].map(d => ({ description: d, origin: 'CN', unit: 'pc', quantity: 10, unit_price: 20 }));
const F = await call('classifyA', { items: five }); out.fiveLines = { status: F.status, ms: F.ms, err: F.err || F.error, hs6: (F.lines || []).map(l => l && l.stageA && l.stageA.hs6) };
for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify({ code: v.code, hs6: v.hs6, conf: v.confidence, q: v.questions, ms: [v.msA, v.msB, v.ms], err: v.err || v.error }));
fs.mkdirSync('results', { recursive: true }); fs.writeFileSync('results/greenlane-answers.json', JSON.stringify(out, null, 2));
