/* FACTORY AGENT ULTRA (v106) - makes the agent able to answer anything about the business.
   New tools for the AI agent (all read-only; none can post, edit or delete):
     list_reports   the catalogue of all 66 reports + the other report screens, searchable
     run_report     run ANY report for any period / party / item / account and read its figures
     open_screen    hand the person a button to the right screen or report
     describe_data  what is stored (collections, counts, fields)
     query_records  filter / sort / group / total ANY collection when no named tool fits
     calculate      exact arithmetic (models make arithmetic slips; this does not)
     how_to         search the built-in User Guide for "how do I ..." questions
   Offline mode (no AI key) gets smarter too: "give me reports", "profit and loss", "how do I post a purchase return?" now get real answers.
   Every tool follows the person's profile: sections hidden from them stay hidden. */
(E => {
  'use strict';
  const SN = E.sentinel, AG = E.agent, RS = E.RS; if (!SN || !AG || AG.ultra) return;
  AG.ultra = {};
  const R = c => { try { return E.fid ? E.rows(c) : []; } catch (e) { return []; } };
  const lc = s => String(s == null ? '' : s).toLowerCase(), today = () => E.today();
  const rs = c => Math.round(c || 0) / 100, sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const hidden = g => !!(g && E.hiddenGroups && E.hiddenGroups().includes(g));
  const strip = h => { const d = document.createElement('div'); d.innerHTML = String(h == null ? '' : h); return d.textContent.replace(/\s+/g, ' ').trim(); };
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const eom = d => { const x = new Date(d.slice(0, 8) + '01T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(0); return x.toISOString().slice(0, 10); };
  const reg = (name, description, props, grp, fn, req) => { AG.tools[name] = { name, description, grp, parameters: { type: 'object', properties: props, required: req || [] }, fn }; AG.order.push(name); };
  const D = { type: 'string', description: 'Date as YYYY-MM-DD' };
  const GN = { fin: 'Financial Statements', ar: 'Receivables & Payables', stk: 'Stock', sal: 'Sales', pur: 'Purchases', prd: 'Production', ppl: 'People & Payroll', exp: 'Expenses & Assets', ctl: 'Controls & Audit' };
  const PERIODS = ['today', 'yesterday', 'this_week', 'last_7_days', 'this_month', 'last_month', 'last_30_days', 'this_quarter', 'this_year', 'last_year'];

  const periodRange = p => {
    const t = today(), y = +t.slice(0, 4), m = t.slice(0, 8) + '01', dow = (new Date(t + 'T00:00:00Z').getUTCDay() + 6) % 7;
    switch (p) {
      case 'today': return [t, t]; case 'yesterday': return [addDays(t, -1), addDays(t, -1)];
      case 'this_week': return [addDays(t, -dow), t]; case 'last_7_days': return [addDays(t, -6), t];
      case 'this_month': return [m, t]; case 'last_month': { const lm = addDays(m, -1); return [lm.slice(0, 8) + '01', lm]; }
      case 'last_30_days': return [addDays(t, -29), t];
      case 'this_quarter': { const q = Math.floor((+t.slice(5, 7) - 1) / 3) * 3 + 1; return [y + '-' + String(q).padStart(2, '0') + '-01', t]; }
      case 'this_year': return [y + '-01-01', t]; case 'last_year': return [(y - 1) + '-01-01', (y - 1) + '-12-31'];
    } return null;
  };

  /* ───────── reports ───────── */
  const RG = { fin: 'Accounting', ctl: 'Accounting', exp: 'Accounting', ar: 'Sales', sal: 'Sales', pur: 'Purchases & Stock', stk: 'Purchases & Stock', prd: 'Production', ppl: 'People & Payroll' };
  const specs = () => (RS && RS.R) ? Object.values(RS.R).filter(s => !hidden(RG[s.g])) : [];
  const tok = s => lc(s).replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter(w => w.length > 1);
  const STOP = new Set(['give', 'me', 'can', 'you', 'show', 'the', 'an', 'is', 'are', 'please', 'of', 'for', 'my', 'our', 'in', 'on', 'to', 'do', 'we', 'have', 'get', 'see', 'want', 'need', 'all', 'any', 'some', 'report', 'reports', 'view', 'open', 'what', 'which', 'and', 'with', 'full', 'list', 'make', 'run', 'print', 'pull', 'up', 'this', 'that', 'it', 'about', 'tell', 'now', 'today', 'month', 'year', 'last', 'week']);
  const score = (spec, words) => { const title = tok(spec.t), body = tok((spec.kw || '') + ' ' + (spec.d || '')); let s = 0; words.forEach(w => { if (title.includes(w)) s += 3; else if (title.some(x => x.startsWith(w) || w.startsWith(x)) && w.length > 3) s += 2; if (body.includes(w)) s += 1; }); return s; };
  const findReports = (q, n = 6) => { const w = tok(q).filter(x => !STOP.has(x)); if (!w.length) return []; return specs().map(s => ({ s, sc: score(s, w) })).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, n); };
  const otherScreens = () => ['books', 'briefing', 'txn', 'rcenter', 'reports', 'summary', 'ledger', 'tb', 'health', 'guardian', 'closing', 'audit'].filter(id => E.R && E.R[id]).map(id => ({ id: 'screen:' + id, title: E.R[id].title, group: 'Other report screens' }));

  reg('list_reports', 'The catalogue of the 66 formal reports in this system (id, title, group, what it shows) plus other report screens (Accounting Books, Daily Briefing, Transaction Explorer ...). Use it when the person asks for "reports" in general or you are unsure which report fits. Optional text narrows it (e.g. "stock", "ageing", "payroll").', { text: { type: 'string', description: 'word(s) to search for' }, group: { type: 'string', description: 'one of: ' + Object.values(GN).join(', ') } }, 'Reports', a => {
    if (!RS) return { error: 'The report suite is not available.' };
    let L = specs(); const t = lc(a.text || '').trim(), g = lc(a.group || '');
    if (g) L = L.filter(s => lc(GN[s.g] || s.g).includes(g));
    let ranked = null; if (t) { ranked = findReports(t, 14); L = ranked.map(x => x.s); }
    const pick = L.slice(0, t ? 14 : 70).map(s => t || g ? { id: s.id, title: s.t, group: GN[s.g] || s.g, shows: String(s.d || '').slice(0, 110), needs: (s.f || []).map(x => typeof x === 'string' ? x : x.k || x.l).filter(Boolean).slice(0, 6) } : { id: s.id, title: s.t, group: GN[s.g] || s.g });
    return { total_reports: specs().length, groups: Object.values(GN), count: pick.length, reports: pick, other_screens: otherScreens(), how: 'Call run_report with report_id to read a report\'s figures; call open_screen to give the person a button.' };
  });

  const resolve = {
    party: v => { const s = lc(v), L = R('parties'); const p = L.find(x => lc(x.name) === s) || L.find(x => lc(x.name).includes(s)); return p && p.id; },
    item: v => { const s = lc(v), L = R('items'); const p = L.find(x => lc(x.name) === s || lc(x.code) === s) || L.find(x => lc(x.name).includes(s) || lc(x.code).includes(s)); return p && p.id; },
    acct: v => { const s = lc(v), L = R('coa'); const p = L.find(x => x.code === s || lc(x.name) === s) || L.find(x => lc(x.name).includes(s)); return p && p.code; },
    job: v => { const s = lc(v), n = (/(\d+)/.exec(s) || [])[1], L = R('jobs'); const p = L.find(x => lc(x.no) === s) || (n && L.find(x => +(/(\d+)$/.exec(x.no || '') || [])[1] === +n)); return p && p.id; },
    emp: v => { const s = lc(v), L = R('employees'); const p = L.find(x => lc(x.name) === s) || L.find(x => lc(x.name).includes(s)); return p && p.id; }
  };
  const SERIAL_MAX = 9000;
  const serial = (id, spec, out, maxRows) => {
    const cols = (out.cols || []).slice(0, 9), cell = (c, v) => { if (v == null || v === '') return ''; if (c.t === 'money') return isFinite(+v) ? Math.round(+v) / 100 : strip(v); if (c.t === 'pct') return isFinite(+v) ? Math.round(+v * 10) / 10 : strip(v); if (c.t === 'qty') return isFinite(+v) ? Math.round(+v * 100) / 100 : strip(v); return typeof v === 'number' ? v : strip(v); };
    let rows = (out.rows || []).filter(r => r && r.c).map(r => { const a = cols.map(c => cell(c, r.c[c.k])); if (r.k === 'h') a[0] = '■ ' + a[0]; else if (r.k && r.k !== 'd') a[0] = '= ' + a[0]; return a; });
    const total = rows.length; rows = rows.slice(0, maxRows);
    const o = { report_id: id, title: spec.t, group: GN[spec.g] || spec.g, period: strip(out.sub || ''), amounts_in: 'Rs (money columns)', kpis: (out.kpis || []).map(k => ({ label: strip(k[0]), value: strip(k[1]), note: k[2] ? strip(k[2]) : undefined })), columns: cols.map(c => c.l), rows, legend: '■ = section heading, = = total line', notes: (out.notes || []).slice(0, 4).map(n => strip(typeof n === 'string' ? n : n.t || n)), checks: (out.checks || []).slice(0, 5).map(c => typeof c === 'string' ? strip(c) : strip((c.ok === false ? 'FAIL: ' : 'OK: ') + (c.t || c.l || c.msg || ''))) };
    let kept = rows.length; while (JSON.stringify(o).length > SERIAL_MAX && kept > 6) { kept = Math.floor(kept * 0.8); o.rows = rows.slice(0, kept); }
    if (kept < total) { o.truncated = true; o.total_rows = total; o.shown_rows = kept; o.tip = 'Only the first rows are shown. Narrow with party / item / account / search, or use top, or ask the person to open the full report.'; }
    return o;
  };
  AG.ultra.reportParams = {};
  reg('run_report', 'Run any report from list_reports and return its headline numbers (kpis), columns and rows. Pick the period with "period" or with from/to; balance-sheet style reports use asat. Optional filters: party (customer/supplier name), item, account (code or name), job (JOB-00003 or 3), employee, search (text). Amounts are in rupees. Some reports need a party/account/job/employee (e.g. statement, gl, jobsheet).', { report_id: { type: 'string', description: 'id from list_reports, e.g. pl, bs, tb, ar, stockval, jobcost' }, period: { type: 'string', enum: PERIODS }, from: D, to: D, asat: D, party: { type: 'string' }, item: { type: 'string' }, account: { type: 'string' }, job: { type: 'string' }, employee: { type: 'string' }, search: { type: 'string' }, top: { type: 'number', description: 'keep only the top N rows where supported' }, max_rows: { type: 'number', description: 'rows to return (default 40, max 120)' } }, 'Reports', a => {
    if (!RS) return { error: 'The report suite is not available.' };
    const id = lc(a.report_id).trim(), spec = RS.R[id]; if (spec && hidden(RG[spec.g])) return { error: 'This person\'s profile cannot see ' + RG[spec.g] + ' reports.' }; if (!spec) { const m = findReports(a.report_id || '', 4).map(x => x.s.id + ' (' + x.s.t + ')'); return { error: 'No report with id "' + a.report_id + '".' + (m.length ? ' Did you mean: ' + m.join('; ') + '?' : ' Call list_reports.') }; }
    const saved = RS.P[id]; delete RS.P[id]; const P = JSON.parse(JSON.stringify(RS.params(id))); delete RS.P[id]; if (saved) RS.P[id] = saved;
    const rg = a.period ? periodRange(a.period) : null, set = {};
    if (rg) { P.from = rg[0]; P.to = rg[1]; P.asat = rg[1]; P.preset = 'cu'; set.from = rg[0]; set.to = rg[1]; }
    if (a.from) { P.from = a.from; P.preset = 'cu'; set.from = a.from; } if (a.to) { P.to = a.to; P.preset = 'cu'; set.to = a.to; if (!a.asat) P.asat = a.to; }
    if (a.asat) { P.asat = a.asat; if (!a.to && !rg && !a.from) { P.to = a.asat; } }
    for (const [arg, key, fn] of [['party', 'party', 'party'], ['item', 'item', 'item'], ['account', 'acct', 'acct'], ['job', 'job', 'job'], ['employee', 'emp', 'emp']]) if (a[arg]) { const v = resolve[fn](a[arg]); if (!v) return { error: 'No ' + (arg === 'party' ? 'customer or supplier' : arg) + ' matches "' + a[arg] + '".' }; P[key] = v; set[key] = v; }
    if (a.search) { P.q = String(a.search); set.q = P.q; } if (a.top) { P.top = String(Math.max(1, Math.min(200, +a.top | 0))); set.top = P.top; }
    let out; try { RS.clear(); out = spec.build(P, spec); } catch (e) { return { error: 'The report could not be built: ' + String(e.message || e).slice(0, 120) }; }
    if (!out) return { error: 'The report returned nothing. It may need a party, account, job or employee to be chosen.', needs: (spec.f || []).map(x => typeof x === 'string' ? x : x.k).filter(Boolean) };
    AG.ultra.reportParams[id] = set;
    const res = serial(id, spec, out, Math.max(5, Math.min(120, +a.max_rows || 40)));
    res.open_link = { label: '📊 Open ' + spec.t, route: 'rs:' + id }; return res;
  });

  /* a button link opened from the chat uses the same filters the agent ran with (once) */
  if (RS && RS.open && !RS.open._ultra) { const o = RS.open; RS.open = (id, p, keep) => { const x = AG.ultra.reportParams[id]; if (x) delete AG.ultra.reportParams[id]; return o(id, Object.assign({}, x || {}, p || {}), keep); }; RS.open._ultra = 1; }

  /* ───────── screens ───────── */
  const NAMES = { reports: 'rs', report: 'rs', 'accounting books': 'books', books: 'books', briefing: 'briefing', 'daily briefing': 'briefing', 'transaction explorer': 'txn', explorer: 'txn', guide: 'guide', 'user guide': 'guide', dashboard: 'dashboard', settings: 'settings', 'trial balance': 'tb', ledger: 'ledger', 'health check': 'health', guardian: 'guardian' };
  reg('open_screen', 'Give the person a button that opens a screen of the system (it does not change any data). screen is a screen id or name such as sales, purchases, jobs, payroll, expenses, chqdesk, books, briefing, guide. To open a specific report give report_id (from list_reports) instead.', { screen: { type: 'string' }, report_id: { type: 'string' } }, '', a => {
    if (a.report_id) { const spec = RS && RS.R[lc(a.report_id)]; if (!spec) return { error: 'No report with id "' + a.report_id + '".' }; return { opened: spec.t, open_link: { label: '📊 Open ' + spec.t, route: 'rs:' + spec.id } }; }
    const s = lc(a.screen).trim(), id = NAMES[s] || (E.R && E.R[s] ? s : (Object.keys(E.R || {}).find(k => lc(E.R[k].title) === s || lc(E.R[k].title).includes(s)) || ''));
    if (!id || !E.R[id]) return { error: 'There is no screen called "' + a.screen + '".', some_screens: E.N.filter(n => !n.only || n.only === E.role).slice(0, 40).map(n => n.id + ' = ' + n.label) };
    const g = E.groupOf ? E.groupOf(id) : ''; if (hidden(g)) return { error: 'This person\'s profile cannot open ' + g + '.' };
    return { opened: E.R[id].title, open_link: { label: 'Open ' + E.R[id].title, route: id } };
  });

  /* ───────── any data ───────── */
  const GROUP = c => /invoice|receipt|deliver|quote|^returns|salesret/i.test(c) ? 'Sales' : /purchase|payment|supplier/i.test(c) ? 'Purchases & Stock' : /^items$|stock|issue|bom|material|inventory/i.test(c) ? 'Purchases & Stock' : /^jobs|jobline|operation|production|wagelog|piece/i.test(c) ? 'Production' : /employee|wage|payroll|attend|advance|salary|epf|staff/i.test(c) ? 'People & Payroll' : /journal|coa|expense|cheque|voucher|loan|asset|budget|petty|cashcount|period/i.test(c) ? 'Accounting' : /^parties$/i.test(c) ? 'Sales' : '';
  const SECRET = /user|auth|key|secret|session|token|password|cfg|config|setting|sync|queue|memory/i;
  const MONEY = new Set(['amount', 'total', 'paid', 'gross', 'disc', 'value', 'fgValue', 'cost', 'price', 'rate', 'emi', 'limit', 'balance', 'netPay', 'wage', 'salary', 'net', 'basic', 'principal', 'interest', 'dr', 'cr', 'subtotal', 'tax']);
  const SKIP = new Set(['id', 'factoryId', 'createdAt', 'updatedAt', 'createdBy', 'updatedBy', '_i']);
  const cols = () => Object.keys(E.D || {}).filter(k => Array.isArray(E.D[k]) && !SECRET.test(k)).sort();
  reg('describe_data', 'What is stored in the system: each collection (invoices, purchases, parties, items, jobs, employees, cheques, journalEntries ...) with its record count and field names. Use it before query_records when you do not know the collection or field names. Fields that hold money are listed under money_fields (amounts shown in rupees).', {}, '', () => {
    const out = cols().filter(c => !hidden(GROUP(c))).map(c => { const rows = R(c); if (!rows.length) return null; const f = new Set(); rows.slice(0, 5).forEach(r => Object.keys(r).forEach(k => { if (!SKIP.has(k)) f.add(k); })); return { collection: c, records: rows.length, fields: [...f].slice(0, 22), money_fields: [...f].filter(k => MONEY.has(k)) }; }).filter(Boolean);
    return { collections: out, tip: 'Use query_records with filters like "status=Pending", "date>=2026-11-01", "total>50000", "name~tea". Dates are YYYY-MM-DD; amounts are in rupees.' };
  });
  const OPS = /^\s*([\w.]+)\s*(>=|<=|!=|=|>|<|~)\s*(.*?)\s*$/;
  const getv = (r, f) => f.split('.').reduce((o, k) => (o == null ? o : o[k]), r);
  const show = (k, v) => v == null ? '' : Array.isArray(v) ? '[' + v.length + ' items]' : typeof v === 'object' ? '{…}' : MONEY.has(k) && typeof v === 'number' ? rs(v) : v;
  reg('query_records', 'Read-only query over any collection (see describe_data): filter, sort, pick fields, group and total. filters is a list of strings like "status=Pending", "date>=2026-11-01", "total>50000", "partyId=<id>", "narr~tea" (~ means contains). Amounts in filters and results are in rupees. Use group_by with sum_field to total by a field (e.g. group_by "partyId", sum_field "total"). Returns at most 50 rows.', { collection: { type: 'string' }, filters: { type: 'array', items: { type: 'string' }, description: 'each like field>=value' }, fields: { type: 'array', items: { type: 'string' } }, sort_by: { type: 'string' }, sort_dir: { type: 'string', enum: ['asc', 'desc'] }, limit: { type: 'number' }, group_by: { type: 'string' }, sum_field: { type: 'string' } }, '', a => {
    const c = String(a.collection || ''); if (!cols().includes(c)) return { error: 'Unknown collection "' + c + '". Call describe_data.', collections: cols().slice(0, 40) };
    const g = GROUP(c); if (hidden(g)) return { error: 'This person\'s profile cannot see ' + g + ' information.' };
    let L = R(c).slice();
    for (const f of (Array.isArray(a.filters) ? a.filters : [])) {
      const m = OPS.exec(String(f)); if (!m) return { error: 'Bad filter "' + f + '". Use field=value, field>=value, field~text.' };
      let [, k, op, v] = m; v = v.replace(/^['"]|['"]$/g, ''); const num = MONEY.has(k.split('.').pop()) && isFinite(+v) ? Math.round(+v * 100) : (v !== '' && isFinite(+v) ? +v : null);
      L = L.filter(r => { const x = getv(r, k); if (op === '~') return lc(typeof x === 'object' ? JSON.stringify(x) : x).includes(lc(v)); if (op === '=') return num != null && typeof x === 'number' ? x === num : lc(x) === lc(v) || (typeof x === 'boolean' && String(x) === lc(v)); if (op === '!=') return num != null && typeof x === 'number' ? x !== num : lc(x) !== lc(v); const xv = typeof x === 'number' ? x : String(x == null ? '' : x), cv = typeof x === 'number' && num != null ? num : v; return op === '>' ? xv > cv : op === '>=' ? xv >= cv : op === '<' ? xv < cv : xv <= cv; });
    }
    if (a.group_by) {
      const m = {}; L.forEach(r => { const k = String(getv(r, a.group_by) == null ? '(none)' : getv(r, a.group_by)), o = m[k] || (m[k] = { count: 0, sum: 0 }); o.count++; if (a.sum_field) o.sum += +getv(r, a.sum_field) || 0; });
      const money = a.sum_field && MONEY.has(a.sum_field), nameOf = k => (a.group_by === 'partyId' ? (R('parties').find(p => p.id === k) || {}).name : '') || '';
      const groups = Object.entries(m).map(([k, o]) => Object.assign({ [a.group_by]: k }, nameOf(k) ? { name: nameOf(k) } : {}, { count: o.count }, a.sum_field ? { ['sum_' + a.sum_field]: money ? rs(o.sum) : Math.round(o.sum * 100) / 100 } : {})).sort((x, y) => a.sum_field ? y['sum_' + a.sum_field] - x['sum_' + a.sum_field] : y.count - x.count).slice(0, 40);
      return { collection: c, matched: L.length, groups };
    }
    if (a.sort_by) { const d = a.sort_dir === 'asc' ? 1 : -1; L.sort((x, y) => { const p = getv(x, a.sort_by), q = getv(y, a.sort_by); return (p > q ? 1 : p < q ? -1 : 0) * d; }); }
    const lim = Math.max(1, Math.min(50, +a.limit || 20)), flds = Array.isArray(a.fields) && a.fields.length ? a.fields : [...new Set(L.slice(0, 5).flatMap(r => Object.keys(r)))].filter(k => !SKIP.has(k) && typeof (L.find(r => r[k] != null) || {})[k] !== 'object').slice(0, 10);
    const rows = L.slice(0, lim).map(r => { const o = {}; flds.forEach(k => { const v = show(k.split('.').pop(), getv(r, k)); o[k] = typeof v === 'string' ? v.slice(0, 80) : v; }); return o; });
    const pid = flds.includes('partyId'); if (pid) rows.forEach(o => { const p = R('parties').find(x => x.id === o.partyId); if (p) o.party = p.name; });
    return { collection: c, matched: L.length, returned: rows.length, amounts_in: 'Rs', rows };
  });

  /* ───────── calculator (no eval: a small, safe parser) ───────── */
  const calc = src => {
    const raw = String(src), s = (/[a-z]/i.test(raw.replace(/e[+-]?\d/gi, '')) ? raw : raw.replace(/,/g, '')).replace(/[×]/g, '*').replace(/÷/g, '/').replace(/\s+/g, ''); let i = 0;
    const FN = { round: (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n, abs: Math.abs, sqrt: Math.sqrt, min: Math.min, max: Math.max, floor: Math.floor, ceil: Math.ceil, pct: (a, b) => a / b * 100, avg: (...v) => v.reduce((p, q) => p + q, 0) / v.length, sum: (...v) => v.reduce((p, q) => p + q, 0) };
    const num = () => { const m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(s.slice(i)); if (!m) throw new Error('number expected at ' + i); i += m[0].length; return +m[0]; };
    const atom = () => {
      if (s[i] === '(') { i++; const v = expr(); if (s[i++] !== ')') throw new Error('missing )'); return v; }
      if (s[i] === '-') { i++; return -pow(); } if (s[i] === '+') { i++; return pow(); }
      const f = /^[a-z]+/i.exec(s.slice(i)); if (f) { const n = f[0].toLowerCase(); if (!FN[n]) throw new Error('unknown function ' + n); i += n.length; if (s[i++] !== '(') throw new Error('( expected'); const args = []; if (s[i] !== ')') { args.push(expr()); while (s[i] === ',') { i++; args.push(expr()); } } if (s[i++] !== ')') throw new Error('missing )'); return FN[n](...args); }
      return num();
    };
    const pow = () => { let v = atom(); while (s[i] === '^') { i++; v = Math.pow(v, atom()); } if (s[i] === '%') { i++; v = v / 100; } return v; };
    const term = () => { let v = pow(); while (s[i] === '*' || s[i] === '/') { const o = s[i++], r = pow(); if (o === '/' && r === 0) throw new Error('division by zero'); v = o === '*' ? v * r : v / r; } return v; };
    const expr = () => { let v = term(); while (s[i] === '+' || s[i] === '-') { const o = s[i++], r = term(); v = o === '+' ? v + r : v - r; } return v; };
    const v = expr(); if (i < s.length) throw new Error('unexpected "' + s[i] + '"'); return v;
  };
  AG.ultra.calc = calc;
  reg('calculate', 'Exact arithmetic. Use it for every sum, difference, percentage, ratio or average you need to state. Supports + - * / ^ % ( ) and round(x,n), min, max, abs, sqrt, avg, sum, pct(a,b) (= a/b*100). Write numbers without thousands separators inside function calls. Example: "round(pct(53528.67,199680),1)".', { expression: { type: 'string' } }, '', a => { try { const v = calc(a.expression); if (!isFinite(v)) return { error: 'The result is not a finite number.' }; return { expression: String(a.expression).slice(0, 120), result: Math.round(v * 1e6) / 1e6 }; } catch (e) { return { error: 'Cannot calculate: ' + e.message }; } }, ['expression']);

  /* ───────── how do I ... (the built-in User Guide) ───────── */
  const guide = () => { if (AG.ultra._g) return AG.ultra._g; const md = E.guideMD || ''; const secs = []; let cur = null; md.split('\n').forEach(l => { const h = /^(#{2,3})\s+(.*)/.exec(l); if (h) { cur = { title: h[2].replace(/\*/g, ''), body: '' }; secs.push(cur); } else if (cur) cur.body += l + '\n'; }); return (AG.ultra._g = secs); };
  const guideSearch = (q, n = 2) => { const w = tok(q).filter(x => !STOP.has(x) && !['how', 'do', 'does', 'did', 'would', 'should', 'where', 'when', 'why', 'system', 'erp'].includes(x)); if (!w.length) return []; return guide().map(s => { const t = tok(s.title), b = lc(s.body); let sc = 0; w.forEach(x => { if (t.includes(x)) sc += 4; else if (t.some(y => y.startsWith(x) || x.startsWith(y)) && x.length > 3) sc += 2; const m = b.split(x).length - 1; sc += Math.min(m, 4); }); return { s, sc }; }).filter(x => x.sc >= 3).sort((a, b) => b.sc - a.sc).slice(0, n); };
  reg('how_to', 'Look up how to do something in this system (post a purchase, record piece-rate wages, create a job, run payroll, handle a returned cheque, close the month ...) from the built-in User Guide. Returns the best matching guide sections.', { question: { type: 'string', description: 'the thing the person wants to do' } }, '', a => {
    const r = guideSearch(a.question || '', 2); if (!r.length) return { error: 'The User Guide has nothing on that. Say so, and suggest the person open the User Guide or ask the accountant.' };
    return { sections: r.map(x => ({ title: x.s.title, text: x.s.body.replace(/\n{2,}/g, '\n').trim().slice(0, 1800) })), open_link: { label: '📘 Open the User Guide', route: 'guide' } };
  }, ['question']);

  /* tool labels shown while the agent works */
  const L = AG.llm; if (L && L.STEP) Object.assign(L.STEP, { list_reports: 'Looked through the reports', run_report: 'Ran a report', open_screen: 'Prepared a screen link', describe_data: 'Checked what data exists', query_records: 'Queried records', calculate: 'Calculated', how_to: 'Searched the User Guide' });

  /* ───────── offline mode: reports and how-to ───────── */
  const kpiLine = out => (out.kpis || []).slice(0, 6).map(k => '<b>' + E.esc(strip(k[0])) + ':</b> ' + E.esc(strip(k[1]))).join(' · ');
  const reportAnswer = (q, t) => {
    if (!RS) return null; const words = tok(t).filter(x => !STOP.has(x)), asksReports = /\breports?\b|\bstatements?\b/.test(t);
    if (!asksReports) {   /* without the word "report", only a report's own name counts (never steal "who owes us" or "cash forecast") */
      const NAMEDS = [['profit and loss', 'pl'], ['p&l', 'pl'], ['p and l', 'pl'], ['balance sheet', 'bs'], ['trial balance', 'tb'], ['day book', 'daybook'], ['daybook', 'daybook'], ['cash flow statement', 'cf'], ['trading account', 'trading'], ['stock valuation', 'stockval'], ['receivables ageing', 'ar'], ['payables ageing', 'ap'], ['payroll register', 'payreg'], ['production account', 'mfg'], ['job costing', 'jobcost'], ['general ledger', 'gl'], ['aged receivables', 'ar'], ['ageing', 'ar'], ['aging', 'ar']];
      const hit = NAMEDS.find(n => t.includes(n[0]) && RS.R[n[1]] && specs().includes(RS.R[n[1]])); if (!hit) return null;
      return reportAnswer(q, t + ' report');
    }
    if (!words.length) {  /* "can you give me reports" -> a real menu, not a keyword guess */
      const by = {}; specs().forEach(s => (by[s.g] = by[s.g] || []).push(s)); const POP = ['pl', 'bs', 'tb', 'cf', 'ar', 'ap', 'stockval', 'salesmonth', 'jobcost', 'payreg', 'expense', 'daybook'];
      return { html: '<b>I can run any of ' + specs().length + ' reports.</b> The most used:<br>' + Object.keys(GN).filter(g => by[g]).map(g => '• <b>' + GN[g] + '</b> (' + by[g].length + '): ' + by[g].slice(0, 3).map(s => E.esc(s.t.replace(/\s*\(.*\)/, ''))).join(', ') + '…').join('<br>') + '<br><br>Tell me what you want to see - for example <i>profit and loss</i>, <i>who owes us</i>, <i>stock value</i> or <i>wages this month</i> - and I will run it. Or open one:', actions: POP.filter(id => RS.R[id]).slice(0, 8).map(id => ({ label: RS.R[id].t.replace(/\s*\(.*\)/, ''), route: 'rs:' + id })).concat([{ label: 'All reports', route: 'rs' }]) };
    }
    const m = findReports(t, 4); if (!m.length || (!asksReports && m[0].sc < 3)) return null;
    const top = m[0].s; let head = '';
    try { const saved = RS.P[top.id]; delete RS.P[top.id]; const P = JSON.parse(JSON.stringify(RS.params(top.id))); delete RS.P[top.id]; if (saved) RS.P[top.id] = saved; const pr = /last month/.test(t) ? periodRange('last_month') : /this year|year to date|ytd/.test(t) ? periodRange('this_year') : /today/.test(t) ? periodRange('today') : /this month|month/.test(t) ? periodRange('this_month') : null; if (pr) { P.from = pr[0]; P.to = pr[1]; P.asat = pr[1]; P.preset = 'cu'; } RS.clear(); const out = top.build(P, top); if (out && (out.kpis || []).length) head = '<b>' + E.esc(top.t) + '</b>' + (out.sub ? ' <span class="muted">' + E.esc(strip(out.sub)) + '</span>' : '') + '<br>' + kpiLine(out); } catch (e) { head = ''; }
    return { html: (head || ('Best match: <b>' + E.esc(top.t) + '</b> - ' + E.esc(top.d || ''))) + (m.length > 1 ? '<br><span class="muted">Related: ' + m.slice(1).map(x => E.esc(x.s.t)).join(' · ') + '</span>' : ''), actions: m.map(x => ({ label: x.s.t.replace(/\s*\(.*\)/, ''), route: 'rs:' + x.s.id })) };
  };
  const howAnswer = (q, t) => {
    if (!/^(how (do|can|should|to|would)|where (do|can|is|are)|steps (to|for)|what('| i)?s the (way|process|procedure))\b/.test(t) && !/\bhow to\b/.test(t)) return null;
    const r = guideSearch(t, 1); if (!r.length) return null; const x = r[0].s, body = x.body.replace(/\n{2,}/g, '\n').trim().slice(0, 900);
    return { html: '<b>' + E.esc(x.title) + '</b><br>' + (L && L.md ? L.md(body) : E.esc(body)), actions: [{ label: 'Open the User Guide', route: 'guide' }] };
  };
  const prevAsk = SN.ask;
  SN.ask = q => { const t = lc(q).trim(); if (t) { try { const r = howAnswer(q, t) || reportAnswer(q, t); if (r) return r; } catch (e) { console.error('Agent Ultra ask', e); } } return prevAsk(q); };
})(window.ERP);
