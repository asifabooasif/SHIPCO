/* FACTORY AGENT PRO - TOOLS (v105)
   The AI model never sees your whole database. It asks these tools, one question at a time, and each tool answers from your own books
   with small, exact results (amounts in rupees). Read-only tools answer questions; the only "write" tool prepares an expense form
   that a person reviews and posts. Tools follow the person's profile: hidden menu sections and view-only roles are respected. */
(E => {
  'use strict';
  const SN = E.sentinel, PRO = SN && SN.pro, BR = SN && SN.brain; if (!SN || !PRO || !BR || E.agent) return;
  const AG = E.agent = { tools: {}, order: [] };
  const R = c => { try { return E.fid ? E.rows(c) : []; } catch (e) { return []; } };
  const rs = c => Math.round(c || 0) / 100, today = () => E.today(), sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const diff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  const party = id => R('parties').find(p => p.id === id) || {}, pn = id => party(id).name || '';
  const clip = (s, n = 140) => String(s == null ? '' : s).slice(0, n);
  const lc = s => String(s || '').toLowerCase();
  const D = { type: 'string', description: 'Date as YYYY-MM-DD' };
  const liq = () => R('coa').filter(a => a.bank || a.code === '1010' || a.code === '1000');
  const typeOf = c => (E.acct(c) || {}).type;
  const GROUP_OF = { invoices: 'Sales', receipts: 'Sales', deliveries: 'Sales', purchases: 'Purchases & Stock', payments: 'Purchases & Stock', expenses: 'Accounting', cheques: 'Accounting', jobs: 'Production' };
  const hidden = g => !!(g && E.hiddenGroups && E.hiddenGroups().includes(g));

  /* register a tool: name, what it is for (the model reads this), JSON-schema parameters, section it belongs to, the function */
  const tool = (name, description, props, grp, fn, req) => { AG.tools[name] = { name, description, grp, parameters: { type: 'object', properties: props, required: req || [] }, fn }; AG.order.push(name); };
  /* tools this person may use right now */
  AG.available = () => AG.order.map(n => AG.tools[n]).filter(t => !hidden(t.grp) && !(t.write && E.role === 'viewer'));
  AG.exec = async (name, args) => {
    const t = AG.tools[name]; if (!t) return { error: 'Unknown tool ' + name };
    if (hidden(t.grp)) return { error: 'This person\'s profile cannot see ' + t.grp + ' information.' };
    if (t.write && E.role === 'viewer') return { error: 'View-only people cannot prepare entries.' };
    if (!E.fid) return { error: 'No factory is open.' };
    try { return await t.fn(args && typeof args === 'object' ? args : {}); } catch (e) { return { error: String(e && e.message || e).slice(0, 200) }; }
  };
  const findAcct = q => { const s = lc(q).trim(), all = R('coa'); return all.find(a => a.code === s) || all.find(a => lc(a.name) === s) || all.find(a => lc(a.name).includes(s)) || null; };
  const natural = (type, dr, cr) => ['income', 'liability', 'equity'].includes(type) ? cr - dr : dr - cr;
  const range = a => { const t = today(); return { f: (a && a.from) || t.slice(0, 8) + '01', t: (a && a.to) || t }; };

  /* ───── overview ───── */
  tool('business_snapshot', 'Today\'s overall picture: cash and bank, money owed by customers and to suppliers, stock and work-in-progress values, this month\'s sales/expenses/profit, jobs, business health score and top alerts. Use first for broad questions like "how are we doing".', {}, '', () => {
    const t = today(), f1 = t.slice(0, 8) + '01', h = BR.health(), live = SN.live ? SN.live().slice(0, 5) : [];
    const oi = R('invoices').filter(i => !i.cancelled && i.total - i.paid > 0).map(i => ({ out: i.total - i.paid, late: addDays(i.date, party(i.partyId).days || 30) < t }));
    const op = R('purchases').filter(i => !i.cancelled && i.total - i.paid > 0).map(i => ({ out: i.total - i.paid, late: addDays(i.date, party(i.partyId).days || 30) < t }));
    const pl = hidden('Accounting') ? {} : AG.tools.profit_and_loss.fn({ from: f1, to: t }), open = R('jobs').filter(j => !['Completed', 'Cancelled'].includes(j.status));
    const o = { date: t };
    if (!hidden('Accounting')) { o.cash_and_bank = { total: rs(sum(liq(), a => E.bal(a.code))), accounts: liq().map(a => ({ name: a.name, balance: rs(E.bal(a.code)) })) }; o.stock_values = { raw_materials: rs(E.bal('1300')), work_in_progress: rs(E.bal('1310')), finished_goods: rs(E.bal('1320')) }; o.this_month = { from: f1, sales: pl.total_income, expenses: pl.total_expenses, profit: pl.net_profit }; }
    if (!hidden('Sales')) o.customers_owe = { total: rs(sum(oi, x => x.out)), overdue: rs(sum(oi.filter(x => x.late), x => x.out)), invoices: oi.length };
    if (!hidden('Purchases & Stock')) o.we_owe_suppliers = { total: rs(sum(op, x => x.out)), overdue: rs(sum(op.filter(x => x.late), x => x.out)), bills: op.length };
    if (!hidden('Production')) o.jobs = { open: open.length, past_due: open.filter(j => j.due && j.due < t).length };
    o.health = hidden('Accounting') ? { score: h.score, grade: h.grade } : { score: h.score, grade: h.grade, weakest: h.parts.slice().sort((a, b) => a.s - b.s).slice(0, 2).map(p => p.label + ' ' + p.s + '/100: ' + p.d) };
    o.alerts = live.map(x => ({ severity: x.sev, title: clip(x.title, 160) })); return o;
  });
  tool('profit_and_loss', 'Profit and loss from the ledger for a date range (default: this month so far): income accounts, expense accounts, totals and net profit.', { from: D, to: D }, 'Accounting', a => {
    const { f, t } = range(a), m = {}; R('journalEntries').forEach(j => { if (j.date < f || j.date > t) return; (j.lines || []).forEach(l => { const x = m[l.acc] || (m[l.acc] = { dr: 0, cr: 0 }); x.dr += l.dr || 0; x.cr += l.cr || 0; }); });
    const pick = ty => Object.keys(m).filter(c => typeOf(c) === ty).map(c => ({ account: c + ' ' + E.acct(c).name, amount: rs(natural(ty, m[c].dr, m[c].cr)) })).filter(x => x.amount !== 0).sort((x, y) => Math.abs(y.amount) - Math.abs(x.amount));
    const inc = pick('income'), exp = pick('expense'), ti = Math.round(sum(inc, x => x.amount) * 100) / 100, te = Math.round(sum(exp, x => x.amount) * 100) / 100;
    return { from: f, to: t, income: inc.slice(0, 12), expenses: exp.slice(0, 15), total_income: ti, total_expenses: te, net_profit: Math.round((ti - te) * 100) / 100, note: 'Expenses are shown net of amounts absorbed into stock.' };
  });
  tool('cash_forecast', 'Cash forecast for the next N days from real cash plus what is due: customer invoices, supplier bills, cheques, payroll and loan instalments. Gives the lowest balance and the first day cash goes negative.', { days: { type: 'integer', description: '1-90, default 30' } }, 'Accounting', a => {
    const f = PRO.forecast(Math.max(1, Math.min(90, +a.days || 30)));
    return { starts_with: rs(f.open), ends_with: rs(f.close), lowest: { date: f.min.d, balance: rs(f.min.b) }, first_negative_day: f.firstNeg ? f.firstNeg.d : null, money_in: rs(f.inTotal), money_out: rs(f.outTotal), overdue_customer_money_not_counted: rs(f.overdueIn), biggest_events: f.ev.slice().sort((x, y) => Math.abs(y.amt) - Math.abs(x.amt)).slice(0, 8).map(e => ({ date: e.date, amount: rs(e.amt), what: clip(e.label, 90) })) };
  });
  tool('health_and_alerts', 'The business health score with its six parts, the actions that would gain the most, and everything the factory agent currently flags (unusual items, missing entries, controls failing).', {}, '', () => {
    const h = BR.health(); if (hidden('Accounting')) return { score: h.score, grade: h.grade, alerts: (SN.live ? SN.live() : []).slice(0, 10).map(x => ({ severity: x.sev, area: x.area, title: clip(x.title, 160), why: clip(x.why, 260) })) };
    return { score: h.score, grade: h.grade, parts: h.parts.map(p => ({ part: p.label, score: p.s, why: p.d })), best_gains: h.best.map(p => p.label + ' (+' + p.gain + ' points): ' + p.fix), alerts: (SN.live ? SN.live() : []).slice(0, 10).map(x => ({ severity: x.sev, area: x.area, title: clip(x.title, 160), why: clip(x.why, 260) })), unusual: BR.anomalies().slice(0, 6).map(x => clip(x.title, 160)) };
  });

  /* ───── ledger ───── */
  tool('account_ledger', 'Ledger of one account for a date range: opening balance, each entry (date, number, narration, debit, credit, running balance) and closing balance. Account may be a code (e.g. 1100) or a name (e.g. "bank", "wages").', { account: { type: 'string', description: 'Account code or part of its name' }, from: D, to: D, limit: { type: 'integer', description: 'max entries, default 25, max 60' } }, 'Accounting', a => {
    const ac = findAcct(a.account); if (!ac) return { error: 'No account matches "' + a.account + '". Try a code such as 1100 or a name such as "bank".' };
    const { f, t } = range(a), lim = Math.max(1, Math.min(60, +a.limit || 25)), ty = ac.type; let bal = 0, open = 0; const rows = [];
    R('journalEntries').slice().sort((x, y) => (x.date + x.no).localeCompare(y.date + y.no)).forEach(j => (j.lines || []).forEach(l => { if (l.acc !== ac.code) return; const v = natural(ty, l.dr || 0, l.cr || 0); if (j.date < f) { open += v; bal += v; return; } if (j.date > t) return; bal += v; rows.push({ date: j.date, no: j.no, narration: clip(j.narr, 90), debit: rs(l.dr), credit: rs(l.cr), balance: rs(bal) }); }));
    return { account: ac.code + ' ' + ac.name, type: ty, from: f, to: t, opening_balance: rs(open), entries: rows.slice(-lim), entries_in_range: rows.length, closing_balance: rs(bal), note: 'Balances are in the account\'s normal direction (assets/expenses = debit, others = credit).' };
  });
  tool('account_balance', 'Balance of one account right now (or up to a date).', { account: { type: 'string' }, asat: D }, 'Accounting', a => {
    const ac = findAcct(a.account); if (!ac) return { error: 'No account matches "' + a.account + '".' };
    let dr = 0, cr = 0; R('journalEntries').forEach(j => { if (a.asat && j.date > a.asat) return; (j.lines || []).forEach(l => { if (l.acc === ac.code) { dr += l.dr || 0; cr += l.cr || 0; } }); });
    return { account: ac.code + ' ' + ac.name, as_at: a.asat || today(), balance: rs(natural(ac.type, dr, cr)), debits: rs(dr), credits: rs(cr) };
  }, ['account']);

  /* ───── documents ───── */
  const DOCS = {
    invoices: () => R('invoices').map(x => ({ no: x.no, date: x.date, party: pn(x.partyId), amount: x.total, paid: x.paid, cancelled: x.cancelled, text: x.no + ' ' + pn(x.partyId) })),
    purchases: () => R('purchases').map(x => ({ no: x.no, date: x.date, party: pn(x.partyId), amount: x.total, paid: x.paid, cancelled: x.cancelled, text: x.no + ' ' + pn(x.partyId) + ' ' + (x.invNo || '') })),
    expenses: () => R('expenses').filter(x => x.kind === 'voucher').map(x => ({ no: x.no, date: x.date, party: x.payee || '', amount: x.amount, cancelled: x.cancelled, detail: (x.headName || x.head) + (x.narr ? ' - ' + clip(x.narr, 60) : ''), text: x.no + ' ' + (x.headName || '') + ' ' + (x.narr || '') + ' ' + (x.payee || '') })),
    receipts: () => R('receipts').map(x => ({ no: x.no, date: x.date, party: pn(x.partyId), amount: x.amount, cancelled: x.cancelled || x.reversed, detail: x.kind === 'credit' ? 'credit note / return' : 'receipt', text: x.no + ' ' + pn(x.partyId) })),
    payments: () => R('payments').map(x => ({ no: x.no, date: x.date, party: pn(x.partyId), amount: x.amount, cancelled: x.cancelled || x.reversed, text: x.no + ' ' + pn(x.partyId) })),
    deliveries: () => R('deliveries').map(x => ({ no: x.no, date: x.date, party: pn(x.partyId), amount: x.total, cancelled: x.status === 'Cancelled', detail: x.status, text: x.no + ' ' + pn(x.partyId) })),
    cheques: () => R('cheques').map(x => ({ no: x.chqNo, date: x.date, party: pn(x.partyId), amount: x.amount, detail: (x.dir === 'in' ? 'received ' : 'issued ') + x.status + (x.bank ? ' ' + x.bank : ''), text: (x.chqNo || '') + ' ' + pn(x.partyId) + ' ' + (x.bank || '') })),
    jobs: () => R('jobs').map(x => ({ no: x.no, date: x.date, party: pn(x.partyId), cancelled: x.status === 'Cancelled', detail: x.status + (x.due ? ' due ' + x.due : ''), text: x.no + ' ' + pn(x.partyId) + ' ' + x.status }))
  };
  tool('search_documents', 'Find and total documents: invoices, purchases (supplier bills), expenses, receipts, payments, deliveries, cheques or jobs. Filter by text (number, name, narration), party name, date range. Returns the count, the total amount and the newest matching rows.', { kind: { type: 'string', enum: Object.keys(DOCS), description: 'which documents' }, text: { type: 'string', description: 'part of a number, name, narration or head' }, party: { type: 'string', description: 'customer/supplier name' }, from: D, to: D, include_cancelled: { type: 'boolean' }, limit: { type: 'integer', description: 'default 15, max 40' } }, '', a => {
    const k = a.kind; if (!DOCS[k]) return { error: 'kind must be one of ' + Object.keys(DOCS).join(', ') };
    if (hidden(GROUP_OF[k])) return { error: 'This person\'s profile cannot see ' + GROUP_OF[k] + ' information.' };
    const tx = lc(a.text), pt = lc(a.party), lim = Math.max(1, Math.min(40, +a.limit || 15));
    const L = DOCS[k]().filter(x => (a.include_cancelled || !x.cancelled) && (!a.from || x.date >= a.from) && (!a.to || x.date <= a.to) && (!tx || lc(x.text).includes(tx)) && (!pt || lc(x.party).includes(pt))).sort((x, y) => (y.date || '').localeCompare(x.date || ''));
    return { kind: k, count: L.length, total_amount: rs(sum(L, x => x.amount || 0)), unpaid_total: ['invoices', 'purchases'].includes(k) ? rs(sum(L, x => (x.amount || 0) - (x.paid || 0))) : undefined, rows: L.slice(0, lim).map(x => { const r = { no: x.no, date: x.date, party: x.party || undefined, amount: rs(x.amount), detail: x.detail }; if (x.paid != null) r.outstanding = rs((x.amount || 0) - (x.paid || 0)); if (x.cancelled) r.cancelled = true; return r; }), truncated: L.length > lim };
  }, ['kind']);
  tool('party_statement', 'Everything about one customer or supplier by name: type, credit days and limit, amount outstanding and overdue, open invoices/bills, last payments, and business over the last 90 days. If several names match it returns the candidates.', { name: { type: 'string' } }, '', a => {
    const q = lc(a.name), c = R('parties').filter(p => lc(p.name).includes(q) || lc(p.code) === q);
    if (!c.length) return { error: 'No customer or supplier matches "' + a.name + '".' }; if (c.length > 1 && !c.some(p => lc(p.name) === q)) return { candidates: c.slice(0, 8).map(p => p.name + ' (' + p.type + ')') };
    const p = c.find(x => lc(x.name) === q) || c[0], t = today(), cust = p.type !== 'Supplier', docs = (cust ? R('invoices') : R('purchases')).filter(x => !x.cancelled && x.partyId === p.id), open = docs.filter(x => x.total - x.paid > 0).map(x => ({ no: x.no, date: x.date, due: addDays(x.date, p.days || 30), outstanding: rs(x.total - x.paid) })).map(x => Object.assign(x, { days_overdue: Math.max(0, diff(x.due, t)) }));
    const pay = (cust ? R('receipts').filter(r => r.kind !== 'credit' && !r.cancelled) : R('payments').filter(r => !r.cancelled)).filter(r => r.partyId === p.id).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 5).map(r => ({ no: r.no, date: r.date, amount: rs(r.amount) }));
    const f90 = addDays(t, -90);
    return { name: p.name, type: p.type, credit_days: p.days || 30, credit_limit: rs(p.limit), outstanding: rs(sum(open, x => x.outstanding * 100)), overdue: rs(sum(open.filter(x => x.days_overdue > 0), x => x.outstanding * 100)), open_documents: open.sort((x, y) => y.days_overdue - x.days_overdue).slice(0, 10), last_payments: pay, last_90_days_total: rs(sum(docs.filter(x => x.date >= f90), x => x.total)), documents_total: docs.length };
  }, ['name']);

  /* ───── production ───── */
  tool('job_status', 'Status of a job (customer order) by job number (e.g. JOB-00003 or 3) or customer name: due date, each article with target, started and released packs, cost so far (WIP) and costs tagged to the job.', { job: { type: 'string', description: 'job number or customer name; empty = all open jobs' } }, 'Production', a => {
    const q = lc(a.job).replace(/^job-?0*/, ''), jobs = R('jobs').filter(j => !a.job || lc(j.no).replace(/^job-?0*/, '') === q || lc(pn(j.partyId)).includes(lc(a.job)) || lc(j.no).includes(lc(a.job)));
    const L = (a.job ? jobs : jobs.filter(j => !['Completed', 'Cancelled'].includes(j.status))).slice(0, 8);
    if (!L.length) return a.job ? { error: 'No job matches "' + a.job + '".' } : { jobs: [], note: 'There are no open jobs right now.' };
    return { jobs: L.map(j => { const ls = R('jobLines').filter(l => l.jobId === j.id), tg = sum(ls, l => l.target || 0), rl = sum(ls, l => l.released || 0); return { no: j.no, status: j.status, customer: pn(j.partyId), due: j.due || null, days_to_due: j.due ? diff(today(), j.due) : null, packs_target: tg, packs_released: rl, percent_released: tg ? Math.round(rl / tg * 100) : 0, wip_balance: E.jobWip ? rs(E.jobWip(j.id)) : undefined, costs_tagged: E.jobPool ? rs(E.jobPool(j.id)) : undefined, articles: ls.map(l => ({ article: l.code + ' ' + clip(l.name, 40), target_packs: l.target, started_packs: l.started || 0, released_packs: l.released || 0, cost_per_pack: l.unitCost ? rs(l.unitCost) : undefined })) }; }) };
  });
  tool('stock_levels', 'Stock on hand by item (raw materials and finished goods), optionally filtered by name; for raw materials also days of cover at the recent usage rate.', { text: { type: 'string', description: 'part of an item name or code' }, category: { type: 'string', enum: ['Raw Material', 'Finished Good'] } }, 'Purchases & Stock', a => {
    const map = E.stockMap ? E.stockMap() : {}, cov = PRO.cover(), q = lc(a.text);
    const L = R('items').filter(i => i.active !== false && (!a.category || i.cat === a.category) && (!q || lc(i.name).includes(q) || lc(i.art).includes(q))).map(i => { const ks = Object.keys(map).filter(k => k.split('|')[0] === i.id), qty = sum(ks, k => map[k].qty), val = sum(ks, k => map[k].value || 0), c = cov.find(x => x.item.id === i.id); return { item: i.name + (i.art ? ' (' + i.art + ')' : ''), category: i.cat, unit: i.unit, quantity: Math.round(qty * 100) / 100, value: val ? rs(val) : undefined, days_of_cover: c && c.days != null ? Math.round(c.days) : undefined }; }).filter(x => x.quantity !== 0 || q).slice(0, 30);
    return { count: L.length, items: L };
  });

  /* ───── analysis ───── */
  tool('explain_change', 'Explain why profit, expenses, sales or cash changed: compares the period (default this month so far) with the same number of days before it and lists the accounts (and customers) that caused the change.', { metric: { type: 'string', enum: ['profit', 'expenses', 'sales', 'cash'] }, from: D, to: D }, 'Accounting', a => {
    const k = a.metric; if (!['profit', 'expenses', 'sales', 'cash'].includes(k)) return { error: 'metric must be profit, expenses, sales or cash' };
    const w = a.from ? BR.why(k, a.from, a.to || today()) : BR.why(k), j = x => Math.round(x) / 100;
    return { metric: w.label, current_period: w.S.cur, previous_period: w.S.prev, current: j(w.cur), previous: j(w.prev), change: j(w.delta), summary: w.text, drivers: w.drivers.map(d => ({ account: d.name, previous: j(d.prev), current: j(d.cur), effect_on_result: j(d.impact) })), customers: (w.customers || []).map(c => ({ customer: c.name, previous: j(c.prev), current: j(c.cur) })) };
  }, ['metric']);
  tool('top_n', 'Ranking for a period: top customers or suppliers by value, biggest expense accounts, best-selling articles, or slowest-paying customers.', { what: { type: 'string', enum: ['customers', 'suppliers', 'expenses', 'articles', 'overdue_customers'] }, from: D, to: D, n: { type: 'integer' } }, '', a => {
    const { f, t } = range(a), n = Math.max(1, Math.min(15, +a.n || 5)), w = a.what; let L = [];
    const grpG = { customers: 'Sales', articles: 'Sales', overdue_customers: 'Sales', suppliers: 'Purchases & Stock', expenses: 'Accounting' }[w]; if (!grpG) return { error: 'what must be customers, suppliers, expenses, articles or overdue_customers' }; if (hidden(grpG)) return { error: 'This person\'s profile cannot see ' + grpG + ' information.' };
    if (w === 'customers') { const m = {}; R('deliveries').filter(d => d.status !== 'Cancelled' && d.date >= f && d.date <= t).forEach(d => m[d.partyId] = (m[d.partyId] || 0) + (d.total || 0)); L = Object.entries(m).map(([id, v]) => ({ name: pn(id), amount: rs(v) })); }
    else if (w === 'suppliers') { const m = {}; R('purchases').filter(d => !d.cancelled && d.date >= f && d.date <= t).forEach(d => m[d.partyId] = (m[d.partyId] || 0) + (d.total || 0)); L = Object.entries(m).map(([id, v]) => ({ name: pn(id), amount: rs(v) })); }
    else if (w === 'articles') { const m = {}; R('deliveries').filter(d => d.status !== 'Cancelled' && d.date >= f && d.date <= t).forEach(d => (d.lines || []).forEach(l => { const o = m[l.itemId] || (m[l.itemId] = { v: 0, p: 0 }); o.v += l.amount || 0; o.p += l.pairs || 0; })); L = Object.entries(m).map(([id, o]) => ({ name: (R('items').find(i => i.id === id) || {}).name || id, amount: rs(o.v), pairs: o.p })); }
    else if (w === 'expenses') { const m = {}; R('journalEntries').forEach(j => { if (j.date < f || j.date > t) return; (j.lines || []).forEach(l => { if (typeOf(l.acc) === 'expense') m[l.acc] = (m[l.acc] || 0) + (l.dr || 0) - (l.cr || 0); }); }); L = Object.entries(m).map(([c, v]) => ({ name: c + ' ' + E.acct(c).name, amount: rs(v) })); }
    else { const m = {}; R('invoices').filter(i => !i.cancelled && i.total - i.paid > 0).forEach(i => { const due = addDays(i.date, party(i.partyId).days || 30); if (due >= t) return; const o = m[i.partyId] || (m[i.partyId] = { v: 0, d: 0 }); o.v += i.total - i.paid; o.d = Math.max(o.d, diff(due, t)); }); L = Object.entries(m).map(([id, o]) => ({ name: pn(id), amount: rs(o.v), days_overdue: o.d })); }
    return { what: w, from: f, to: t, ranking: L.sort((x, y) => w === 'overdue_customers' ? y.days_overdue - x.days_overdue : y.amount - x.amount).slice(0, n) };
  }, ['what']);

  /* ───── memory and actions ───── */
  const kMem = () => 'erp_agent_mem_' + ((E.profile && E.profile.email) || 'local') + '_' + (E.fid || '');
  AG.memory = () => { try { return JSON.parse(localStorage.getItem(kMem()) || '[]'); } catch (e) { return []; } };
  tool('remember', 'Save a short lasting note about how this person likes things done (for example "show amounts in thousands", "my main customer is Cus A"). Only when they ask you to remember something.', { note: { type: 'string' } }, '', a => { const n = clip(a.note, 200).trim(); if (!n) return { error: 'empty note' }; const m = AG.memory().filter(x => x !== n); m.push(n); try { localStorage.setItem(kMem(), JSON.stringify(m.slice(-12))); } catch (e) { } return { saved: n }; }, ['note']);

  /* the one write-style tool: it only PREPARES a form; the person reviews it and presses Post themselves */
  AG.pending = [];
  tool('prepare_expense', 'Prepare (not post) an expense voucher the person asked to record. It opens the normal Expenses form pre-filled; the person checks it and presses Post. Never claim it is posted.', { head: { type: 'string', description: 'expense account name or part of it, e.g. "tea", "electricity"' }, amount: { type: 'number', description: 'amount in rupees' }, date: D, details: { type: 'string' }, paid_from: { type: 'string', description: 'cash/bank/petty cash account name or "credit"' } }, 'Accounting', a => {
    const amount = +a.amount; if (!(amount > 0)) return { error: 'amount must be a positive number of rupees' };
    const heads = R('coa').filter(x => x.type === 'expense' && x.code !== '5291'), q = lc(a.head), hd = heads.find(x => lc(x.name) === q) || heads.filter(x => lc(x.name).includes(q) || lc(x.code) === q);
    const H1 = Array.isArray(hd) ? hd : [hd]; if (!H1[0]) return { error: 'No expense account matches "' + a.head + '". Ask the person which account.' }; if (H1.length > 1) return { error: 'Several accounts match: ' + H1.slice(0, 6).map(x => x.name).join(', ') + '. Ask which one.' };
    const d = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), head: H1[0].code, headName: H1[0].name, amount, date: a.date || today(), details: clip(a.details, 120), paid_from: clip(a.paid_from, 40) };
    AG.pending.push(d); return { prepared: true, draft_id: d.id, account: d.head + ' ' + d.headName, amount, date: d.date, note: 'A card with an "Open prefilled form" button is shown to the person. It is NOT posted until they press Post.' };
  }, ['head', 'amount']);
  AG.tools.prepare_expense.write = true;
  AG.openDraft = id => {
    const d = AG.pending.find(x => x.id === id); if (!d) return false;
    if (E.role === 'viewer') { E.toast('View-only people cannot post entries', 'error'); return false; }
    location.hash = '#/expenses'; setTimeout(() => {
      try {
        E.A.exNew(); const set = (i, v) => { const el = E.$(i); if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } };
        const dl = document.querySelector('#exh option[data-a="' + d.head + '"]'); set('ex_d', d.date); if (dl) set('ex_h', dl.value); set('ex_a', String(d.amount)); set('ex_n', d.details);
        const pm = E.$('ex_pm'), want = lc(d.paid_from); if (pm && want) { const o = [...pm.options].find(x => x.value && (lc(x.text).includes(want) || (want === 'credit' && x.value === 'ACCR'))); if (o) set('ex_pm', o.value); }
      } catch (e) { console.error('prefill', e); }
    }, 350); return true;
  };
})(window.ERP);
