// Live check: remembered lines keep their facts, can be listed and forgotten; checks can be noted.
const BASE = 'https://askvincy.com/.netlify/functions/greenlane', H = { 'Content-Type': 'application/json', 'x-gl-pass': process.env.GL_PASS };
const call = async (a, b) => (await fetch(`${BASE}?action=${a}`, { method: 'POST', headers: H, body: JSON.stringify(b) })).json();
const desc = 'ZZ test item memory check ' + Date.now();
let fails = 0; const ok = (name, cond, extra = "") => { if (!cond) fails++; console.log(cond ? "PASS" : "FAIL", name, extra); };
process.on("beforeExit", () => { if (fails) process.exitCode = 1; });
console.log('decide', JSON.stringify(await call('decide', { description: desc, code: '27030000000', source: 'broker', answers: [{ q: 'Fertilizer added?', a: 'No' }] })));
await new Promise(r => setTimeout(r, 70000)); // the store can take up to a minute to show a new write everywhere
const A = (await call('classifyA', { items: [{ description: desc }] })).lines[0];
ok('remembered line comes back', A && A.final && A.final.code === '27030000000');
ok('with the facts it was confirmed on', A && A.final && (A.final.confirmedOn || [])[0]?.a === 'No', JSON.stringify(A && A.final && A.final.confirmedOn));
const F = (await call('classifyA', { items: [{ description: desc, fresh: true }] })).lines[0];
ok('Suggest again skips memory', F && F.stageA && !F.final, F && F.stageA && F.stageA.hs6);
const L = await call('memList', {}); const row = (L.rows || []).find(r => r.description === desc);
ok('listed on Entries page', !!row, `${(L.rows || []).length} remembered`);
if (row) { await call('forget', { key: row.key }); await new Promise(r => setTimeout(r, 70000)); const L2 = await call('memList', {}); ok('forgotten', !(L2.rows || []).some(r => r.description === desc)); }
const draft = { invoice: { number: 'T1', date: '2026-11-20', currency: 'USD', incoterm: 'CIF', seller: { name: 'S', country: 'US' }, buyer: { name: 'B' }, lines: [{ description: 'x', quantity: 1, unit_price: 10, amount: 10 }], charges: {} }, transport: {}, items: [{ code: '27030000000', source: 'broker', confidence: 1 }], exchangeRate: 2.717 };
const P1 = await call('prepare', { draft: { ...draft, invoice: { ...draft.invoice, incoterm: 'FOB' } } });
const ins = (P1.checks || []).find(c => c.id === 'insurance');
ok('insurance check offers a fix and Leave to Customs', ins && ins.fix && ins.ack === 'Leave to Customs', JSON.stringify(ins));
const fr = (P1.checks || []).find(c => /freight/.test(c.msg) && c.level === 'stop'); ok('freight stop offers a figure box', fr && fr.fix);
const P2 = await call('prepare', { draft: { ...draft, invoice: { ...draft.invoice, incoterm: 'FOB' }, acks: { insurance: true } } });
const ins2 = (P2.checks || []).find(c => c.id === 'insurance'); ok('noted check turns green', ins2 && ins2.level === 'ok' && ins2.undo, ins2 && ins2.msg);
