/* SENTINEL BRAIN (v104) - the intelligence layer of the factory agent. Plugs into Sentinel + Sentinel Pro without changing them.
   1. Business Health Score   0-100 from six parts (cash, collections, profit, stock, books, jobs) with the reason for each and the fix that gains most.
   2. Anomaly detection       unusual expense amounts, supplier price spikes, cheaper supplier available, job cost drift, loss-making or thin-margin
                              articles, heavy discounts. Each is a Sentinel task: what is wrong, why it matters, what to do.
   3. "Why?" explainer        why profit / expenses / sales changed and where cash went: month-to-date against the same days of last month,
                              broken down to the accounts and customers that caused it.
   4. Smart Ask               understands periods (yesterday, last week, in October, last 30 days), names (customers, suppliers, articles), comparisons
                              ("compare this month with last month"), top-N, follow-ups ("and last month?", "what about Sunil?"), weekly summary, advice.
   5. Business Health screen  Overview > Business Health, and a health card at the top of the Daily Briefing.
   Every number comes from your own books. It never posts anything; it explains, ranks by money impact and opens the right screen. */
(E => {
  'use strict';
  const SN = E.sentinel, PRO = SN && SN.pro; if (!SN || !PRO || SN.brain) return;
  const BR = SN.brain = { ctx: {} };
  const R = c => { try { return E.fid ? E.rows(c) : []; } catch (e) { return []; } };
  const H = x => E.esc(String(x == null ? '' : x)), money = n => E.m(Math.round(n)), today = () => E.today();
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0), clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const diff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  const mStart = d => d.slice(0, 8) + '01';
  const mEnd = d => { const x = new Date(mStart(d) + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(0); return x.toISOString().slice(0, 10); };
  const party = id => R('parties').find(p => p.id === id) || {}, item = id => R('items').find(i => i.id === id) || {};
  const jes = () => R('journalEntries'), liq = () => R('coa').filter(a => a.bank || a.code === '1010' || a.code === '1000').map(a => a.code);
  const pct = (a, b) => b ? Math.round((a - b) / Math.abs(b) * 100) : null;
  const arrow = (a, b) => { const p = pct(a, b); return p == null ? '' : (p >= 0 ? '▲ ' : '▼ ') + Math.abs(p) + '%'; };
  const act = (label, route) => ({ label, route });

  /* ───────── ledger facts ───────── */
  const byAcct = (f, t) => { const m = {}; jes().forEach(j => { if (j.date < f || j.date > t) return; (j.lines || []).forEach(l => { const a = m[l.acc] || (m[l.acc] = { dr: 0, cr: 0 }); a.dr += l.dr || 0; a.cr += l.cr || 0; }); }); return m; };
  const nameOf = c => (E.acct(c) || {}).name || c, typeOf = c => (E.acct(c) || {}).type;
  const typeTot = (m, ty) => sum(Object.keys(m).filter(c => typeOf(c) === ty), c => ty === 'income' ? m[c].cr - m[c].dr : m[c].dr - m[c].cr);
  const profit = (f, t) => { const m = byAcct(f, t); return typeTot(m, 'income') - typeTot(m, 'expense'); };

  /* ───────── 1. HEALTH SCORE ───────── */
  const openInv = () => R('invoices').filter(i => !i.cancelled && i.total - i.paid > 0).map(i => ({ i, out: i.total - i.paid, due: addDays(i.date, party(i.partyId).days || 30) }));
  BR.health = () => {
    const t = today(), f = PRO.forecast(30), P = [];
    /* cash */
    const daily = Math.max(1, f.outTotal / 30), cushion = f.min.b / daily;
    let s1 = f.firstNeg ? clamp(diff(t, f.firstNeg.d) * 5, 0, 40) : clamp(50 + cushion * 2, 50, 100);
    P.push({ k: 'cash', label: 'Cash & liquidity', w: 25, s: s1, route: 'briefing', d: f.firstNeg ? 'Cash runs short on ' + f.firstNeg.d + ' (lowest ' + money(f.min.b) + ').' : 'Lowest balance in 30 days ' + money(f.min.b) + ' - about ' + Math.max(0, Math.round(cushion)) + ' days of payments covered.', fix: 'Collect overdue invoices and time supplier payments after customer receipts.' });
    /* collections */
    const oi = openInv(), out = sum(oi, x => x.out), late = sum(oi.filter(x => x.due < t), x => x.out);
    P.push({ k: 'coll', label: 'Collections', w: 20, s: out ? clamp(100 - late / out * 120) : 100, route: 'sales', d: out ? money(late) + ' of ' + money(out) + ' owed by customers is overdue.' : 'No money outstanding from customers.', fix: 'Call the customers with overdue invoices; ask for dates and record cheques.' });
    /* profit */
    let f1 = mStart(t), e1 = t, inc = typeTot(byAcct(f1, e1), 'income'), per = 'this month';
    if (inc <= 0) { e1 = addDays(f1, -1); f1 = mStart(e1); inc = typeTot(byAcct(f1, e1), 'income'); per = 'last month'; }
    const ex = typeTot(byAcct(f1, e1), 'expense'), margin = inc > 0 ? (inc - ex) / inc : null;
    P.push({ k: 'prof', label: 'Profitability', w: 20, s: margin == null ? 60 : clamp(50 + margin * 333), route: 'bizhealth', d: margin == null ? 'No sales yet to judge margin.' : 'Net margin ' + Math.round(margin * 100) + '% ' + per + ' (profit ' + money(inc - ex) + ' on sales ' + money(inc) + ').', fix: 'See "Why did profit change" below; reprice thin-margin articles and cut the fastest-growing expenses.' });
    /* stock */
    const cov = PRO.cover(), low = cov.filter(x => x.days != null && x.days < 7), map = E.stockMap ? E.stockMap() : {}, neg = Object.keys(map).filter(k => map[k].qty < -0.0001).length;
    P.push({ k: 'stock', label: 'Stock cover', w: 10, s: clamp(100 - low.length * 12 - neg * 25), route: 'matledger', d: low.length || neg ? [low.length ? plural(low.length, 'material') + ' with under 7 days left (' + low.slice(0, 3).map(x => x.item.name).join(', ') + ')' : '', neg ? plural(neg, 'item') + ' with negative stock' : ''].filter(Boolean).join('; ') + '.' : 'Every raw material has at least a week of cover.', fix: 'Order the short materials now and correct negative stock with a stock take.' });
    /* books */
    const ck = (E.healthChecks ? E.healthChecks() : []).filter(c => !c[0] && !/cash|overdrawn/i.test(c[1] || '')), dup = PRO.dupes();
    P.push({ k: 'books', label: 'Books integrity', w: 15, s: clamp(100 - ck.length * 25 - dup.length * 6), route: 'health', d: ck.length || dup.length ? [ck.length ? plural(ck.length, 'Health Check control') + ' failing' : '', dup.length ? plural(dup.length, 'possible duplicate') : ''].filter(Boolean).join('; ') + '.' : 'All controls pass and no duplicates found.', fix: 'Open the Health Check and clear each red control; review the duplicate list.' });
    /* jobs */
    const open = R('jobs').filter(j => !['Completed', 'Cancelled'].includes(j.status)), lateJ = open.filter(j => j.due && j.due < t);
    P.push({ k: 'jobs', label: 'Jobs on time', w: 10, s: open.length ? clamp(100 - lateJ.length / open.length * 100) : 100, route: 'jobs', d: open.length ? (lateJ.length ? plural(lateJ.length, 'job') + ' past due of ' + open.length + ' open.' : 'All ' + open.length + ' open jobs are within their due dates.') : 'No open jobs.', fix: 'Release finished pairs and agree new dates with the customers of late jobs.' });
    const total = Math.round(sum(P, p => p.s * p.w) / sum(P, p => p.w)), grade = total >= 85 ? ['A', 'Excellent'] : total >= 70 ? ['B', 'Good'] : total >= 55 ? ['C', 'Fair'] : total >= 40 ? ['D', 'Weak'] : ['E', 'Critical'];
    P.forEach(p => { p.s = Math.round(p.s); p.gain = Math.round(p.w * (100 - p.s) / 100 * 10) / 10; });
    return { score: total, grade: grade[0], word: grade[1], parts: P, best: P.filter(p => p.gain >= 1).sort((a, b) => b.gain - a.gain).slice(0, 3) };
  };
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  /* ───────── 2. ANOMALIES ───────── */
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length, sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
  BR.anomalies = () => {
    const t = today(), out = [], recent = addDays(t, -30);
    /* unusual expense amount for its own account */
    const ex = R('expenses').filter(x => x.kind === 'voucher' && !x.cancelled), byHead = {};
    ex.forEach(x => (byHead[x.head] = byHead[x.head] || []).push(x));
    Object.keys(byHead).forEach(h => byHead[h].filter(x => x.date >= recent).forEach(x => {
      const prev = byHead[h].filter(y => y.id !== x.id && y.date < x.date && y.date >= addDays(x.date, -180)).map(y => y.amount); if (prev.length < 5) return;
      const m = mean(prev), s = sd(prev), z = s > 0 ? (x.amount - m) / s : (x.amount > m * 3 ? 99 : 0);
      if (z >= 3 && x.amount >= m * 2 && x.amount >= 100000) out.push({ id: 'br:exp:' + x.id, sev: x.amount >= m * 5 ? 'warn' : 'info', pr: 66, icon: '🔎', area: 'Unusual spending', title: (x.headName || x.head) + ' ' + money(x.amount) + ' on ' + x.date + ' is far above normal (' + money(m) + ' average)', why: 'The last ' + prev.length + ' entries on this account averaged ' + money(m) + '. This one is ' + (m ? (x.amount / m).toFixed(1) : '-') + ' times that. It may be correct (a repair, an annual bill) or a wrong amount, a duplicate or a mis-posted entry.', steps: ['Open the voucher ' + x.no + ' and check the amount against the bill.', 'If it is a typing mistake, cancel and re-enter it. If it is genuine, add a clear narration so it is understood later.'], act: act('Open Expenses', 'expenses'), money: x.amount - m });
    }));
    /* supplier price spike and cheaper supplier */
    const lines = []; R('purchases').filter(p => !p.cancelled).forEach(p => (p.lines || []).forEach(l => l.rate > 0 && lines.push({ p, l, d: p.date })));
    lines.filter(x => x.d >= recent).forEach(x => {
      const prev = lines.filter(y => y.l.itemId === x.l.itemId && y.d < x.d && y.d >= addDays(x.d, -365)).map(y => y.l.rate); if (prev.length < 2) return;
      const m = mean(prev), up = (x.l.rate - m) / m; if (up >= 0.15) out.push({ id: 'br:price:' + x.p.no + ':' + x.l.itemId, sev: up >= 0.3 ? 'warn' : 'info', pr: 64, icon: '📈', area: 'Buying prices', title: (x.l.code || item(x.l.itemId).name) + ' bought at ' + money(x.l.rate) + ', ' + Math.round(up * 100) + '% above the usual ' + money(m), why: 'Bill ' + x.p.no + ' from ' + (party(x.p.partyId).name || 'a supplier') + ' costs about ' + money((x.l.rate - m) * x.l.qty) + ' more than at the average of your last ' + prev.length + ' purchases. Higher material cost lowers every job that uses it.', steps: ['Ask the supplier why the price rose and whether it was agreed.', 'Get a quote from a second supplier before the next order.'], act: act('Open Purchases', 'purchases'), money: (x.l.rate - m) * x.l.qty });
    });
    const items = {}; lines.filter(x => x.d >= addDays(t, -90)).forEach(x => { const k = x.l.itemId; (items[k] = items[k] || {}); const s = x.p.partyId; (items[k][s] = items[k][s] || []).push(x.l.rate); });
    Object.keys(items).forEach(k => { const S = Object.keys(items[k]).map(s => ({ s, avg: mean(items[k][s]) })).sort((a, b) => a.avg - b.avg); if (S.length >= 2 && S[S.length - 1].avg >= S[0].avg * 1.15) out.push({ id: 'br:supp:' + k, sev: 'info', pr: 40, icon: '💡', area: 'Buying prices', title: (item(k).name || 'An item') + ': ' + (party(S[0].s).name || 'one supplier') + ' is ' + Math.round((S[S.length - 1].avg / S[0].avg - 1) * 100) + '% cheaper than ' + (party(S[S.length - 1].s).name || 'another'), why: 'Over the last 90 days you paid ' + money(S[0].avg) + ' to one supplier and ' + money(S[S.length - 1].avg) + ' to another for the same item.', steps: ['Check quality and delivery time are equal, then move more orders to the cheaper supplier.'], act: act('Open Purchases', 'purchases') }); });
    /* job cost drift and thin margins (completed jobs) */
    const done = R('jobs').filter(j => j.status === 'Completed').sort((a, b) => (a.completedAt || a.date || '').localeCompare(b.completedAt || b.date || ''));
    const ji = {}; done.forEach(j => R('jobLines').filter(l => l.jobId === j.id && l.unitCost > 0).forEach(l => (ji[l.itemId] = ji[l.itemId] || []).push({ j, l })));
    Object.keys(ji).forEach(k => {
      const H2 = ji[k], last = H2[H2.length - 1], it = item(k), selling = (() => { const rs = []; R('deliveries').filter(d => d.status !== 'Cancelled').forEach(d => (d.lines || []).forEach(l => l.itemId === k && l.qty > 0 && l.amount > 0 && rs.push(l.amount / l.qty))); return rs.length ? mean(rs) : (it.price || 0); })();
      if (H2.length >= 2) { const prev = mean(H2.slice(0, -1).map(x => x.l.unitCost)), up = (last.l.unitCost - prev) / prev; if (up >= 0.1) out.push({ id: 'br:drift:' + k + ':' + last.j.id, sev: up >= 0.2 ? 'warn' : 'info', pr: 62, icon: '🧮', area: 'Job costing', title: (it.name || 'Article') + ' now costs ' + money(last.l.unitCost) + ' a pack, ' + Math.round(up * 100) + '% above earlier jobs (' + money(prev) + ')', why: 'Job ' + last.j.no + ' finished at a higher cost per pack than the average of ' + (H2.length - 1) + ' earlier job(s). Check materials used, wages and the overhead share on that job.', steps: ['Open the job cost sheet and compare materials, wages and overhead with an earlier job.', 'If the cost is real, review the selling price.'], act: act('Open Jobs', 'jobs'), money: (last.l.unitCost - prev) * (last.l.target || 1) }); }
      if (selling > 0) { const mg = (selling - last.l.unitCost) / selling; if (mg < 0.1) out.push({ id: 'br:margin:' + k, sev: mg < 0 ? 'critical' : 'warn', pr: mg < 0 ? 95 : 68, icon: mg < 0 ? '🛑' : '⚠️', area: 'Pricing', title: (it.name || 'Article') + (mg < 0 ? ' sells below cost' : ' has a thin margin of ' + Math.round(mg * 100) + '%') + ' (cost ' + money(last.l.unitCost) + ', price ' + money(selling) + ' a pack)', why: 'Cost comes from the latest finished job; the price is your average selling rate per pack. ' + (mg < 0 ? 'Every pack sold loses ' + money(last.l.unitCost - selling) + '.' : 'There is little room for returns, discounts or cost increases.'), steps: ['Raise the price for new orders or lower the cost (material waste, piece rates).', 'Do not accept new orders at this price without a decision.'], act: act('Open Items', 'items'), money: Math.max(0, last.l.unitCost - selling) });
      }
    });
    /* heavy discount */
    R('invoices').filter(i => !i.cancelled && i.date >= recent && i.gross > 0 && i.disc / i.gross >= 0.1).forEach(i => out.push({ id: 'br:disc:' + i.id, sev: 'info', pr: 45, icon: '🏷️', area: 'Discounts', title: 'Invoice ' + i.no + ' gave ' + Math.round(i.disc / i.gross * 100) + '% discount (' + money(i.disc) + ') to ' + (party(i.partyId).name || 'a customer'), why: 'Discounts of 10% or more come straight off profit. Check it was approved.', steps: ['Confirm the owner approved this discount.'], act: act('Open Sales', 'sales'), money: i.disc }));
    return out.sort((a, b) => (b.money || 0) - (a.money || 0));
  };
  SN.det.push({ id: 'brain', name: 'Smart anomaly watch', fn: () => BR.anomalies().map(a => { const r = Object.assign({}, a); delete r.money; return r; }) });

  /* ───────── 3. WHY ───────── */
  BR.spans = (f, t) => { const n = diff(f, t) + 1; return { cur: { f, t }, prev: { f: addDays(f, -n), t: addDays(f, -1) } }; };
  BR.why = (kind, f, t) => {
    const T = today(); if (!f) { f = mStart(T); t = T; }
    const S = BR.spans(f, t), a = byAcct(S.cur.f, S.cur.t), b = byAcct(S.prev.f, S.prev.t);
    const codes = [...new Set(Object.keys(a).concat(Object.keys(b)))], val = (m, c, ty) => m[c] ? (ty === 'income' ? m[c].cr - m[c].dr : m[c].dr - m[c].cr) : 0;
    const dr = [], res = { kind, S };
    if (kind === 'cash') {
      const L = liq(), flow = m => { const o = {}; jes().forEach(j => { if (j.date < m.f || j.date > m.t) return; const ls = j.lines || [], cash = sum(ls.filter(l => L.includes(l.acc)), l => (l.dr || 0) - (l.cr || 0)); if (!cash) return; const oth = ls.filter(l => !L.includes(l.acc)); const tot = sum(oth, l => Math.abs((l.dr || 0) - (l.cr || 0))) || 1; oth.forEach(l => { const w = Math.abs((l.dr || 0) - (l.cr || 0)) / tot; o[l.acc] = (o[l.acc] || 0) + cash * w; }); }); return o; };
      const fa = flow(S.cur), fb = flow(S.prev); res.cur = sum(Object.values(fa), x => x); res.prev = sum(Object.values(fb), x => x);
      Object.keys(fa).forEach(c => dr.push({ name: nameOf(c), cur: fa[c], prev: fb[c] || 0, impact: fa[c] - (fb[c] || 0), in: fa[c] > 0 }));
      res.label = 'Net cash movement';
    } else {
      const ty = kind === 'sales' ? 'income' : kind === 'expenses' ? 'expense' : null;
      codes.forEach(c => { const tp = typeOf(c); if (!tp || !['income', 'expense'].includes(tp)) return; if (ty && tp !== ty) return; const cu = val(a, c, tp), pv = val(b, c, tp); if (cu === 0 && pv === 0) return; dr.push({ name: nameOf(c), cur: cu, prev: pv, impact: tp === 'income' ? cu - pv : -(cu - pv) }); });
      res.cur = kind === 'profit' ? typeTot(a, 'income') - typeTot(a, 'expense') : typeTot(a, ty); res.prev = kind === 'profit' ? typeTot(b, 'income') - typeTot(b, 'expense') : typeTot(b, ty);
      res.label = kind === 'profit' ? 'Profit' : kind === 'sales' ? 'Sales' : 'Expenses';
    }
    res.delta = res.cur - res.prev; res.drivers = dr.sort((x, y) => Math.abs(y.impact) - Math.abs(x.impact)).slice(0, 6);
    if (kind === 'sales') { const cs = (r) => { const m = {}; R('deliveries').filter(d => d.status !== 'Cancelled' && d.date >= r.f && d.date <= r.t).forEach(d => m[d.partyId] = (m[d.partyId] || 0) + (d.total || 0)); return m; }, ca = cs(S.cur), cb = cs(S.prev); res.customers = [...new Set(Object.keys(ca).concat(Object.keys(cb)))].map(id => ({ name: party(id).name || 'Customer', cur: ca[id] || 0, prev: cb[id] || 0, impact: (ca[id] || 0) - (cb[id] || 0) })).sort((x, y) => Math.abs(y.impact) - Math.abs(x.impact)).slice(0, 4); }
    const dirW = kind === 'expenses' ? (res.delta > 0 ? 'rose' : 'fell') : (res.delta >= 0 ? 'rose' : 'fell'), same = Math.abs(pct(res.cur, res.prev) || 0) < 2;
    res.text = same ? res.label + ' is about the same as the earlier period (' + money(res.cur) + ' against ' + money(res.prev) + ').' : res.label + ' ' + dirW + ' by ' + money(Math.abs(res.delta)) + ' (' + money(res.prev) + ' → ' + money(res.cur) + ') compared with ' + S.prev.f + ' to ' + S.prev.t + '. ' + (res.drivers.length ? 'Biggest reasons: ' + res.drivers.slice(0, 3).map(d => d.name + ' ' + (d.impact >= 0 ? '+' : '-') + money(Math.abs(d.impact))).join('; ') + '.' : '');
    return res;
  };

  /* ───────── 4. ADVICE (ranked by estimated money) ───────── */
  BR.advice = () => {
    const L = [], t = today(), oi = openInv().filter(x => x.due < t), late = sum(oi, x => x.out);
    if (late > 0) L.push({ money: late, icon: '💰', text: 'Collect ' + money(late) + ' of overdue invoices (' + plural(oi.length, 'invoice') + '). This is cash you have already earned.', route: 'sales' });
    BR.anomalies().filter(a => a.money > 0 && /^br:(margin|price|drift)/.test(a.id)).slice(0, 4).forEach(a => L.push({ money: a.money, icon: a.icon, text: a.title + ' - worth about ' + money(a.money) + '.', route: a.act.route }));
    const w = BR.why('expenses'); w.drivers.filter(d => d.impact < 0 && -d.impact > 0).sort((x, y) => x.impact - y.impact).slice(0, 2).forEach(d => L.push({ money: -d.impact, icon: '✂️', text: d.name + ' grew by ' + money(-d.impact) + ' against the same days last month. Check whether it is needed.', route: 'expenses' }));
    return L.sort((a, b) => b.money - a.money);
  };

  /* ───────── 5. SMART ASK ───────── */
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  BR.period = t => {
    const T = today(), y = addDays(T, -1), dow = (new Date(T + 'T00:00:00Z').getUTCDay() + 6) % 7, wk = addDays(T, -dow);
    let m;
    if (/\byesterday\b/.test(t)) return { f: y, t: y, label: 'yesterday', key: 'day' };
    if (/\btoday\b/.test(t)) return { f: T, t: T, label: 'today', key: 'day' };
    if ((m = /\blast (\d+) days?\b/.exec(t))) return { f: addDays(T, -(+m[1] - 1)), t: T, label: 'the last ' + m[1] + ' days', key: 'n' };
    if (/\blast week\b/.test(t)) return { f: addDays(wk, -7), t: addDays(wk, -1), label: 'last week', key: 'week' };
    if (/\b(this|current) week\b/.test(t)) return { f: wk, t: T, label: 'this week', key: 'week' };
    if (/\blast month\b/.test(t)) { const pe = addDays(mStart(T), -1); return { f: mStart(pe), t: pe, label: 'last month', key: 'month' }; }
    if (/\b(this|current) month\b/.test(t)) return { f: mStart(T), t: T, label: 'this month', key: 'month' };
    if (/\blast year\b/.test(t)) { const yy = +T.slice(0, 4) - 1; return { f: yy + '-01-01', t: yy + '-12-31', label: String(yy), key: 'year' }; }
    if (/\b(this|current) year\b/.test(t)) return { f: T.slice(0, 4) + '-01-01', t: T, label: 'this year', key: 'year' };
    if ((m = /(\d{4}-\d{2}-\d{2})/.exec(t))) return { f: m[1], t: m[1], label: m[1], key: 'day' };
    for (let i = 0; i < 12; i++) { const full = MONTHS[i], re = new RegExp('\\b(' + (full === 'may' ? '(?:in|for|during|of) may' : full + '|' + full.slice(0, 3)) + ')\\b(?:\\s+(\\d{4}))?'); const mm = re.exec(t); if (mm) { let yy = mm[2] ? +mm[2] : +T.slice(0, 4); if (!mm[2] && i > +T.slice(5, 7) - 1) yy--; const f = yy + '-' + String(i + 1).padStart(2, '0') + '-01'; return { f, t: mEnd(f) > T ? T : mEnd(f), label: MONTHS[i][0].toUpperCase() + MONTHS[i].slice(1) + ' ' + yy, key: 'month' }; } }
    return null;
  };
  const findEntity = t => {
    const cand = []; R('parties').forEach(p => { if (p.name) cand.push({ kind: p.type === 'Supplier' ? 'supplier' : 'customer', id: p.id, name: p.name }); });
    R('items').forEach(i => { if (i.name && i.cat === 'Finished Good') cand.push({ kind: 'article', id: i.id, name: i.name, art: i.art }); else if (i.name) cand.push({ kind: 'material', id: i.id, name: i.name }); });
    const hit = cand.filter(c => { const n = c.name.toLowerCase(), words = n.split(/\W+/).filter(w => w.length > 1); return t.includes(n) || (c.art && t.includes(String(c.art).toLowerCase())) || (words.length > 1 && words.every(w => t.includes(w))); }).sort((a, b) => b.name.length - a.name.length);
    return hit[0] || null;
  };
  const METRICS = [['profit', /profit|earn|margin|loss\b/], ['wages', /wage|salar|payroll/], ['sales', /\bsales?\b|\bsold\b|revenue|turnover|dispatch/], ['purchases', /purchas|bought|\bbuy\b|bought/], ['expenses', /expense|spent|spend|\bcosts?\b/], ['receipts', /receipt|collected|received|paid us/], ['payments', /\bpaid\b|payment|we paid/], ['production', /produc|pairs made|made\b/]];
  const metricOf = t => (METRICS.find(([, re]) => re.test(t)) || [])[0] || null;
  const valueOf = (metric, f, t, ent) => {
    const inR = d => d >= f && d <= t;
    if (metric === 'sales') return ent && ent.kind === 'customer' ? sum(R('deliveries').filter(d => d.status !== 'Cancelled' && inR(d.date) && d.partyId === ent.id), d => d.total || 0) : ent && ent.kind === 'article' ? sum(R('deliveries').filter(d => d.status !== 'Cancelled' && inR(d.date)), d => sum((d.lines || []).filter(l => l.itemId === ent.id), l => l.amount || 0)) : typeTot(byAcct(f, t), 'income');
    if (metric === 'purchases') return sum(R('purchases').filter(p => !p.cancelled && inR(p.date) && (!ent || ent.kind !== 'supplier' || p.partyId === ent.id)), p => ent && ent.kind === 'material' ? sum((p.lines || []).filter(l => l.itemId === ent.id), l => l.amount || 0) : p.total || 0);
    if (metric === 'expenses') return typeTot(byAcct(f, t), 'expense');
    if (metric === 'profit') return profit(f, t);
    if (metric === 'receipts') return sum(R('receipts').filter(r => !r.cancelled && r.kind !== 'credit' && inR(r.date) && (!ent || r.partyId === ent.id)), r => r.amount || 0);
    if (metric === 'payments') return sum(R('payments').filter(r => !r.cancelled && inR(r.date) && (!ent || r.partyId === ent.id)), r => r.amount || 0);
    if (metric === 'wages') return sum(jes().filter(j => j.source === 'payroll' && inR(j.date)), j => sum((j.lines || []).filter(l => typeOf(l.acc) === 'expense'), l => (l.dr || 0) - (l.cr || 0)));
    if (metric === 'production') { const L = R('jobLines'); return Math.round(sum(R('prodLogs').filter(x => x.status !== 'cancelled' && inR(x.date)), x => { if (x.pairs != null) return x.pairs; const l = L.find(z => z.id === x.lineId); return (x.qty || 0) * (item(l && l.itemId).pack || 1); }) * 100) / 100; }
    return 0;
  };
  const UNIT = { production: v => v + ' pairs' };
  const fmt = (metric, v) => (UNIT[metric] || money)(v);
  const label = m => ({ sales: 'Sales', purchases: 'Purchases', expenses: 'Expenses', profit: 'Profit', receipts: 'Money received', payments: 'Payments made', wages: 'Wages', production: 'Production' })[m] || m;
  const rowsOf = L => L.map(x => '• ' + x).join('<br>');

  BR.ask = raw => {
    const t = String(raw || '').toLowerCase().trim(); if (!t) return null; const C = BR.ctx;
    const has = (...w) => w.some(x => t.includes(x));
    /* health, anomalies, advice, summary */
    if (/health|score|how (are|is) (we|the business|business)|rating|how are we doing/.test(t)) { const h = BR.health(); return { html: '<b>Business health: ' + h.score + '/100 (' + h.grade + ' - ' + h.word + ')</b><br>' + rowsOf(h.parts.map(p => p.label + ' ' + p.s + '/100 - ' + H(p.d))) + (h.best.length ? '<br><br><i>Biggest gains: ' + h.best.map(p => H(p.label) + ' (+' + p.gain + ' points)').join(', ') + '.</i>' : ''), actions: [act('Open Business Health', 'bizhealth')] }; }
    if (/unusual|anomal|suspicious|strange|spike|overpa|price (rise|increase|jump)|cheaper supplier|loss.?making|below cost|thin margin/.test(t)) { const a = BR.anomalies(); return { html: a.length ? '<b>' + plural(a.length, 'unusual thing') + ' found</b><br>' + rowsOf(a.slice(0, 6).map(x => x.icon + ' ' + H(x.title))) : '✅ Nothing unusual in spending, buying prices, job costs or discounts right now.', actions: [act('Open Business Health', 'bizhealth')] }; }
    if (/improve|increase profit|boost|save money|reduce cost|cut cost|make more|where (can|do) i (gain|save)/.test(t)) { const a = BR.advice(); return { html: a.length ? '<b>Best ways to gain, biggest first</b><br>' + rowsOf(a.slice(0, 5).map(x => x.icon + ' ' + H(x.text))) + '<br><span class="muted">Amounts are estimates from your own records.</span>' : 'I do not see a clear money opportunity right now. Keep collecting on time and watch costs.', actions: [act('Open Business Health', 'bizhealth')] }; }
    if (/weekly|week summary|summary of (the|this) week|this week.s summary/.test(t)) { const T = today(), dow = (new Date(T + 'T00:00:00Z').getUTCDay() + 6) % 7, wk = addDays(T, -dow), pw = addDays(wk, -7), pe = addDays(wk, -1), L = ['sales', 'expenses', 'profit', 'receipts', 'production'].map(m => label(m) + ': ' + fmt(m, valueOf(m, wk, T)) + ' (last week ' + fmt(m, valueOf(m, pw, pe)) + ')'); return { html: '<b>This week (' + wk + ' to ' + T + ')</b><br>' + rowsOf(L), actions: [act('Open Daily Briefing', 'briefing')] }; }
    /* why */
    if (/\bwhy\b|reason|explain|what (changed|happened)|how come/.test(t)) {
      const k = /cash|money in the bank|bank/.test(t) ? 'cash' : /expens|cost|spend|spent/.test(t) ? 'expenses' : /sales|revenue|sold/.test(t) ? 'sales' : /profit|loss|margin|earn/.test(t) ? 'profit' : null;
      if (k) { const p = BR.period(t); const w = p ? BR.why(k, p.f, p.t) : BR.why(k); C.metric = k; C.topic = 'why'; return { html: '<b>' + H(w.text) + '</b>' + (w.drivers.length ? '<br><br>' + rowsOf(w.drivers.map(d => H(d.name) + ': ' + money(d.prev) + ' → ' + money(d.cur) + ' (' + (d.impact >= 0 ? '+' : '-') + money(Math.abs(d.impact)) + ')')) : '') + (w.customers && w.customers.length ? '<br><br><b>Customers</b><br>' + rowsOf(w.customers.map(c => H(c.name) + ': ' + money(c.prev) + ' → ' + money(c.cur))) : ''), actions: [act('Open Business Health', 'bizhealth')] }; }
    }
    /* top N */
    let m;
    if ((m = /\b(top|best|biggest|largest|highest)\s*(\d+)?\s*(customers?|suppliers?|expenses?|articles?|products?|items?)/.exec(t)) || /slowest paying|worst payers/.test(t)) {
      if (m && !m[2] && !BR.period(t) && /customer/.test(m[3])) return null;      /* plain "top customers" stays with Sentinel Pro (it shows shares) */
      const n = +(m && m[2]) || 5, p = BR.period(t) || { f: mStart(today()), t: today(), label: 'this month' }, what = m ? m[3] : 'late';
      let L = [];
      if (/customer/.test(what)) { const mp = {}; R('deliveries').filter(d => d.status !== 'Cancelled' && d.date >= p.f && d.date <= p.t).forEach(d => mp[d.partyId] = (mp[d.partyId] || 0) + (d.total || 0)); L = Object.entries(mp).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id, v]) => H(party(id).name || 'Customer') + ': ' + money(v)); }
      else if (/supplier/.test(what)) { const mp = {}; R('purchases').filter(d => !d.cancelled && d.date >= p.f && d.date <= p.t).forEach(d => mp[d.partyId] = (mp[d.partyId] || 0) + (d.total || 0)); L = Object.entries(mp).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id, v]) => H(party(id).name || 'Supplier') + ': ' + money(v)); }
      else if (/expense/.test(what)) { const mm = byAcct(p.f, p.t); L = Object.keys(mm).filter(c => typeOf(c) === 'expense').map(c => [c, mm[c].dr - mm[c].cr]).sort((a, b) => b[1] - a[1]).slice(0, n).map(([c, v]) => H(nameOf(c)) + ': ' + money(v)); }
      else if (/article|product|item/.test(what)) { const mp = {}; R('deliveries').filter(d => d.status !== 'Cancelled' && d.date >= p.f && d.date <= p.t).forEach(d => (d.lines || []).forEach(l => mp[l.itemId] = (mp[l.itemId] || 0) + (l.amount || 0))); L = Object.entries(mp).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id, v]) => H(item(id).name || 'Article') + ': ' + money(v)); }
      else { const mp = {}, T = today(); openInv().filter(x => x.due < T).forEach(x => { const o = mp[x.i.partyId] || (mp[x.i.partyId] = { out: 0, days: 0 }); o.out += x.out; o.days = Math.max(o.days, diff(x.due, T)); }); L = Object.entries(mp).sort((a, b) => b[1].days - a[1].days).slice(0, n).map(([id, o]) => H(party(id).name || 'Customer') + ': ' + money(o.out) + ', ' + o.days + ' days late'); }
      return { html: '<b>' + H((m ? m[1] : 'Slowest') + ' ' + what + (what === 'late' ? '' : ' - ' + p.label)) + '</b><br>' + (L.length ? rowsOf(L) : 'No records for that period.') };
    }
    /* metric questions with period / name / comparison / follow-up */
    let metric = metricOf(t), per = BR.period(t), ent = findEntity(t), comp = /compare|versus|\bvs\b|against|difference/.test(t);
    const follow = !metric && C.metric && (per || ent) && t.split(/\s+/).length <= 8;
    if (follow) metric = C.metric;
    if (!metric) return null;
    if (/owe|outstanding|balance/.test(t) && ent) return null;             /* Sentinel Pro already answers "how much does X owe" */
    const explicitPer = !!per;
    if (!per) per = follow && C.per ? C.per : { f: mStart(today()), t: today(), label: 'this month', key: 'month' };
    if (!comp && !ent && !follow && (!explicitPer || ['today', 'this month'].includes(per.label))) return null;   /* plain "expenses this month" stays with Sentinel Pro */
    if (follow && !ent && C.ent && !/\ball\b|total|overall|everyone|whole/.test(t)) ent = C.ent;
    const OK = { sales: ['customer', 'article'], purchases: ['supplier', 'material'], receipts: ['customer'], payments: ['supplier'] };
    if (ent && !(OK[metric] || []).includes(ent.kind)) ent = null;
    C.metric = metric; C.per = per; C.ent = ent;
    const v = valueOf(metric, per.f, per.t, ent), S = BR.spans(per.f, per.t), pv = valueOf(metric, S.prev.f, S.prev.t, ent), who = ent ? ' - ' + H(ent.name) : '';
    let html = '<b>' + label(metric) + who + ', ' + H(per.label) + ': ' + fmt(metric, v) + '</b>' + (pv || comp ? '<br>Previous ' + (diff(per.f, per.t) + 1) + ' days (' + S.prev.f + ' to ' + S.prev.t + '): ' + fmt(metric, pv) + (arrow(v, pv) ? ' · ' + arrow(v, pv) : '') : '');
    if (metric === 'expenses' && !ent) { const mm = byAcct(per.f, per.t), L = Object.keys(mm).filter(c => typeOf(c) === 'expense').map(c => [c, mm[c].dr - mm[c].cr]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4); if (L.length) html += '<br><br>' + rowsOf(L.map(([c, x]) => H(nameOf(c)) + ': ' + money(x))); }
    return { html, actions: [act('Open Business Health', 'bizhealth')] };
  };
  const oask = SN.ask;
  SN.ask = q => { try { const r = BR.ask(q); if (r) return r; } catch (e) { console.error('Sentinel Brain ask', e); } return oask(q); };

  /* ───────── 6. SCREENS ───────── */
  const ring = s => { const c = s >= 70 ? '#16a34a' : s >= 55 ? '#d97706' : '#dc2626', r = 54, L = 2 * Math.PI * r; return `<svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="Business health ${s} out of 100"><circle cx="70" cy="70" r="${r}" fill="none" stroke="var(--bd)" stroke-width="12"/><circle cx="70" cy="70" r="${r}" fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${Math.round(L * s / 100)} ${Math.round(L)}" transform="rotate(-90 70 70)"/><text x="70" y="68" text-anchor="middle" font-size="34" font-weight="700" fill="currentColor">${s}</text><text x="70" y="90" text-anchor="middle" font-size="12" fill="currentColor" opacity=".7">of 100</text></svg>`; };
  const bar = s => `<div style="height:8px;border-radius:6px;background:var(--bd);overflow:hidden"><div style="height:100%;width:${s}%;background:${s >= 70 ? '#16a34a' : s >= 55 ? '#d97706' : '#dc2626'}"></div></div>`;
  let whyKind = 'profit';
  const whyCard = () => { const w = BR.why(whyKind); return `<div class="card"><h4 style="margin:0 0 8px">Why did it change?</h4><div class="bar">${[['profit', 'Profit'], ['expenses', 'Expenses'], ['sales', 'Sales'], ['cash', 'Cash']].map(([k, l]) => `<button class="btn sm ${whyKind === k ? 'p' : ''}" data-a="bhWhy" data-id="${k}">${l}</button>`).join('')}</div><p style="margin:10px 0"><b>${H(w.text)}</b></p>${w.drivers.length ? `<div class="tw"><table><thead><tr><th>Account</th><th class="r">Earlier</th><th class="r">Now</th><th class="r">Effect</th></tr></thead><tbody>${w.drivers.map(d => `<tr><td>${H(d.name)}</td><td class="r">${money(d.prev)}</td><td class="r">${money(d.cur)}</td><td class="r ${d.impact >= 0 ? 'ok' : 'bad'}">${d.impact >= 0 ? '+' : '-'}${money(Math.abs(d.impact))}</td></tr>`).join('')}</tbody></table></div>` : ''}<p class="muted" style="margin:6px 0 0">Month to date against the same number of days before it (${w.S.prev.f} to ${w.S.prev.t}).</p></div>`; };
  E.A.bhWhy = k => { whyKind = k; E.go(); };
  E.route('bizhealth', 'Business Health', () => {
    if (!E.fid) return '<div class="card">Open a factory first.</div>';
    const h = BR.health(), an = BR.anomalies(), ad = BR.advice();
    return `<div class="card" style="display:flex;gap:24px;align-items:center;flex-wrap:wrap">${ring(h.score)}<div style="flex:1;min-width:240px"><h2 style="margin:0">${H(h.word)} <span class="muted" style="font-size:16px">Grade ${h.grade}</span></h2><p class="muted" style="margin:6px 0">Built from your own books: cash, collections, profit, stock, controls and jobs.</p>${h.best.length ? '<p style="margin:6px 0"><b>Gain most by:</b> ' + h.best.map(p => H(p.label) + ' (+' + p.gain + ')').join(' · ') + '</p>' : '<p class="ok">Nothing is pulling the score down.</p>'}<button class="btn" data-a="brPrint">🖨 Print</button></div></div>
    <div class="card"><h4 style="margin:0 0 10px">The six parts</h4>${h.parts.map(p => `<div style="margin:12px 0"><div style="display:flex;justify-content:space-between;gap:8px"><b>${H(p.label)}</b><span>${p.s}/100 <span class="muted">(weight ${p.w}%)</span></span></div>${bar(p.s)}<div class="muted" style="margin-top:4px">${H(p.d)}${p.s < 80 ? ' <b>Fix:</b> ' + H(p.fix) : ''} <button class="btn sm" data-a="snNav" data-id="${p.route}">Open</button></div></div>`).join('')}</div>
    ${whyCard()}
    <div class="card"><h4 style="margin:0 0 8px">Best ways to gain</h4>${ad.length ? ad.slice(0, 6).map(x => `<div style="margin:6px 0">${x.icon} ${H(x.text)} <button class="btn sm" data-a="snNav" data-id="${x.route}">Open</button></div>`).join('') + '<p class="muted">Amounts are estimates from your own records.</p>' : '<p class="muted">No clear money opportunity right now.</p>'}</div>
    <div class="card"><h4 style="margin:0 0 8px">Unusual activity (${an.length})</h4>${an.length ? an.slice(0, 10).map(x => `<div style="margin:10px 0"><b>${x.icon} ${H(x.title)}</b><div class="muted">${H(x.why)}</div><div style="margin-top:4px">${x.steps.map(s => '• ' + H(s)).join('<br>')}</div></div>`).join('') : '<p class="ok">✅ Nothing unusual found in spending, buying prices, job costs or discounts.</p>'}</div>`;
  });
  E.A.brPrint = () => window.print();
  { const at = E.N.findIndex(n => n.id === 'briefing'); E.N.splice(at < 0 ? 1 : at + 1, 0, { g: 'Overview', id: 'bizhealth', ico: '💡', label: 'Business Health' }); }
  /* health card on top of the Daily Briefing */
  if (E.R.briefing) { const ob = E.R.briefing.fn; E.R.briefing.fn = () => { let top = ''; try { if (E.fid) { const h = BR.health(); top = `<div class="card" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div style="font-size:34px;font-weight:700">${h.score}<span class="muted" style="font-size:14px"> / 100</span></div><div style="flex:1;min-width:200px"><b>Business health: ${H(h.word)} (${h.grade})</b><div class="muted">${h.best.length ? 'Gain most by: ' + h.best.map(p => H(p.label)).join(', ') : 'Nothing is pulling the score down.'}</div></div><button class="btn" data-a="snNav" data-id="bizhealth">See details</button></div>`; } } catch (e) { console.error(e); } return top + ob(); }; }
})(window.ERP);
