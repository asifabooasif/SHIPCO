/* SENTINEL PRO (v103) - extreme-level upgrade of the factory agent. It plugs into Sentinel without changing it:
   1. Cash forecast       30 days ahead from what is really due: customer invoices, supplier bills, cheques, payroll, loan instalments.
   2. New watchers        cash shortfall, duplicate entries, raw-material days of cover, jobs due vs progress, credit-limit breaches,
                          customers who went quiet, sales pace for the month, month-end close readiness.
   3. Ask                 15+ new plain-language questions answered from your own books (briefing, forecast, duplicates, sales, expenses, wages,
                          cheques, job status, "how much does X owe", material cover ...). Anything it does not know falls through to the old answers.
   4. Daily Briefing      one screen: greeting, cash, forecast, what needs you, month-end checklist, customers, materials, jobs.
   5. Profile aware       follows each person's hidden menu sections and view-only role.
   It never posts anything by itself: it watches, explains with numbers, and opens the right screen. */
(E => {
  'use strict';
  const SN = E.sentinel; if (!SN || SN.pro) return;
  const PRO = SN.pro = {};
  const R = c => { try { return E.fid ? E.rows(c) : []; } catch (e) { return []; } };
  const H = x => E.esc(String(x == null ? '' : x)), money = n => E.m(n), today = () => E.today();
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const diff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const eom = d => { const x = new Date(d.slice(0, 8) + '01T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(0); return x.toISOString().slice(0, 10); };
  const party = id => R('parties').find(p => p.id === id) || {}, pname = id => party(id).name || 'a customer';
  const liq = () => R('coa').filter(a => a.bank || a.code === '1010' || a.code === '1000').map(a => a.code);
  const cashNow = () => sum(liq(), c => E.bal(c));
  const jes = () => R('journalEntries');
  const act = (label, route) => ({ label, route });
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  /* ───────── receivables / payables ───────── */
  const pendingChq = () => { const i = {}, o = {}; R('cheques').filter(c => c.status === 'Pending').forEach(c => (c.allocs || []).forEach(a => { const m = c.dir === 'in' ? i : o; m[a.id] = (m[a.id] || 0) + a.a; })); return { i, o }; };
  const recv = () => { const pc = pendingChq().i, t = today(); return R('invoices').filter(i => !i.cancelled).map(i => { const out = i.total - i.paid - (pc[i.id] || 0), due = addDays(i.date, party(i.partyId).days || 30); return { inv: i, out, due, late: due < t, age: diff(i.date, t) }; }).filter(x => x.out > 0); };
  const pay = () => { const pc = pendingChq().o, t = today(); return R('purchases').filter(i => !i.cancelled).map(i => { const out = i.total - i.paid - (pc[i.id] || 0), due = addDays(i.date, party(i.partyId).days || 30); return { bill: i, out, due, late: due < t }; }).filter(x => x.out > 0); };
  const owedBy = () => { const m = {}; R('invoices').filter(i => !i.cancelled && i.total - i.paid > 0).forEach(i => { m[i.partyId] = (m[i.partyId] || 0) + i.total - i.paid; }); return m; };

  /* ───────── 1. cash forecast ───────── */
  PRO.forecast = (days = 30) => {
    const t = today(), end = addDays(t, days), ev = [], pc = pendingChq();
    R('cheques').filter(c => c.status === 'Pending').forEach(c => { const d = c.date < t ? t : c.date; if (d <= end) ev.push({ date: d, amt: c.dir === 'in' ? c.amount : -c.amount, label: (c.dir === 'in' ? 'Cheque from ' : 'Cheque to ') + pname(c.partyId) + ' (' + (c.chqNo || c.no) + ')', kind: c.dir === 'in' ? 'in' : 'out' }); });
    let overdueIn = 0; recv().forEach(x => { if (x.late) overdueIn += x.out; else if (x.due <= end) ev.push({ date: x.due, amt: x.out, label: 'Invoice ' + x.inv.no + ' due - ' + pname(x.inv.partyId), kind: 'in' }); });
    pay().forEach(x => { const d = x.due < t ? t : x.due; if (d <= end) ev.push({ date: d, amt: -x.out, label: 'Bill ' + x.bill.no + (x.late ? ' (overdue)' : ' due') + ' - ' + pname(x.bill.partyId), kind: 'out' }); });
    const from = addDays(t, -35), payroll = sum(jes().filter(j => j.source === 'payroll' && j.date >= from && j.date <= t), j => sum((j.lines || []).filter(l => liq().includes(l.acc)), l => l.cr || 0));
    if (payroll > 0) { let d = eom(t); if (d < t) d = eom(addDays(d, 1)); if (d <= end) ev.push({ date: d, amt: -payroll, label: 'Payroll (about the same as the last 35 days)', kind: 'out' }); }
    R('loans').forEach(l => (l.rows || []).filter(r => !r.paid && r.due <= end).forEach(r => ev.push({ date: r.due < t ? t : r.due, amt: -r.emi, label: 'Loan instalment - ' + (l.lender || l.no), kind: 'out' })));
    ev.sort((a, b) => a.date.localeCompare(b.date) || b.amt - a.amt);
    const open = cashNow(), curve = []; let b = open, min = { d: t, b: open }, firstNeg = b < 0 ? { d: t, b } : null;
    for (let i = 0; i <= days; i++) { const d = addDays(t, i); b += sum(ev.filter(e => e.date === d), e => e.amt); curve.push({ d, b }); if (b < min.b) min = { d, b }; if (b < 0 && !firstNeg) firstNeg = { d, b }; }
    return { open, ev, curve, min, firstNeg, overdueIn, end, days, inTotal: sum(ev.filter(e => e.amt > 0), e => e.amt), outTotal: -sum(ev.filter(e => e.amt < 0), e => e.amt), close: b };
  };

  /* ───────── 2. facts the watchers share ───────── */
  const salesOn = (f, t) => sum(jes().filter(j => j.date >= f && j.date <= t), j => sum((j.lines || []).filter(l => l.acc === '4000' || l.acc === '4010'), l => (l.cr || 0) - (l.dr || 0)));
  const typeSum = (f, t, ty) => sum(jes().filter(j => j.date >= f && j.date <= t), j => sum((j.lines || []).filter(l => { const a = E.acct(l.acc); return a && a.type === ty; }), l => ty === 'income' ? (l.cr || 0) - (l.dr || 0) : (l.dr || 0) - (l.cr || 0)));
  PRO.pace = () => { const t = today(), f = t.slice(0, 8) + '01', dom = +t.slice(8, 10), dim = +eom(t).slice(8, 10), lf = addDays(f, -1).slice(0, 8) + '01', lt = addDays(f, -1), same = addDays(lf, dom - 1) > lt ? lt : addDays(lf, dom - 1); const mtd = salesOn(f, t), last = salesOn(lf, lt), lastSame = salesOn(lf, same); return { mtd, last, lastSame, dom, dim, proj: dom ? Math.round(mtd / dom * dim) : 0, pct: lastSame > 0 ? Math.round(mtd / lastSame * 100) : null }; };
  PRO.dupes = () => {
    const out = [], grp = (arr, key, kind, route, desc) => { const m = {}; arr.forEach(x => { const k = key(x); if (k) (m[k] = m[k] || []).push(x); }); Object.values(m).filter(a => a.length > 1).forEach(a => out.push({ kind, route, nos: a.map(x => x.no), date: a[0].date, amount: a[0].amount || a[0].total || 0, desc: desc(a[0]) })); };
    grp(R('expenses').filter(x => x.kind === 'voucher' && !x.cancelled), x => x.head + '|' + x.amount + '|' + x.date + '|' + String(x.narr || '').toLowerCase().trim(), 'Expense', 'expenses', x => (x.headName || x.head) + (x.narr ? ' - ' + x.narr : ''));
    grp(R('purchases').filter(x => !x.cancelled && String(x.invNo || '').trim()), x => x.partyId + '|' + String(x.invNo).trim().toLowerCase(), 'Supplier bill', 'purchases', x => pname(x.partyId) + ' invoice ' + x.invNo);
    grp(R('receipts').filter(x => !x.cancelled), x => x.partyId + '|' + x.amount + '|' + x.date, 'Customer receipt', 'sales', x => pname(x.partyId));
    grp(R('payments').filter(x => !x.cancelled), x => x.partyId + '|' + x.amount + '|' + x.date, 'Supplier payment', 'purchases', x => pname(x.partyId));
    grp(R('cheques').filter(x => x.status !== 'Bounced' && String(x.chqNo || '').trim()), x => x.dir + '|' + String(x.bank || '').toLowerCase() + '|' + x.chqNo, 'Cheque', 'chqdesk', x => (x.bank || '') + ' ' + x.chqNo);
    return out;
  };
  PRO.cover = () => {
    const t = today(), from = addDays(t, -30), use = {}, first = {}, mv = R('stockMoves'), map = E.stockMap();
    mv.forEach(m => { if (!first[m.itemId] || m.date < first[m.itemId]) first[m.itemId] = m.date; if (m.qty < 0 && m.date >= from && m.date <= t) use[m.itemId] = (use[m.itemId] || 0) - m.qty; });
    return R('items').filter(i => i.active && i.cat === 'Raw Material').map(i => {
      const qty = sum(Object.keys(map).filter(k => k.split('|')[0] === i.id), k => map[k].qty), span = Math.max(7, Math.min(30, first[i.id] ? diff(first[i.id], t) + 1 : 30)), perDay = (use[i.id] || 0) / span;
      return { item: i, qty, perDay, days: perDay > 0 ? qty / perDay : null };
    }).filter(x => x.perDay > 0).sort((a, b) => a.days - b.days);
  };
  PRO.jobsDue = () => { const t = today(), L = R('jobLines'); return R('jobs').filter(j => j.due && !['Completed', 'Cancelled'].includes(j.status)).map(j => { const ls = L.filter(l => l.jobId === j.id), tg = sum(ls, l => l.target || 0), rl = sum(ls, l => l.released || 0); return { job: j, left: diff(t, j.due), pct: tg ? Math.round(rl / tg * 100) : 0 }; }).filter(x => x.left <= 3).sort((a, b) => a.left - b.left); };
  PRO.credit = () => { const m = owedBy(); return R('parties').filter(p => p.type === 'Customer' && p.limit > 0 && (m[p.id] || 0) > p.limit).map(p => ({ p, out: m[p.id], over: m[p.id] - p.limit })).sort((a, b) => b.over - a.over); };
  PRO.silent = () => { const t = today(), m = {}; R('invoices').filter(i => !i.cancelled).forEach(i => { (m[i.partyId] = m[i.partyId] || []).push(i.date); }); return Object.keys(m).filter(id => m[id].length >= 3 && diff(m[id].sort().slice(-1)[0], t) > 60).map(id => ({ p: party(id), n: m[id].length, last: m[id].sort().slice(-1)[0], days: diff(m[id].sort().slice(-1)[0], t) })).sort((a, b) => b.days - a.days); };
  PRO.close = () => {
    const t = today(), g = E.guardian, gl = g ? g.live() : [], has = re => gl.some(f => re.test(String(f.id))), prevEnd = addDays(t.slice(0, 8) + '01', -1), tot = (() => { let d = 0, c = 0; jes().forEach(j => (j.lines || []).forEach(l => { d += l.dr || 0; c += l.cr || 0; })); return d - c; })();
    const late = R('cheques').filter(c => c.status === 'Pending' && c.date < t), full = PRO.jobsFull();
    const recent = (col, f) => R(col).some(x => (x.date || '') >= addDays(t, -31) && (!f || f(x)));
    return [
      { ok: tot === 0, label: 'Trial balance balances', detail: tot === 0 ? 'Debits equal credits.' : 'Out by ' + money(Math.abs(tot)), route: 'tb' },
      { ok: !gl.some(f => f.sev === 'critical'), label: 'No critical Guardian findings', detail: gl.filter(f => f.sev === 'critical').length + ' critical open', route: 'guardian' },
      { ok: !has(/^unbilled/), label: 'Every delivery is invoiced', detail: has(/^unbilled/) ? 'Some deliveries are still unbilled.' : 'Nothing waiting to be billed.', route: 'sales' },
      { ok: !has(/^deprec/), label: 'Depreciation is up to date', detail: has(/^deprec/) ? 'Run depreciation for the month.' : 'Done.', route: 'assets' },
      { ok: !has(/^epf/), label: 'EPF / ETF remitted', detail: has(/^epf/) ? 'A remittance is due.' : 'Nothing overdue.', route: 'payroll' },
      { ok: recent('stockTakes', x => x.status === 'Posted'), label: 'Stock counted in the last 31 days', detail: recent('stockTakes', x => x.status === 'Posted') ? 'Stock count posted.' : 'Do a stock count.', route: 'stocktake' },
      { ok: recent('cashCounts'), label: 'Cash counted in the last 31 days', detail: recent('cashCounts') ? 'Cash count done.' : 'Count the cash and record it.', route: 'accounts' },
      { ok: !late.length, label: 'No pending cheques past their date', detail: late.length ? plural(late.length, 'cheque') + ' to clear, postpone or mark bounced.' : 'All up to date.', route: 'chqdesk' },
      { ok: !full.length, label: 'No job is fully released but still open', detail: full.length ? full.map(x => x.no).join(', ') + ' should be completed.' : 'All finished jobs are completed.', route: 'jobs' },
      { ok: !!E.setting('lockedUntil') && E.setting('lockedUntil') >= prevEnd, label: 'Previous month is locked', detail: E.setting('lockedUntil') ? 'Locked until ' + E.setting('lockedUntil') : 'No period lock set.', route: 'closing' }];
  };
  PRO.jobsFull = () => { const L = R('jobLines'); return R('jobs').filter(j => !['Completed', 'Cancelled'].includes(j.status)).filter(j => { const ls = L.filter(l => l.jobId === j.id); return ls.length && ls.every(l => (l.target || 0) > 0 && (l.released || 0) >= l.target); }); };

  /* ───────── 3. watchers ───────── */
  const det = (id, name, fn) => SN.det.push({ id, name, fn });
  det('pro-cash', 'Cash forecast', c => {
    const f = PRO.forecast(30); if (!f.firstNeg || (!f.ev.length && !f.open)) return [];
    const days = diff(c.today, f.firstNeg.d), top = f.ev.filter(e => e.amt < 0 && e.date <= f.firstNeg.d).sort((a, b) => a.amt - b.amt).slice(0, 3);
    return [{ grp: 'Accounting', id: 'sn:cash:' + f.firstNeg.d, sev: days <= 7 ? 'critical' : 'warn', pr: 96, icon: '💸', area: 'Cash', title: 'Cash is forecast to run short ' + (days <= 0 ? 'today' : 'on ' + f.firstNeg.d + ' (in ' + plural(days, 'day') + ')') + ' - lowest point ' + money(f.min.b),
      why: 'Cash and bank are ' + money(f.open) + ' now. In the next 30 days ' + money(f.outTotal) + ' is due out and ' + money(f.inTotal) + ' is expected in. Biggest payments: ' + (top.map(e => e.label + ' ' + money(-e.amt)).join('; ') || 'none') + '.' + (f.overdueIn ? ' Another ' + money(f.overdueIn) + ' is overdue from customers and is not counted until it is paid.' : ''),
      steps: ['Phone the customers with overdue or soon-due invoices and ask for payment or a post-dated cheque.', 'Ask suppliers to move a due date, or postpone a cheque you issued, so the low point is covered.', 'Put money into the bank account before ' + f.firstNeg.d + ' (owner capital or a loan).'], act: act('Open the cash forecast', 'briefing') }];
  });
  det('pro-dupes', 'Duplicate entries', c => {
    const d = PRO.dupes(); if (!d.length) return [];
    return [{ grp: 'Accounting', id: 'sn:dupes:' + d.map(x => x.nos.join('+')).join(',').slice(0, 90), sev: 'warn', pr: 72, icon: '👯', area: 'Books', title: plural(d.length, 'possible duplicate entry') + ' found (' + d.slice(0, 3).map(x => x.kind + ' ' + x.nos.join(' & ')).join('; ') + (d.length > 3 ? '…' : '') + ')',
      why: 'Two records have the same ' + 'party / account, amount and date (or the same invoice or cheque number). One of them may have been typed twice, which would overstate cost or income.', steps: ['Open each pair and check the paper bill or cheque.', 'If one is a double entry, cancel it - the books reverse it cleanly.', 'If both are real, snooze this notice.'], act: act('See the pairs', 'briefing') }];
  });
  det('pro-cover', 'Material days of cover', c => {
    const low = PRO.cover().filter(x => x.days < 7).slice(0, 4); if (!low.length) return [];
    return [{ grp: 'Purchases & Stock', id: 'sn:cover:' + low.map(x => x.item.code || x.item.art).join(','), sev: low.some(x => x.days < 3) ? 'critical' : 'warn', pr: 88, icon: '📦', area: 'Materials', title: low.map(x => x.item.name + ' ~' + (x.days < 1 ? 'under a day' : Math.round(x.days) + ' day' + (Math.round(x.days) === 1 ? '' : 's'))).join(', ') + ' of stock left',
      why: low.map(x => x.item.name + ': ' + (Math.round(x.qty * 100) / 100) + ' ' + (x.item.unit || '') + ' in stock, using about ' + (Math.round(x.perDay * 100) / 100) + ' per day').join('; ') + '. Production stops when a material runs out.', steps: ['Check the current stock against what is booked for the next jobs.', 'Raise a purchase order with the supplier today, allowing for delivery time.'], act: act('Open Purchases', ['po', 'purchases']) }];
  });
  det('pro-jobs', 'Jobs due', c => PRO.jobsDue().slice(0, 3).map(x => ({ grp: 'Production', id: 'sn:jobdue:' + x.job.id + ':' + (x.left < 0 ? 'late' : x.left), sev: x.left < 0 || x.pct < 60 ? 'warn' : 'info', pr: 80 - Math.max(0, x.left), icon: '⏰', area: 'Production', title: x.job.no + (x.left < 0 ? ' is ' + plural(-x.left, 'day') + ' overdue' : x.left === 0 ? ' is due today' : ' is due in ' + plural(x.left, 'day')) + ' - ' + x.pct + '% released',
    why: 'Due date ' + x.job.due + '. Only ' + x.pct + '% of the planned packs have been released to finished goods.', steps: ['Check what is holding the job: materials, operations or workers.', 'Tell the customer early if the date will slip, or add shifts to catch up.'], act: act('Open Jobs', 'jobs') })));
  det('pro-credit', 'Credit limits', c => PRO.credit().slice(0, 3).map(x => ({ grp: 'Sales', id: 'sn:credit:' + x.p.id, sev: 'warn', pr: 74, icon: '🚧', area: 'Sales', title: x.p.name + ' owes ' + money(x.out) + ' - ' + money(x.over) + ' over the credit limit', why: 'The limit set for this customer is ' + money(x.p.limit) + '. More deliveries add to the risk of not being paid.', steps: ['Ask the customer for a payment before the next delivery.', 'If you trust them, raise the limit in Customers & Suppliers.'], act: act('Open Customers', 'parties') })));
  det('pro-silent', 'Quiet customers', c => { const s = PRO.silent().slice(0, 3); if (!s.length) return []; return [{ grp: 'Sales', id: 'sn:silent:' + s.map(x => x.p.id).join(','), sev: 'info', pr: 40, icon: '🤝', area: 'Sales', title: s.map(x => x.p.name).join(', ') + ' ordered before but not for ' + s[0].days + '+ days', why: 'These customers had ' + s.map(x => x.n).join(' / ') + ' invoices and have gone quiet. A call now is cheaper than finding a new customer.', steps: ['Phone them and ask if anything went wrong or if they need new designs.'], act: act('Open Customers', 'parties') }]; });
  det('pro-pace', 'Sales pace', c => { const p = PRO.pace(); if (p.dom < 10 || p.pct == null || p.pct >= 70) return []; return [{ grp: 'Sales', id: 'sn:pace:' + c.today.slice(0, 7), sev: 'info', pr: 50, icon: '📉', area: 'Sales', title: 'Sales this month are ' + p.pct + '% of the same days last month', why: 'So far ' + money(p.mtd) + ' against ' + money(p.lastSame) + ' by this day last month. At this pace the month ends near ' + money(p.proj) + ' (last month ' + money(p.last) + ').', steps: ['Check the deliveries waiting to be made and the quotes not yet confirmed.'], act: act('Open Sales', 'sales') }]; });
  det('pro-close', 'Month-end close', c => {
    const dom = +c.today.slice(8, 10), dim = +eom(c.today).slice(8, 10); if (dom < dim - 3 && dom > 7) return [];
    const ck = PRO.close(), bad = ck.filter(x => !x.ok); if (!bad.length) return [];
    return [{ grp: 'Accounting', id: 'sn:close:' + c.today.slice(0, 7), sev: 'info', pr: 55, icon: '🗓️', area: 'Month-end', title: 'Month-end close: ' + (ck.length - bad.length) + ' of ' + ck.length + ' checks done', why: 'Still open: ' + bad.map(x => x.label).join('; ') + '.', steps: bad.slice(0, 3).map(x => x.label + ' - ' + x.detail), act: act('Open the checklist', 'briefing') }];
  });

  /* profile aware: leave out advice that belongs to menu sections this person cannot see */
  const oa = SN.analyze;
  SN.analyze = () => {
    const s = oa(), hid = E.hiddenGroups ? E.hiddenGroups() : [], view = E.role === 'viewer';
    if (hid.length || view) {
      s.tasks = s.tasks.filter(t => { const r = t.act && (Array.isArray(t.act.route) ? t.act.route[0] : t.act.route); const g = t.grp || (r && E.groupOf ? E.groupOf(r) : ''); return !(g && hid.includes(g)); });
      if (view) s.tasks.forEach(t => { if (!/View only/.test(t.why || '')) t.why = (t.why || '') + ' (View only: ask an accountant or owner to act on this.)'; });
      s.counts = { critical: s.tasks.filter(t => !t.snoozed && t.sev === 'critical').length, warn: s.tasks.filter(t => !t.snoozed && t.sev === 'warn').length, info: s.tasks.filter(t => !t.snoozed && t.sev === 'info').length };
    }
    return s;
  };

  /* ───────── 4. Ask ───────── */
  const find = (arr, q, k) => arr.find(x => (x[k] || '').length > 2 && q.includes(String(x[k]).toLowerCase()));
  const rowsHtml = L => L.map(x => '• ' + x).join('<br>');
  PRO.ask = t => {
    const has = (...w) => w.some(x => t.includes(x)), t0 = today(), f0 = t0.slice(0, 8) + '01';
    if (/^(good )?(morning|afternoon|evening)\b/.test(t) || has('briefing', 'brief me', 'daily brief')) {
      const f = PRO.forecast(30), live = SN.live(), p = PRO.pace(), pr = E.myProfile ? E.myProfile() : {};
      return { html: '<b>Briefing' + (pr.name ? ' for ' + H(pr.name.split(' ')[0]) : '') + '</b><br>Cash & bank: <b>' + money(f.open) + '</b> · forecast low in 30 days: <b>' + money(f.min.b) + '</b> on ' + f.min.d + '<br>Sales this month so far: <b>' + money(p.mtd) + '</b>' + (p.pct != null ? ' (' + p.pct + '% of the same days last month)' : '') + '<br>Needs you: <b>' + live.length + '</b>' + (live[0] ? ' - first: ' + H(live[0].title) : ''), actions: [act('Open Daily Briefing', 'briefing')] };
    }
    if (has('forecast', 'runway', 'run short', 'run out of cash', 'can we pay', 'next 30 days', 'cash flow', 'cashflow', 'will we have enough')) {
      const f = PRO.forecast(30); return { html: '<b>Next 30 days</b><br>Cash & bank now <b>' + money(f.open) + '</b>. Expected in ' + money(f.inTotal) + ', due out ' + money(f.outTotal) + '. ' + (f.firstNeg ? '⚠️ Cash runs short on <b>' + f.firstNeg.d + '</b>; lowest <b>' + money(f.min.b) + '</b>.' : '✅ Cash stays positive; the lowest point is <b>' + money(f.min.b) + '</b> on ' + f.min.d + '.') + (f.overdueIn ? '<br>Overdue from customers (not counted): ' + money(f.overdueIn) : ''), actions: [act('Open the forecast', 'briefing')] };
    }
    if (has('month end', 'month-end', 'close the month', 'closing checklist', 'ready to close')) { const ck = PRO.close(); return { html: '<b>Month-end checklist: ' + ck.filter(x => x.ok).length + ' of ' + ck.length + ' done</b><br>' + ck.map(x => (x.ok ? '✅ ' : '⬜ ') + H(x.label) + (x.ok ? '' : ' - ' + H(x.detail))).join('<br>'), actions: [act('Open the checklist', 'briefing')] }; }
    if (has('duplicate', 'entered twice', 'double entry', 'typed twice')) { const d = PRO.dupes(); return { html: d.length ? '<b>Possible duplicates</b><br>' + rowsHtml(d.slice(0, 8).map(x => H(x.kind) + ' ' + H(x.nos.join(' & ')) + ' - ' + H(x.desc) + ' ' + money(x.amount) + ' on ' + x.date)) : '✅ I found no duplicate entries.' }; }
    if (has('top customer', 'best customer', 'biggest customer', 'main customer')) {
      const m = {}; R('invoices').filter(i => !i.cancelled).forEach(i => { m[i.partyId] = (m[i.partyId] || 0) + i.total; }); const L = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 5), tot = sum(Object.values(m), x => x);
      return { html: L.length ? '<b>Top customers by invoiced sales</b><br>' + rowsHtml(L.map(([id, v]) => H(pname(id)) + ': ' + money(v) + ' (' + Math.round(v / tot * 100) + '%)')) : 'No invoices yet.' };
    }
    if (has('sales today', 'sold today', 'sell today')) return { html: 'Sales booked today: <b>' + money(salesOn(t0, t0)) + '</b>.' };
    if (has('sales this month', 'sold this month', 'sales so far', 'how much did we sell', 'sales last month')) {
      const p = PRO.pace(); return { html: '<b>Sales</b><br>This month so far: <b>' + money(p.mtd) + '</b><br>Same days last month: ' + money(p.lastSame) + (p.pct != null ? ' (' + p.pct + '%)' : '') + '<br>Whole of last month: ' + money(p.last) + '<br>At this pace the month ends near <b>' + money(p.proj) + '</b>.' };
    }
    if (has('expenses this month', 'spent this month', 'top expenses', 'biggest expense', 'where did the money go')) {
      const m = {}; jes().filter(j => j.date >= f0 && j.date <= t0).forEach(j => (j.lines || []).forEach(l => { const a = E.acct(l.acc); if (a && a.type === 'expense' && !['5400', '5291', '5390'].includes(l.acc)) m[l.acc] = (m[l.acc] || 0) + (l.dr || 0) - (l.cr || 0); }));
      const L = Object.entries(m).filter(x => x[1]).sort((a, b) => b[1] - a[1]); return { html: L.length ? '<b>Expenses this month: ' + money(sum(L, x => x[1])) + '</b><br>' + rowsHtml(L.slice(0, 6).map(([c, v]) => H(E.acct(c).name) + ': ' + money(v))) : 'No expenses booked this month yet.' };
    }
    if (has('wages this month', 'payroll this month', 'salary this month', 'what did we pay workers')) { const v = sum(jes().filter(j => j.source === 'payroll' && j.date >= f0 && j.date <= t0), j => sum((j.lines || []).filter(l => liq().includes(l.acc)), l => l.cr || 0)); return { html: 'Paid out in wages and salaries this month: <b>' + money(v) + '</b> (net pay from payroll runs).' }; }
    if (has('cheque') && has('due', 'pending', 'week', 'coming', 'next')) {
      const L = R('cheques').filter(c => c.status === 'Pending' && c.date <= addDays(t0, 14)).sort((a, b) => a.date.localeCompare(b.date));
      return { html: L.length ? '<b>Pending cheques in the next 14 days</b><br>' + rowsHtml(L.map(c => c.date + ' · ' + (c.dir === 'in' ? 'IN from ' : 'OUT to ') + H(pname(c.partyId)) + ' · ' + money(c.amount) + (c.date < t0 ? ' (past date)' : ''))) : 'No pending cheques in the next 14 days.', actions: [act('Open Cheques', 'chqdesk')] };
    }
    const jm = /job[\s-]*0*(\d+)/.exec(t);
    if (jm) {
      const j = R('jobs').find(x => /(\d+)$/.exec(x.no) && +(/(\d+)$/.exec(x.no)[1]) === +jm[1]); if (!j) return { html: 'I cannot find job ' + H(jm[1]) + '.' };
      const ls = R('jobLines').filter(l => l.jobId === j.id), tg = sum(ls, l => l.target || 0), rl = sum(ls, l => l.released || 0), cost = sum(ls, l => l.fgValue || 0);
      return { html: '<b>' + H(j.no) + '</b> - ' + H(j.status) + '<br>Customer: ' + H(pname(j.partyId)) + (j.due ? '<br>Due: ' + j.due : '') + '<br>Released ' + rl + ' of ' + tg + ' packs (' + (tg ? Math.round(rl / tg * 100) : 0) + '%)' + (cost ? '<br>Finished goods value: ' + money(cost) : ''), actions: [act('Open Jobs', 'jobs')] };
    }
    if (t.includes('job') && has('overdue', 'late', 'due', 'behind', 'schedule')) { const L = PRO.jobsDue(); return { html: L.length ? '<b>Jobs due soon or late</b><br>' + rowsHtml(L.map(x => H(x.job.no) + ' - ' + (x.left < 0 ? plural(-x.left, 'day') + ' late' : 'due in ' + plural(x.left, 'day')) + ' - ' + x.pct + '% released')) : '✅ No job is due or late in the next 3 days.' }; }
    if (has('run out', 'days of', 'how long will', 'cover', 'enough material')) {
      const c = PRO.cover().slice(0, 6); return { html: c.length ? '<b>Material days of cover</b> (at the last 30 days of usage)<br>' + rowsHtml(c.map(x => H(x.item.name) + ': ' + (x.days < 1 ? 'under a day' : Math.round(x.days) + ' days') + ' (' + (Math.round(x.qty * 100) / 100) + ' ' + H(x.item.unit || '') + ')')) : 'No material usage recorded in the last 30 days, so I cannot estimate cover.' };
    }
    if (has('credit limit', 'over limit', 'over the limit')) { const c = PRO.credit(); return { html: c.length ? '<b>Customers over their credit limit</b><br>' + rowsHtml(c.map(x => H(x.p.name) + ': owes ' + money(x.out) + ', limit ' + money(x.p.limit))) : '✅ No customer is over a credit limit (only customers with a limit set are checked).' }; }
    if (has('quiet customer', 'not ordered', 'gone quiet', 'inactive customer', 'lost customer')) { const s = PRO.silent(); return { html: s.length ? '<b>Customers who have gone quiet</b><br>' + rowsHtml(s.slice(0, 6).map(x => H(x.p.name) + ': last order ' + x.last + ' (' + x.days + ' days ago)')) : 'No regular customer has gone quiet.' }; }
    const pt = find(R('parties'), t, 'name');
    if (pt && (has('owe', 'balance', 'due', 'outstanding', 'pending', 'pay') || t.length < 40)) {
      const inv = recv().filter(x => x.inv.partyId === pt.id), bl = pay().filter(x => x.bill.partyId === pt.id), a = sum(inv, x => x.out), b = sum(bl, x => x.out);
      return { html: '<b>' + H(pt.name) + '</b> (' + H(pt.type) + ')<br>' + (a ? 'They owe you <b>' + money(a) + '</b> on ' + plural(inv.length, 'invoice') + (inv.some(x => x.late) ? ' - ' + plural(inv.filter(x => x.late).length, 'invoice') + ' overdue' : '') + '<br>' : '') + (b ? 'You owe them <b>' + money(b) + '</b> on ' + plural(bl.length, 'bill') + '<br>' : '') + (!a && !b ? 'Nothing outstanding either way.' : '') + (pt.limit ? '<br>Credit limit ' + money(pt.limit) : ''), actions: [act('Open Customers & Suppliers', 'parties')] };
    }
    return null;
  };
  const oask = SN.ask;
  SN.ask = q => { const t = String(q || '').toLowerCase().trim(); if (t) { try { const r = PRO.ask(t); if (r) return r; } catch (e) { console.error('Sentinel Pro ask', e); } } return oask(q); };

  /* ───────── 5. Daily Briefing screen ───────── */
  { const at = E.N.findIndex(n => n.id === 'dashboard'); E.N.splice(at < 0 ? 0 : at + 1, 0, { g: 'Overview', id: 'briefing', ico: '🧭', label: 'Daily Briefing' }); }
  const ok = g => !(E.hiddenGroups && E.hiddenGroups().includes(g));
  const spark = c => { const w = 640, h = 90, mn = Math.min(0, ...c.map(x => x.b)), mx = Math.max(1, ...c.map(x => x.b)), X = i => Math.round(i / (c.length - 1) * w), Y = v => Math.round(h - (v - mn) / (mx - mn || 1) * (h - 8) - 4), z = Y(0); return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;max-width:${w}px;height:${h}px"><line x1="0" y1="${z}" x2="${w}" y2="${z}" stroke="var(--bd)" stroke-dasharray="4"/><polyline fill="none" stroke="var(--ac)" stroke-width="2" points="${c.map((x, i) => X(i) + ',' + Y(x.b)).join(' ')}"/></svg>`; };
  const tbl = (h, rows) => `<div class="tw"><table><thead><tr>${h.map(x => `<th class="${x[1] ? 'r' : ''}">${H(x[0])}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${h.length}" class="muted">Nothing to show.</td></tr>`}</tbody></table></div>`;
  E.route('briefing', 'Daily Briefing', () => {
    if (!E.fid) return '<div class="card">Open a factory first.</div>';
    const t = today(), hr = new Date().getHours(), p = E.myProfile ? E.myProfile() : (E.profile || {}), nm = (p.name || '').split(' ')[0], f = PRO.forecast(30), ps = PRO.pace(), live = SN.live().slice(0, 6);
    const recvT = sum(recv(), x => x.out), payT = sum(pay(), x => x.out), prof = typeSum(t.slice(0, 8) + '01', t, 'income') - typeSum(t.slice(0, 8) + '01', t, 'expense');
    let h = `<div class="card"><h3 style="margin:0">${hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'}${nm ? ', ' + H(nm) : ''}</h3><div class="muted">${t}${p.designation ? ' · ' + H(p.designation) : ''}${E.role === 'viewer' ? ' · view only' : ''}</div></div>`;
    h += `<div class="kp">${E.kpi('Cash & bank', money(f.open), 'right now')}${E.kpi('Lowest in 30 days', money(f.min.b), f.min.d)}${E.kpi('Customers owe', money(recvT), plural(recv().length, 'invoice'))}${E.kpi('You owe suppliers', money(payT), plural(pay().length, 'bill'))}${E.kpi('Sales this month', money(ps.mtd), ps.pct != null ? ps.pct + '% of last month so far' : 'month to date')}${E.kpi('Profit this month', money(prof), 'income less expenses')}</div>`;
    h += `<div class="card"><h4 style="margin:0 0 8px">Needs you now</h4>${live.length ? live.map(x => `<div style="margin:6px 0">${x.icon} <b>${H(x.title)}</b>${x.act ? ` <button class="btn sm" data-a="brGo" data-id="${H(Array.isArray(x.act.route) ? x.act.route[0] : x.act.route)}">${H(x.act.label)}</button>` : ''}<div class="muted">${H((x.steps && x.steps[0]) || '')}</div></div>`).join('') : '<span class="ok">✅ Nothing needs you right now.</span>'}</div>`;
    if (ok('Accounting')) {
      h += `<div class="card"><h4 style="margin:0 0 6px">Cash forecast - next 30 days</h4>${f.firstNeg ? `<div class="bad">⚠️ Cash runs short on ${f.firstNeg.d}; lowest ${money(f.min.b)}.</div>` : `<div class="ok">✅ Cash stays positive. Lowest point ${money(f.min.b)} on ${f.min.d}.</div>`}${spark(f.curve)}<div class="muted" style="margin:4px 0">Counts invoices at their due date, supplier bills at theirs, pending cheques at their date, payroll like the last 35 days and unpaid loan instalments. Overdue customer invoices (${money(f.overdueIn)}) are not counted until paid. Fixed expenses without a due date are not included.</div>${tbl([['Date'], ['What'], ['Amount', 1]], f.ev.slice(0, 40).map(e => `<tr><td>${e.date}</td><td>${H(e.label)}</td><td class="r ${e.amt < 0 ? 'bad' : 'ok'}">${money(e.amt)}</td></tr>`))}</div>`;
      h += `<div class="card"><h4 style="margin:0 0 6px">Month-end close</h4>${PRO.close().map(x => `<div style="margin:4px 0">${x.ok ? '✅' : '⬜'} ${H(x.label)} <span class="muted">${x.ok ? '' : '- ' + H(x.detail)}</span>${x.ok ? '' : ` <button class="btn sm" data-a="brGo" data-id="${x.route}">Open</button>`}</div>`).join('')}</div>`;
      const d = PRO.dupes(); h += `<div class="card"><h4 style="margin:0 0 6px">Possible duplicate entries</h4>${d.length ? tbl([['Type'], ['Records'], ['What'], ['Date'], ['Amount', 1]], d.map(x => `<tr><td>${H(x.kind)}</td><td>${H(x.nos.join(' & '))}</td><td>${H(x.desc)}</td><td>${x.date}</td><td class="r">${money(x.amount)}</td></tr>`)) : '<span class="ok">✅ None found.</span>'}</div>`;
    }
    if (ok('Sales')) {
      const m = owedBy(), L = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6), tot = sum(Object.values(m), x => x), cr = PRO.credit(), si = PRO.silent();
      h += `<div class="card"><h4 style="margin:0 0 6px">Customers</h4>${tbl([['Customer'], ['Owes you', 1], ['Share', 1], ['Credit limit', 1]], L.map(([id, v]) => `<tr><td>${H(pname(id))}</td><td class="r">${money(v)}</td><td class="r">${tot ? Math.round(v / tot * 100) : 0}%</td><td class="r ${party(id).limit && v > party(id).limit ? 'bad' : ''}">${party(id).limit ? money(party(id).limit) : '-'}</td></tr>`))}${cr.length ? `<div class="bad" style="margin-top:6px">Over limit: ${cr.map(x => H(x.p.name)).join(', ')}</div>` : ''}${si.length ? `<div class="muted" style="margin-top:6px">Gone quiet: ${si.slice(0, 4).map(x => H(x.p.name) + ' (' + x.days + ' days)').join(', ')}</div>` : ''}</div>`;
    }
    if (ok('Production') || ok('Purchases & Stock')) {
      const c = PRO.cover().slice(0, 8), jd = PRO.jobsDue();
      h += `<div class="card"><h4 style="margin:0 0 6px">Materials and jobs</h4>${tbl([['Material'], ['In stock', 1], ['Used per day', 1], ['Days left', 1]], c.map(x => `<tr><td>${H(x.item.name)}</td><td class="r">${Math.round(x.qty * 100) / 100} ${H(x.item.unit || '')}</td><td class="r">${Math.round(x.perDay * 100) / 100}</td><td class="r ${x.days < 7 ? 'bad' : ''}">${x.days < 1 ? '<1' : Math.round(x.days)}</td></tr>`))}${jd.length ? tbl([['Job'], ['Due'], ['Released', 1]], jd.map(x => `<tr><td>${H(x.job.no)}</td><td>${x.job.due} ${x.left < 0 ? '<span class="bad">' + plural(-x.left, 'day') + ' late</span>' : ''}</td><td class="r">${x.pct}%</td></tr>`)) : '<div class="muted" style="margin-top:6px">No job is due or late in the next 3 days.</div>'}</div>`;
    }
    return `<div id="brb">${h}</div><div class="bar"><span class="gap"></span><button class="btn" data-a="brPrint">🖨 Print briefing</button></div>`;
  });
  E.A.brGo = id => SN.go(id);
  E.A.brPrint = () => { const w = window.open('', '_blank'); if (!w) return E.toast('Allow pop-ups to print', 'error'); w.document.write('<html><head><title>Daily Briefing</title><style>body{font:12px Arial;padding:18px}table{width:100%;border-collapse:collapse}th,td{padding:4px 6px;border-bottom:1px solid #ccc;text-align:left}th.r,td.r{text-align:right}.card{border:1px solid #ccc;border-radius:8px;padding:10px;margin:8px 0}.kp{display:flex;gap:10px;flex-wrap:wrap}.k{border:1px solid #ccc;padding:6px 10px}.k small,.k i{display:block;color:#666;font-size:10px;font-style:normal}.btn{display:none}.bad{color:#b00020}.ok{color:#176b2c}.muted{color:#666}</style></head><body><h2>' + H((E.factory() || {}).name || '') + ' - Daily Briefing</h2>' + (E.$('brb') || {}).innerHTML + '</body></html>'); w.document.close(); setTimeout(() => w.print(), 300); };
})(window.ERP);
