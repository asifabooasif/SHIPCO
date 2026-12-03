/* LEDGER HUB (v108) - the accounting structure of the Gem ERP, built on the factory's own ledger.
   Every figure is read straight from the posted journal entries (journalEntries), so every page here agrees with the Trial Balance.
   - Vouchers      : Payment F5 (ONE credit: the cash/bank account, one or MANY debits), Receipt F6 (ONE debit, one or many credits),
                     Contra F4, Journal F7, Sales F8, Purchases F9. Register of every voucher / entry with search; click = both sides.
   - All Ledgers   : EVERY ledger - chart-of-accounts ledgers AND every customer, supplier and employee (advance / loan) ledger - with opening,
                     debit, credit and closing, search by name / code / phone / group, period, favourite stars.
   - Ledger        : one ledger, every transaction with running balance (Dr / Cr), search inside the ledger, print, CSV.
   - Favourites    : your pinned pages (star in the page title) and your favourite ledgers.
   - Books Check   : proves the books balance (entries, trial balance, reversals, vouchers, ledger roll-up).
   Nothing here can change a posted entry: posting still goes through the factory posting engine (balanced, locked periods, reversal only). */
(E => {
  const esc = E.esc, m = E.m;
  const can = () => E.role === 'owner' || E.role === 'accountant';
  const LSG = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (x) { return d; } };
  const LSS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (x) { /* storage full or blocked */ } };
  const kP = () => 'erp_favp_' + (E.fid || ''), kL = () => 'erp_favl_' + (E.fid || '');

  /* ───────── navigation entries ───────── */
  const at = (id, n) => { if (!E.N.some(x => x.id === id)) E.N.push(n); };
  at('favs', { g: 'Overview', id: 'favs', ico: '★', label: 'Favourites' });
  at('vouchers', { g: 'Accounting', id: 'vouchers', ico: '🧾', label: 'Vouchers' });
  at('ledgers', { g: 'Accounting', id: 'ledgers', ico: '📚', label: 'All Ledgers' });
  at('ledgerbook', { g: 'Accounting', id: 'ledgerbook', ico: '📖', label: 'Ledger' });
  at('bookscheck', { g: 'Accounting', id: 'bookscheck', ico: '✅', label: 'Books Check' });

  /* ───────── state ───────── */
  const S = { q: '', grp: '', from: '', to: '', zero: true, fav: false, led: '', lq: '', lsq: '', vq: '', vsrc: '', vf: '', vt: '' };

  /* ───────── helpers ───────── */
  const TL = { asset: 'Assets', liability: 'Liabilities', equity: 'Equity / Capital', income: 'Income', expense: 'Expenses' };
  const SECN = { dm: 'Direct material', dl: 'Direct labour', oh: 'Factory overheads', contra: 'Overheads absorbed (contra)', loss: 'Factory losses', adm: 'Administrative', sel: 'Selling & distribution', fin: 'Finance costs', oth: 'Other' };
  const coa = () => E.rows('coa');
  const acc = c => E.acct(c);               /* chart-of-accounts ledger only (what journal lines point to) */
  /* ───── sub-ledgers: every customer, supplier and employee is a ledger too (key 'P:<partyId>' / 'E:<employeeId>') ───── */
  const G_CUS = 'Customers (receivables)', G_SUP = 'Suppliers (payables)', G_BOTH = 'Customers & suppliers (both)', G_EMP = 'Employees (advances & loans)';
  let SC = { t: 0, list: null, map: null, bal: {} };
  const resetCache = () => { SC = { t: 0, list: null, map: null, bal: {} }; };
  function subs() {
    if (SC.list && Date.now() - SC.t < 1500) return SC;
    const out = [];
    E.rows('parties').forEach(p => { const t = p.type === 'Supplier' ? 'Supplier' : p.type === 'Customer' ? 'Customer' : 'Both'; out.push({ code: 'P:' + p.id, sub: 'party', pid: p.id, ptype: t, name: p.name || '(no name)', ref: p.code || '', phone: p.phone || '', inactive: p.active === false, type: t === 'Supplier' ? 'liability' : 'asset', grp: t === 'Supplier' ? G_SUP : t === 'Customer' ? G_CUS : G_BOTH }); });
    E.rows('employees').forEach(e => out.push({ code: 'E:' + e.id, sub: 'emp', eid: e.id, name: e.name || '(no name)', ref: e.code || '', phone: e.phone || '', inactive: e.active === false, type: 'asset', grp: G_EMP }));
    SC = { t: Date.now(), list: out, map: new Map(out.map(x => [x.code, x])), bal: {} };
    return SC;
  }
  const led = c => acc(c) || subs().map.get(c);   /* any ledger: chart-of-accounts OR customer / supplier / employee */
  const disp = a => a.sub ? (a.ref || a.code.slice(2)) : a.code;
  const nm = c => { const a = led(c); return a ? a.name : c; };
  const full = c => { const a = led(c); return a ? disp(a) + ' · ' + a.name : c; };
  const grpOf = a => a.sub ? a.grp : (a.bank || a.code === '1000' || a.code === '1010') ? 'Assets › Cash & Bank' : (TL[a.type] || 'Other') + (a.type === 'expense' && a.nature && SECN[a.nature] ? ' › ' + SECN[a.nature] : '');
  const cmp = (a, b) => (a.date || '').localeCompare(b.date || '') || String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || (a._i - b._i);
  const ents = () => E.rows('journalEntries').map((j, i) => Object.assign({ _i: i }, j)).filter(j => (j.lines || []).length).sort(cmp);
  const side = v => v === 0 ? '0.00' : m(Math.abs(v)).replace(/^Rs\s*/, '') + (v > 0 ? ' Dr' : ' Cr');
  const num = c => (c / 100).toFixed(2);
  const today = () => E.today();
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const T = (h, rows, foot) => `<div class="tw"><table><thead><tr>${h.map(x => `<th class="${x[1] ? 'r' : ''}">${esc(x[0])}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${h.length}" class="muted">Nothing found</td></tr>`}${foot || ''}</tbody></table></div>`;
  const chk = (ok, text) => `<div class="${ok ? 'ok' : 'bad'}" style="margin:8px 0">${ok ? '✔' : '✖'} ${text}</div>`;
  const dnature = a => !!a && (a.type === 'asset' || a.type === 'expense');
  const rangeText = () => (S.from || S.to) ? (S.from || 'start') + ' to ' + (S.to || 'today') : 'All dates';

  /* Opening (before "from"), debit and credit in the period, for every account, in one pass over the journal */
  function balances(from, to) {
    const out = {};
    E.rows('journalEntries').forEach(j => {
      const d = j.date || '';
      const before = from && d < from, inside = (!from || d >= from) && (!to || d <= to);
      if (!before && !inside) return;
      (j.lines || []).forEach(l => {
        const x = out[l.acc] || (out[l.acc] = { op: 0, dr: 0, cr: 0 });
        if (before) x.op += (l.dr || 0) - (l.cr || 0);
        else { x.dr += l.dr || 0; x.cr += l.cr || 0; }
      });
    });
    return out;
  }

  function subBalances(from, to) {
    const key = (from || '') + '|' + (to || ''); const c = subs(); if (c.bal[key]) return c.bal[key];
    const out = {}; c.list.forEach(a => { const b = subBook(a, from, to); out[a.code] = { op: b.op, dr: b.td, cr: b.tc }; });
    return (c.bal[key] = out);
  }
  /* One ledger: opening, every line with a running balance (+ = debit, - = credit), totals, closing */
  function subBook(a, from, to) {
    let op = 0, td = 0, tc = 0, run = 0; const rows = [];
    if (a.sub === 'party') {
      const L = E.partyLedger ? E.partyLedger(a.pid, from || '', to || '') : { open: 0, rows: [], dr: 0, cr: 0, close: 0 };
      L.rows.forEach(r => rows.push({ j: { id: '', date: r.date, no: r.no, ref: r.ref, narr: r.desc || r.ref, _type: r.type }, dr: r.dr, cr: r.cr, bal: r.bal, part: [r.ref, r.desc].filter(Boolean).join(' · ') || r.type, job: '' }));
      return { op: L.open, td: L.dr, tc: L.cr, closing: L.close, rows };
    }
    /* employee: advances and staff loans (account 1250): given = debit, recovered / repaid = credit */
    const ev = (E.empLedgerEvents ? E.empLedgerEvents(a.eid) : []).map(x => Object.assign({ amt: (x.adv || 0) + (x.loan || 0) }, x)).filter(x => x.amt);
    ev.forEach(x => { if (from && x.d < from) op += x.amt; });
    run = op;
    ev.forEach(x => { if ((from && x.d < from) || (to && x.d > to)) return; const dr = x.amt > 0 ? x.amt : 0, cr = x.amt < 0 ? -x.amt : 0; td += dr; tc += cr; run += x.amt; rows.push({ j: { id: '', date: x.d, no: '', ref: x.t, narr: x.t, _type: x.k }, dr, cr, bal: run, part: x.t || x.k, job: '' }); });
    return { op, td, tc, closing: run, rows };
  }
  function book(code, from, to) {
    const sa = subs().map.get(code); if (sa) return subBook(sa, from, to);
    let op = 0, td = 0, tc = 0, run = 0;
    const rows = [];
    const list = ents();
    list.forEach(j => {
      const d = j.date || '';
      if (!(j.lines || []).some(l => l.acc === code)) return;
      if (from && d < from) { (j.lines || []).forEach(l => { if (l.acc === code) op += (l.dr || 0) - (l.cr || 0); }); }
    });
    run = op;
    list.forEach(j => {
      const d = j.date || '';
      if ((from && d < from) || (to && d > to)) return;
      const lines = (j.lines || []).filter(l => l.acc === code && ((l.dr || 0) || (l.cr || 0)));
      if (!lines.length) return;
      const others = [...new Set((j.lines || []).filter(l => l.acc !== code).map(l => nm(l.acc)))];
      const pp = jeParties(j).map(p => p.name), who = pp.length ? ' [' + pp.join(', ') + ']' : '';
      const part = (others.length === 0 ? '(same ledger)' : others.length <= 2 ? others.join(', ') : others.slice(0, 2).join(', ') + ' +' + (others.length - 2) + ' more') + who;
      lines.forEach(l => {
        td += l.dr || 0; tc += l.cr || 0; run += (l.dr || 0) - (l.cr || 0);
        rows.push({ j, dr: l.dr || 0, cr: l.cr || 0, bal: run, part, job: l.job || '' });
      });
    });
    return { op, td, tc, closing: run, rows };
  }

  /* ───────── favourites ───────── */
  const DEF_P = ['vouchers', 'ledgers', 'ledgerbook', 'books', 'tb', 'journal', 'sales', 'purchases', 'expenses'];
  const favP = () => { const l = LSG(kP(), null); return (Array.isArray(l) ? l : DEF_P).filter(id => E.R[id] && id !== 'favs'); };
  const favL = () => { const l = LSG(kL(), []); return (Array.isArray(l) ? l : []).filter(c => led(c)); };
  const curId = () => location.hash.replace(/^#\/?/, '') || 'dashboard';
  const PD = { vouchers: 'Payment, Receipt, Contra, Journal', ledgers: 'Every ledger with balances', ledgerbook: 'All transactions of one ledger', books: 'Day Book, Cash Book, Bank Book', tb: 'Trial balance', journal: 'Journal entries', sales: 'Deliveries, invoices, receipts', purchases: 'Bills and supplier payments', expenses: 'Daily expenses', bookscheck: 'Prove the books balance', reports: 'Financial reports', txn: 'Search every transaction' };

  /* ───────── 1. VOUCHERS ───────── */
  const SRC = { voucher: 'Voucher', manual: 'Journal', sale: 'Sales', purchase: 'Purchase', payroll: 'Payroll', expense: 'Expense', petty: 'Petty cash', reversal: 'Reversal', opening: 'Opening', asset: 'Asset', production: 'Production', issue: 'Material issue', release: 'Release', adjust: 'Adjustment', loan: 'Loan', cheque: 'Cheque', receipt: 'Receipt', stock: 'Stock' };
  const srcName = j => SRC[j.source || 'manual'] || String(j.source || 'manual').replace(/^./, c => c.toUpperCase());
  let VC = { n: -1, last: '', map: null };
  const vrec = j => { const r = E.rows('vouchers'), last = r.length ? r[r.length - 1].id + (r[r.length - 1].cancelled ? 'x' : '') : ''; if (!VC.map || VC.n !== r.length || VC.last !== last) { VC = { n: r.length, last, map: new Map(r.map(v => [v.jeId, v])) }; } return VC.map.get(j.id); };
  const vkind = j => { if (j._type) return j._type; const v = vrec(j); return v ? ({ payment: 'Payment', receipt: 'Receipt', transfer: 'Contra' }[v.kind] || 'Voucher') : srcName(j); };
  const tot = j => (j.lines || []).reduce((s, l) => s + (l.dr || 0), 0);
  /* journal entry -> customers / suppliers (through the document that posted it: invoice, bill, receipt, payment, delivery, cheque) */
  let JP = { t: 0, m: null };
  function jeParties(j) {
    if (!j || !j.id) return [];
    if (!JP.m || Date.now() - JP.t > 1500) {
      const m = {}, byNo = {}; ['invoices', 'purchases', 'receipts', 'payments', 'deliveries', 'cheques'].forEach(c => E.rows(c).forEach(r => { if (r.jeId && r.partyId) (m[r.jeId] || (m[r.jeId] = new Set())).add(r.partyId); }));
      E.rows('journalEntries').forEach(x => { if (x.no) byNo[x.no] = x; });
      JP = { t: Date.now(), m, byNo };
    }
    let set = JP.m[j.id];
    if (!set && j.source === 'reversal') { const o = JP.byNo[j.ref]; if (o) set = JP.m[o.id]; }
    return set ? [...set].filter(id => subs().map.has('P:' + id)).map(id => subs().map.get('P:' + id)) : [];
  };
  const partyText = j => jeParties(j).map(p => p.name + ' ' + p.ref).join(' ').toLowerCase();
  const matchQ = (j, q) => {
    if (!q) return true;
    const s = q.toLowerCase().trim();
    if ([j.no, j.ref, j.narr, j.source, j.date, j._type].some(x => String(x || '').toLowerCase().includes(s))) return true;
    if (partyText(j).includes(s)) return true;
    if ((j.lines || []).some(l => (l.acc + ' ' + nm(l.acc)).toLowerCase().includes(s) || (l.job && String(l.job).toLowerCase().includes(s)))) return true;
    const n = parseFloat(s.replace(/,/g, '')); if (!isNaN(n) && /^[\d.,]+$/.test(s)) { const c = Math.round(n * 100); return (j.lines || []).some(l => l.dr === c || l.cr === c) || tot(j) === c; }
    return false;
  };
  const vlist = () => {
    const L = ents().filter(j => (!S.vsrc || (S.vsrc === 'reversed' ? j.reversedBy : (j.source || 'manual') === S.vsrc)) && (!S.vf || j.date >= S.vf) && (!S.vt || j.date <= S.vt) && matchQ(j, S.vq)).reverse();
    const rows = L.slice(0, 300).map(j => `<tr style="cursor:pointer;${j.reversedBy ? 'opacity:.6' : ''}" data-a="lhEntry" data-id="${j.id}"><td>${j.date}</td><td><b>${esc(j.no || '')}</b></td><td><span class="tag">${esc(vkind(j))}</span>${j.reversedBy ? ' <span class="tag">reversed</span>' : ''}</td><td>${esc(j.narr || j.ref || '')}${jeParties(j).length ? ' <span class="tag">' + esc(jeParties(j).map(p => p.name).join(', ')) + '</span>' : ''}</td><td class="muted">${esc([...new Set((j.lines || []).map(l => nm(l.acc)))].slice(0, 3).join(', '))}${new Set((j.lines || []).map(l => l.acc)).size > 3 ? '…' : ''}</td><td class="r">${m(tot(j))}</td></tr>`);
    return T([['Date'], ['Entry'], ['Type'], ['Narration'], ['Ledgers'], ['Amount', 1]], rows) + `<div class="muted" style="margin-top:6px">${L.length} entr${L.length === 1 ? 'y' : 'ies'}${L.length > 300 ? ' (latest 300 shown, narrow the search for the rest)' : ''}. Click a line to see both sides of the entry.</div>`;
  };
  const tile = (key, title, desc, a, id) => `<button class="card" style="text-align:left;cursor:pointer;margin:0" data-a="${a}"${id ? ` data-id="${id}"` : ''}><b>${title} <kbd style="font-size:11px;border:1px solid #999;border-radius:4px;padding:0 4px">${key}</kbd></b><div class="muted" style="font-size:12.5px;margin-top:4px">${desc}</div></button>`;
  E.route('vouchers', 'Vouchers', () => `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:12px">
      ${tile('F5', 'Payment', 'Money paid out. ONE credit (cash / bank) and one or many debit lines.', 'vNew', 'payment')}
      ${tile('F6', 'Receipt', 'Money received. ONE debit (cash / bank) and one or many credit lines.', 'vNew', 'receipt')}
      ${tile('F4', 'Contra', 'Cash to bank, bank to cash, bank to bank.', 'trNew')}
      ${tile('F7', 'Journal', 'Adjust between ledgers without cash. Debits must equal credits.', 'newJV')}
      ${tile('F8', 'Sales', 'Delivery, invoice and customer receipts.', 'lhGo', 'sales')}
      ${tile('F9', 'Purchases', 'Supplier bills and payments.', 'lhGo', 'purchases')}
    </div>
    <p class="muted">Customer money, supplier bills, wages and stock accounts are kept by their own screens (so receivables, payables and stock always agree with the ledger); a voucher cannot touch those control accounts. Every voucher shows its debit and credit and cannot post unless they are equal.</p>
    <div class="bar" style="flex-wrap:wrap"><input class="fs" style="min-width:240px" data-f="lh.vq" placeholder="Search entry no, narration, ledger, job, amount…" value="${esc(S.vq)}">
      <select class="fs" data-f="lh.vsrc"><option value="">All types</option>${[...new Set(E.rows('journalEntries').map(j => j.source || 'manual'))].sort().map(x => `<option value="${esc(x)}" ${S.vsrc === x ? 'selected' : ''}>${esc(SRC[x] || x)}</option>`).join('')}<option value="reversed" ${S.vsrc === 'reversed' ? 'selected' : ''}>Reversed entries</option></select>
      <input class="fs" type="date" data-f="lh.vf" value="${S.vf}" title="From"><input class="fs" type="date" data-f="lh.vt" value="${S.vt}" title="To">
      <span class="gap"></span><button class="btn" data-a="lhVcsv">⬇ CSV</button></div>
    <div id="lhv">${vlist()}</div>`);
  E.A.lhGo = id => { location.hash = id; };
  E.A.lhVcsv = () => {
    const rows = [['Date', 'Entry', 'Type', 'Narration', 'Customer / supplier', 'Ledger', 'Debit', 'Credit']];
    ents().filter(j => (!S.vsrc || (S.vsrc === 'reversed' ? j.reversedBy : (j.source || 'manual') === S.vsrc)) && (!S.vf || j.date >= S.vf) && (!S.vt || j.date <= S.vt) && matchQ(j, S.vq)).forEach(j => j.lines.forEach(l => { if (l.dr || l.cr) rows.push([j.date, j.no || '', vkind(j), j.narr || j.ref || '', jeParties(j).map(p => p.name).join('; '), full(l.acc), l.dr ? num(l.dr) : '', l.cr ? num(l.cr) : '']); }));
    E.download('vouchers.csv', rows.map(r => r.map(E.csvCell).join(',')).join('\n'), 'text/csv');
  };

  /* entry viewer: both sides of any entry */
  E.A.lhEntry = id => {
    const j = E.D.journalEntries.find(x => x.id === id); if (!j) return E.toast('Entry not found', 'error');
    const ls = (j.lines || []).filter(l => l.dr || l.cr), D = ls.reduce((s, l) => s + (l.dr || 0), 0), C = ls.reduce((s, l) => s + (l.cr || 0), 0);
    const v = vrec(j), orig = E.D.journalEntries.find(x => x.no && x.no === j.ref && j.source === 'reversal');
    const by = j.reversedBy ? E.D.journalEntries.find(x => x.no === j.reversedBy) : null;
    const btns = (v && !v.cancelled && can() ? `<button class="btn" data-a="vPrint" data-id="${v.id}">🖨 Print voucher</button><button class="btn d" data-a="vCancel" data-id="${v.id}">Cancel voucher</button>` : '');
    E.modal((vkind(j)) + ' · ' + (j.no || ''), `
      <p><b>${j.date}</b> · <span class="tag">${esc(srcName(j))}</span>${j.reversedBy ? ` · <span class="tag">reversed by ${esc(j.reversedBy)}</span>` : ''}${orig ? ` · <span class="tag">reverses ${esc(orig.no)}</span>` : ''}</p>
      <p>${esc(j.narr || '')}${j.ref ? `<br><span class="muted">Ref: ${esc(j.ref)}</span>` : ''}</p>
      ${jeParties(j).length ? `<p>Customer / supplier: ${jeParties(j).map(p => `<a href="#" data-a="lhOpen" data-id="${esc(p.code)}"><b>${esc(p.name)}</b></a>`).join(', ')}</p>` : ''}
      ${T([['Ledger'], ['Job / note'], ['Debit', 1], ['Credit', 1]], ls.map(l => `<tr><td><a href="#" data-a="lhOpen" data-id="${esc(l.acc)}">${esc(full(l.acc))}</a></td><td class="muted">${esc([l.job, l.cat, l.head].filter(Boolean).join(' · '))}</td><td class="r">${l.dr ? m(l.dr) : ''}</td><td class="r">${l.cr ? m(l.cr) : ''}</td></tr>`), `<tr><td colspan="2"><b>Total</b></td><td class="r"><b>${m(D)}</b></td><td class="r"><b>${m(C)}</b></td></tr>`)}
      ${chk(D === C, D === C ? 'Debits equal credits' : 'Debits and credits differ')}
      ${j.source && j.source !== 'manual' && j.source !== 'voucher' && !j.reversedBy ? '<p class="muted">This entry belongs to a document (' + esc(srcName(j)) + '). To undo it, cancel the document on its own screen so the records stay exact.</p>' : ''}
      ${by ? `<p class="muted">Reversal entry: ${esc(by.no)} dated ${by.date}.</p>` : ''}`,
      `<button class="btn" data-a="close">Close</button>${btns}`, 1);
  };

  /* ───────── 2. ALL LEDGERS ───────── */
  /* every ledger there is: chart of accounts + every customer, supplier and employee */
  const allLedgers = () => coa().slice().sort((a, b) => a.code.localeCompare(b.code)).concat(subs().list.slice().sort((a, b) => a.grp.localeCompare(b.grp) || a.name.localeCompare(b.name)));
  const hay = a => (disp(a) + ' ' + a.name + ' ' + (a.phone || '') + ' ' + grpOf(a)).toLowerCase();
  const tokensMatch = (a, q) => !q || q.split(/\s+/).filter(Boolean).every(t => hay(a).includes(t));
  function allRows() {
    const B = balances(S.from, S.to), SB = subBalances(S.from, S.to), q = S.q.toLowerCase().trim(), fav = new Set(favL());
    return allLedgers().filter(a => {
      const x = (a.sub ? SB[a.code] : B[a.code]) || { op: 0, dr: 0, cr: 0 };
      if (!q && !S.zero && !x.op && !x.dr && !x.cr) return false;   /* a typed search always finds the ledger, even with no transactions */
      if (S.grp && grpOf(a) !== S.grp) return false;
      if (S.fav && !fav.has(a.code)) return false;
      return tokensMatch(a, q);
    }).sort((a, b) => grpOf(a).localeCompare(grpOf(b)) || (a.sub ? a.name.localeCompare(b.name) : a.code.localeCompare(b.code))).map(a => ({ a, x: (a.sub ? SB[a.code] : B[a.code]) || { op: 0, dr: 0, cr: 0 }, fav: fav.has(a.code) }));
  }
  /* customer / supplier / employee ledgers are a breakdown of control accounts; prove that they add up to them */
  function reconLines() {
    const SB = subBalances('', ''), cl = a => { const x = SB[a.code] || { op: 0, dr: 0, cr: 0 }; return x.op + x.dr - x.cr; };
    const sum = test => subs().list.filter(test).reduce((t, a) => t + cl(a), 0), bal = c => acc(c) ? E.bal(c) : 0, out = [];
    const hasBoth = subs().list.some(a => a.ptype === 'Both');
    const row = (label, subT, ctrlT, ctrlName) => { const ok = subT === ctrlT; out.push(chk(ok, ok ? label + ': ' + side(subT) + ' = ' + ctrlName + ' (agrees)' : label + ': ledgers add up to ' + side(subT) + ' but ' + ctrlName + ' is ' + side(ctrlT) + ' - difference ' + m(Math.abs(subT - ctrlT)) + '. Open Health Check / Books Check.')); };
    if (hasBoth) row('All customer and supplier ledgers', sum(a => a.sub === 'party'), (bal('1200') - bal('2400')) - (bal('2000') - bal('1260')), '1200 Receivables - 2400 Customer advances - (2000 Payables - 1260 Supplier advances)');
    else { row('Customer ledgers', sum(a => a.sub === 'party' && a.ptype === 'Customer'), bal('1200') - bal('2400'), '1200 Receivables less 2400 Customer advances'); row('Supplier ledgers', sum(a => a.sub === 'party' && a.ptype === 'Supplier'), -(bal('2000') - bal('1260')), '2000 Payables less 1260 Supplier advances'); }
    if (acc('1250')) row('Employee advance & loan ledgers', sum(a => a.sub === 'emp'), bal('1250'), '1250 Employee Advances');
    return out.join('');
  }
  const ltable = () => {
    const R = allRows(); let cd = 0, cc = 0;
    const rows = R.map(({ a, x, fav }) => { const cl = x.op + x.dr - x.cr; if (!a.sub) { if (cl > 0) cd += cl; else cc += -cl; } return `<tr style="cursor:pointer" data-a="lhOpen" data-id="${esc(a.code)}"><td data-a="lhFav" data-id="${esc(a.code)}" style="width:28px;font-size:16px;color:${fav ? '#d4a017' : '#aaa'}" title="${fav ? 'Remove from' : 'Add to'} favourites">${fav ? '★' : '☆'}</td><td>${esc(disp(a))}</td><td><b>${esc(a.name)}</b>${a.inactive ? ' <span class="tag">inactive</span>' : ''}</td><td class="muted">${esc(grpOf(a))}</td><td class="r">${x.op ? side(x.op) : ''}</td><td class="r">${x.dr ? m(x.dr) : ''}</td><td class="r">${x.cr ? m(x.cr) : ''}</td><td class="r"><b>${side(cl)}</b></td></tr>`; });
    const foot = `<tr style="background:var(--s2);font-weight:700"><td></td><td colspan="3">Total (${R.length} ledgers, ${R.filter(r => r.a.sub).length} of them customer / supplier / employee)</td><td></td><td></td><td></td><td class="r">${m(cd)} Dr / ${m(cc)} Cr</td></tr>`;
    const allDates = !S.from && !S.to && !S.q && !S.grp && !S.fav && S.zero;
    return T([[''], ['Code'], ['Ledger'], ['Group'], ['Opening', 1], ['Debit', 1], ['Credit', 1], ['Closing', 1]], rows, foot) + (!S.from && !S.to ? reconLines() : '') + (allDates ? chk(cd === cc, cd === cc ? 'Chart-of-accounts ledgers together: total debit balances equal total credit balances (' + m(cd) + '). Customer, supplier and employee ledgers are the breakdown of control accounts and are not added a second time.' : 'Debit balances ' + m(cd) + ' and credit balances ' + m(cc) + ' differ - open Books Check') : '');
  };
  E.route('ledgers', 'All Ledgers', () => `
    <div class="bar" style="flex-wrap:wrap"><input class="fs" style="min-width:240px" data-f="lh.q" placeholder="Search any ledger: account, customer, supplier, employee, phone, group…" value="${esc(S.q)}">
      <select class="fs" data-f="lh.grp"><option value="">All groups</option>${[...new Set(allLedgers().map(grpOf))].sort().map(g => `<option ${S.grp === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <input class="fs" type="date" data-f="lh.from" value="${S.from}" title="From"><input class="fs" type="date" data-f="lh.to" value="${S.to}" title="To">
      <button class="btn sm" data-a="lhPer" data-id="all">All dates</button><button class="btn sm" data-a="lhPer" data-id="mtd">This month</button><button class="btn sm" data-a="lhPer" data-id="fy">This year</button>
      <label class="muted"><input type="checkbox" data-f="lh.zero" ${S.zero ? 'checked' : ''}> show empty</label><label class="muted"><input type="checkbox" data-f="lh.fav" ${S.fav ? 'checked' : ''}> ★ favourites only</label>
      <span class="gap"></span><button class="btn" data-a="lhAllCsv">⬇ CSV (all ledgers)</button></div>
    <p class="muted">${rangeText()}. Click a ledger to see every transaction; click the star to add it to your Favourites.</p><div id="lhl">${ltable()}</div>`);
  E.A.lhAllCsv = () => {
    const rows = [['Code', 'Ledger', 'Group', 'Opening (+Dr/-Cr)', 'Debit', 'Credit', 'Closing (+Dr/-Cr)']];
    allRows().forEach(({ a, x }) => rows.push([disp(a), a.name, grpOf(a), num(x.op), num(x.dr), num(x.cr), num(x.op + x.dr - x.cr)]));
    E.download('all-ledgers.csv', rows.map(r => r.map(E.csvCell).join(',')).join('\n'), 'text/csv');
  };
  E.A.lhPer = id => {
    const t = today();
    if (id === 'all') { S.from = ''; S.to = ''; } else if (id === 'mtd') { S.from = t.slice(0, 8) + '01'; S.to = t; }
    else { const fm = Math.min(12, Math.max(1, parseInt(E.setting && E.setting('fyMonth')) || 1)), y = +t.slice(0, 4), mo = +t.slice(5, 7); S.from = (mo >= fm ? y : y - 1) + '-' + String(fm).padStart(2, '0') + '-01'; S.to = t; }
    E.go();
  };
  E.A.lhOpen = (id, ev) => { if (ev && ev.preventDefault) ev.preventDefault(); if (!led(id)) return; S.led = id; S.lsq = ''; E.closeM(); if (curId() === 'ledgerbook') E.go(); else location.hash = 'ledgerbook'; };
  E.A.lhFav = (id, ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); const l = favL(), i = l.indexOf(id); if (i < 0) l.push(id); else l.splice(i, 1); LSS(kL(), l); E.go(); };

  /* ───────── 3. LEDGER (one ledger, every transaction) ───────── */
  const lopts = () => allLedgers().map(a => `<option value="${esc(full(a.code))}"></option>`).join('');
  /* clickable search results under the search box (works on phones, where a plain drop-down list is unreliable) */
  const lres = q => { q = (q || '').toLowerCase().trim(); if (!q) return ''; const cur = led(S.led); if (cur && full(cur.code).toLowerCase() === q) return ''; const L = allLedgers().filter(a => tokensMatch(a, q)); return L.length ? `<div class="card" style="margin:6px 0;padding:6px 10px;max-height:280px;overflow:auto">${L.slice(0, 60).map(a => `<div style="padding:4px 0;cursor:pointer;border-bottom:1px solid var(--s2)" data-a="lhOpen" data-id="${esc(a.code)}"><b>${esc(a.name)}</b> <span class="muted">${esc(disp(a))} · ${esc(grpOf(a))}${a.phone ? ' · ' + esc(a.phone) : ''}</span></div>`).join('')}${L.length > 60 ? `<div class="muted">${L.length - 60} more - keep typing to narrow down</div>` : ''}</div>` : '<div class="muted" style="margin:6px 0">No ledger matches. Customers and suppliers are added in Parties, employees in Employees.</div>'; };
  function lbody() {
    const a = led(S.led); if (!a) return '';
    const b = book(S.led, S.from, S.to), q = S.lsq.toLowerCase().trim();
    const view = b.rows.filter(r => !q || matchQ(r.j, q) || r.part.toLowerCase().includes(q) || (r.dr && num(r.dr).includes(q)) || (r.cr && num(r.cr).includes(q)));
    const rows = view.slice(0, 3000).map(r => `<tr style="${r.j.id ? 'cursor:pointer;' : ''}${r.j.reversedBy ? 'opacity:.6' : ''}" ${r.j.id ? `data-a="lhEntry" data-id="${r.j.id}"` : ''}><td>${r.j.date}</td><td>${esc(r.part)}<div class="muted" style="font-size:11.5px">${esc((r.j.narr || r.j.ref || '').slice(0, 100))}${r.job ? ' · ' + esc(r.job) : ''}</div></td><td><span class="tag">${esc(vkind(r.j))}</span></td><td>${esc(r.j.no || '')}</td><td class="r">${r.dr ? m(r.dr) : ''}</td><td class="r">${r.cr ? m(r.cr) : ''}</td><td class="r">${side(r.bal)}</td></tr>`);
    const head = `<tr style="background:var(--s2)"><td colspan="4"><b>Opening balance</b></td><td></td><td></td><td class="r"><b>${side(b.op)}</b></td></tr>`;
    const foot = `<tr style="font-weight:700;background:var(--s2)"><td colspan="4">Total for the period</td><td class="r">${m(b.td)}</td><td class="r">${m(b.tc)}</td><td></td></tr><tr style="font-weight:700"><td colspan="4">Closing balance</td><td></td><td></td><td class="r">${side(b.closing)}</td></tr>`;
    let agree = '';
    if (a.sub) {
      const SB = subBalances(S.from, S.to)[a.code] || { op: 0, dr: 0, cr: 0 };
      agree = chk(SB.op + SB.dr - SB.cr === b.closing, 'Closing balance agrees with this ' + (a.sub === 'emp' ? 'employee' : (a.ptype === 'Supplier' ? 'supplier' : 'customer')) + '\'s own records') + `<p class="muted">${a.sub === 'emp' ? 'Advances and staff loans (ledger 1250): given = debit, recovered or repaid = credit. For wages earned and paid, open the <a href="#empledger">Employee Ledger</a>.' : 'Same figures as the Statement in Parties and the Party Ledger in the Report Center. Debit balance = they owe us; credit balance = we owe them (or they hold credit with us).'}</p>`;
    } else if (!S.to) { const eb = E.bal(S.led), mine = dnature(a) ? b.closing : -b.closing; agree = chk(eb === mine, eb === mine ? 'Closing balance agrees with the Trial Balance (' + m(Math.abs(eb)) + ')' : 'Closing balance differs from the Trial Balance - open Books Check'); }
    return `<div class="kp">${E.kpi('Opening', side(b.op))}${E.kpi('Debit', m(b.td))}${E.kpi('Credit', m(b.tc))}${E.kpi('Closing', side(b.closing))}</div>`
      + T([['Date'], ['Particulars'], ['Type'], ['Entry'], ['Debit', 1], ['Credit', 1], ['Balance', 1]], [head].concat(rows), foot)
      + (view.length > 3000 ? `<div class="muted">Showing 3000 of ${view.length} lines; CSV has all of them.</div>` : '')
      + (q ? `<div class="muted">Search is showing ${view.length} of ${b.rows.length} lines; the balance column is always the true running balance.</div>` : '')
      + agree + (a.sub ? '' : '<p class="muted">Click any line to see both sides of that entry. Search inside the ledger also finds customers and suppliers by name.</p>');
  }
  E.route('ledgerbook', 'Ledger', () => {
    const a = led(S.led), fav = favL().includes(S.led);
    return `<div class="bar" style="flex-wrap:wrap"><input class="fs" style="min-width:280px" list="lhdl" data-f="lh.lq" placeholder="Type to search any ledger: account, customer, supplier, employee…" value="${a ? esc(full(a.code)) : esc(S.lq)}"><datalist id="lhdl">${lopts()}</datalist><span id="lhres" style="display:block;flex-basis:100%">${lres(S.lq)}</span>
      ${a ? `<button class="btn sm" data-a="lhNext" data-id="-1" title="Previous ledger">‹</button><button class="btn sm" data-a="lhNext" data-id="1" title="Next ledger">›</button>
      <button class="btn sm" data-a="lhFav" data-id="${esc(a.code)}" style="color:${fav ? '#d4a017' : ''}">${fav ? '★ Favourite' : '☆ Add to favourites'}</button>` : ''}
      <input class="fs" type="date" data-f="lh.from" value="${S.from}" title="From"><input class="fs" type="date" data-f="lh.to" value="${S.to}" title="To">
      <button class="btn sm" data-a="lhPer" data-id="all">All dates</button><button class="btn sm" data-a="lhPer" data-id="mtd">This month</button><button class="btn sm" data-a="lhPer" data-id="fy">This year</button>
      ${a ? `<input class="fs" data-f="lh.lsq" placeholder="Search inside this ledger…" value="${esc(S.lsq)}"><span class="gap"></span><button class="btn" data-a="lhLcsv">⬇ CSV</button><button class="btn" data-a="lhLprint">🖨 Print</button>` : ''}</div>`
      + (a ? `<h3 style="margin:6px 0">${esc(a.name)} <span class="muted" style="font-size:13px">${esc(disp(a))} · ${esc(grpOf(a))} · ${rangeText()}</span></h3><div id="lhb">${lbody()}</div>`
        : `<div class="card"><p>Type a customer, supplier, employee or account name above, or <a href="#ledgers">browse all ledgers</a>.</p>${favL().length ? '<p><b>Your favourites:</b> ' + favL().map(c => `<a href="#" data-a="lhOpen" data-id="${esc(c)}">${esc(full(c))}</a>`).join(' · ') + '</p>' : ''}</div>`);
  });
  E.A.lhNext = n => { const list = allLedgers(), i = list.findIndex(x => x.code === S.led); if (i < 0) return; const j = i + (+n); if (j < 0 || j >= list.length) return; S.led = list[j].code; S.lsq = ''; E.go(); };
  const lrows = () => { const b = book(S.led, S.from, S.to); return { b, rows: [['Date', 'Particulars', 'Type', 'Entry', 'Narration', 'Debit', 'Credit', 'Balance (+Dr / -Cr)'], ['', 'Opening balance', '', '', '', '', '', num(b.op)]].concat(b.rows.map(r => [r.j.date, r.part, vkind(r.j), r.j.no || '', r.j.narr || r.j.ref || '', r.dr ? num(r.dr) : '', r.cr ? num(r.cr) : '', num(r.bal)])).concat([['', 'Closing balance', '', '', '', num(b.td), num(b.tc), num(b.closing)]]) }; };
  E.A.lhLcsv = () => { if (!led(S.led)) return; E.download('ledger-' + S.led + '.csv', lrows().rows.map(r => r.map(E.csvCell).join(',')).join('\n'), 'text/csv'); };
  E.A.lhLprint = () => {
    if (!led(S.led)) return; const o = lrows(), w = window.open('', '_blank'); if (!w) return E.toast('Allow pop-ups to print', 'error');
    w.document.write('<html><head><title>Ledger ' + esc(nm(S.led)) + '</title><style>body{font:12px Arial;padding:18px}table{width:100%;border-collapse:collapse}th,td{padding:4px 6px;border-bottom:1px solid #ccc;text-align:left;vertical-align:top}.r{text-align:right}</style></head><body><h2 style="margin:0">' + esc((E.factory() || {}).name || '') + '</h2><h3 style="margin:2px 0">LEDGER: ' + esc(full(S.led)) + '</h3><div>' + rangeText() + '</div><table><tr><th>Date</th><th>Particulars</th><th>Type</th><th>Entry</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr><tr><td colspan="6"><b>Opening balance</b></td><td class="r">' + side(o.b.op) + '</td></tr>'
      + o.b.rows.map(r => '<tr><td>' + r.j.date + '</td><td>' + esc(r.part) + '<br><small>' + esc(r.j.narr || r.j.ref || '') + '</small></td><td>' + esc(vkind(r.j)) + '</td><td>' + esc(r.j.no || '') + '</td><td class="r">' + (r.dr ? m(r.dr) : '') + '</td><td class="r">' + (r.cr ? m(r.cr) : '') + '</td><td class="r">' + side(r.bal) + '</td></tr>').join('')
      + '<tr><td colspan="4"><b>Closing balance</b></td><td class="r"><b>' + m(o.b.td) + '</b></td><td class="r"><b>' + m(o.b.tc) + '</b></td><td class="r"><b>' + side(o.b.closing) + '</b></td></tr></table></body></html>');
    w.document.close(); setTimeout(() => w.print(), 300);
  };

  /* ───────── 4. BOOKS CHECK ───────── */
  E.route('bookscheck', 'Books Check', () => {
    const L = E.rows('journalEntries'), out = [];
    const unb = L.filter(j => (j.lines || []).reduce((s, l) => s + (l.dr || 0), 0) !== (j.lines || []).reduce((s, l) => s + (l.cr || 0), 0));
    out.push(chk(!unb.length, unb.length ? unb.length + ' entr' + (unb.length === 1 ? 'y has' : 'ies have') + ' unequal debits and credits: ' + unb.slice(0, 8).map(j => esc(j.no)).join(', ') : 'Every entry has debits equal to credits (' + L.length + ' entries)'));
    const T0 = E.totals(); let D = 0, C = 0; Object.keys(T0).forEach(k => { D += T0[k].dr; C += T0[k].cr; });
    out.push(chk(D === C, D === C ? 'Trial balance: total debits = total credits (' + m(D) + ')' : 'Trial balance is out by ' + m(Math.abs(D - C))));
    const unk = new Set(); L.forEach(j => (j.lines || []).forEach(l => { if (!acc(l.acc)) unk.add(l.acc); }));
    out.push(chk(!unk.size, unk.size ? 'Entries use ledgers that do not exist: ' + [...unk].map(esc).join(', ') : 'Every entry line points to a ledger in the Chart of Accounts'));
    const thin = L.filter(j => (j.lines || []).filter(l => l.dr || l.cr).length < 2);
    out.push(chk(!thin.length, thin.length ? thin.length + ' entries have fewer than two lines: ' + thin.slice(0, 8).map(j => esc(j.no)).join(', ') : 'Every entry has at least two lines (one debit side, one credit side)'));
    const neg = L.filter(j => (j.lines || []).some(l => (l.dr || 0) < 0 || (l.cr || 0) < 0 || ((l.dr || 0) && (l.cr || 0))));
    out.push(chk(!neg.length, neg.length ? neg.length + ' entries have a negative amount or a line with both debit and credit' : 'Every line is either a debit or a credit, never negative'));
    const dup = {}; L.forEach(j => { if (j.no) dup[j.no] = (dup[j.no] || 0) + 1; }); const dn = Object.keys(dup).filter(k => dup[k] > 1);
    out.push(chk(!dn.length, dn.length ? 'Duplicate entry numbers: ' + dn.slice(0, 8).map(esc).join(', ') : 'No entry number is used twice'));
    const badRev = L.filter(j => j.reversedBy).filter(j => { const r = L.find(x => x.no === j.reversedBy); if (!r) return true; const a = {}, b = {}; (j.lines || []).forEach(l => { a[l.acc] = (a[l.acc] || 0) + (l.dr || 0) - (l.cr || 0); }); (r.lines || []).forEach(l => { b[l.acc] = (b[l.acc] || 0) + (l.dr || 0) - (l.cr || 0); }); return Object.keys(a).concat(Object.keys(b)).some(k => (a[k] || 0) + (b[k] || 0) !== 0); });
    out.push(chk(!badRev.length, badRev.length ? badRev.length + ' reversed entries are not cancelled out exactly by their reversal: ' + badRev.slice(0, 8).map(j => esc(j.no)).join(', ') : 'Every reversed entry is cancelled out exactly by its reversal entry'));
    const vs = E.rows('vouchers').filter(v => !E.D.journalEntries.some(j => j.id === v.jeId));
    out.push(chk(!vs.length, vs.length ? vs.length + ' vouchers have no ledger entry: ' + vs.slice(0, 8).map(v => esc(v.no)).join(', ') : 'Every voucher has its ledger entry'));
    const eom = (() => { const t = today(); return new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7), 0)).toISOString().slice(0, 10); })();   /* month-end depreciation is dated the last day of the month, which is normal */
    const fut = L.filter(j => (j.date || '') > eom);
    out.push(chk(!fut.length, fut.length ? fut.length + ' entries are dated after the end of this month' : 'No entry is dated after the end of this month'));
    /* roll-up: the figures on the Ledger pages are rebuilt independently and must equal the posting engine's totals */
    const B = balances('', ''); let bad = 0; coa().forEach(a => { const x = B[a.code] || { op: 0, dr: 0, cr: 0 }, y = T0[a.code] || { dr: 0, cr: 0 }; if (x.dr !== y.dr || x.cr !== y.cr) bad++; });
    out.push(chk(!bad, bad ? bad + ' ledgers on the Ledger pages differ from the trial balance' : 'Every ledger page agrees with the trial balance (' + coa().length + ' ledgers)'));
    const bk = coa().filter(a => (a.bank || a.code === '1000' || a.code === '1010') && E.bal(a.code) < 0);
    out.push(chk(!bk.length, bk.length ? 'Cash / bank ledgers with a negative balance: ' + bk.map(a => esc(a.name) + ' ' + m(E.bal(a.code))).join(', ') : 'No cash or bank ledger is overdrawn'));
    out.push('<h4 style="margin:14px 0 4px">Customer, supplier and employee ledgers against the control accounts</h4>' + reconLines());
    return `<div class="bar"><button class="btn" data-a="lhGo" data-id="health">Open Health Check</button><button class="btn" data-a="lhGo" data-id="tb">Trial Balance</button><button class="btn" data-a="lhGo" data-id="ledgers">All Ledgers</button></div><div class="card"><h3>Do the books balance?</h3>${out.join('')}<p class="muted">Stock, wages and loan control accounts are checked against their own records in the Health Check.</p></div>`;
  });

  /* ───────── 5. FAVOURITES ───────── */
  const lab = id => { const n = E.N.find(x => x.id === id); return n ? n.label : (E.R[id] ? E.R[id].title : id); };
  const ico = id => { const n = E.N.find(x => x.id === id); return n ? n.ico : '•'; };
  E.route('favs', 'Favourites', () => {
    const P = favP(), Lg = favL(), B = balances('', ''), SB = subBalances('', '');
    return `<div class="bar"><button class="btn p" data-a="favAdd">+ Add pages</button><button class="btn" data-a="favReset">Reset to suggested</button><button class="btn" data-a="lhGo" data-id="ledgers">Pick favourite ledgers</button></div>
      <p class="muted">Your own quick list. Pin any page with the ☆ next to its title; star any ledger in All Ledgers or the Ledger page. Saved on this device for this factory.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px">${P.map((id, i) => `<div class="card" style="margin:0"><div style="cursor:pointer" data-a="lhGo" data-id="${esc(id)}"><b>${esc(ico(id))} ${esc(lab(id))}</b><div class="muted" style="font-size:12px;margin-top:4px">${esc(PD[id] || (E.N.find(x => x.id === id) || {}).g || '')}</div></div><div style="margin-top:8px;display:flex;gap:6px"><button class="btn sm" data-a="favMove" data-id="${i}:-1">▲</button><button class="btn sm" data-a="favMove" data-id="${i}:1">▼</button><button class="btn sm d" data-a="favRm" data-id="${esc(id)}">✕</button></div></div>`).join('') || '<p class="muted">No pinned pages yet. Use + Add pages.</p>'}</div>
      <h3 style="margin:18px 0 6px">★ Favourite ledgers</h3>
      ${T([['Ledger'], ['Group'], ['Balance', 1], [''] ], Lg.map(c => { const x = (led(c).sub ? SB[c] : B[c]) || { op: 0, dr: 0, cr: 0 }; return `<tr style="cursor:pointer" data-a="lhOpen" data-id="${esc(c)}"><td><b>${esc(full(c))}</b></td><td class="muted">${esc(grpOf(led(c)))}</td><td class="r">${side(x.op + x.dr - x.cr)}</td><td class="r"><button class="btn sm d" data-a="lhFav" data-id="${esc(c)}">Remove</button></td></tr>`; }))}`;
  });
  E.A.favMove = v => { const [i, d] = v.split(':').map(Number), l = favP(), j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; LSS(kP(), l); E.go(); };
  E.A.favRm = id => { LSS(kP(), favP().filter(x => x !== id)); E.go(); };
  E.A.favReset = () => { LSS(kP(), DEF_P.filter(id => E.R[id])); E.go(); };
  E.A.favAdd = () => {
    const cur = new Set(favP()), all = E.N.filter(n => E.R[n.id] && n.id !== 'favs');
    E.modal('Add pages to Favourites', `<input class="fs" id="fa_q" placeholder="Filter pages…" style="width:100%;margin-bottom:8px"><div id="fa_l" style="max-height:50vh;overflow:auto">${all.map(n => `<label class="fa" style="display:flex;gap:8px;padding:4px 0" data-t="${esc((n.label + ' ' + n.g).toLowerCase())}"><input type="checkbox" value="${esc(n.id)}" ${cur.has(n.id) ? 'checked' : ''}> ${esc(n.ico)} ${esc(n.label)} <span class="muted">· ${esc(n.g)}</span></label>`).join('')}</div>`, `<button class="btn" data-a="close">Cancel</button><button class="btn p" data-a="favAddSave">Save</button>`);
  };
  E.A.favAddSave = () => { const on = [...document.querySelectorAll('#fa_l input:checked')].map(x => x.value), keep = favP().filter(x => on.includes(x)); LSS(kP(), keep.concat(on.filter(x => !keep.includes(x)))); E.closeM(); E.go(); };
  E.A.favPin = () => { const id = curId(); if (!E.R[id] || id === 'favs') return; const l = favP(), i = l.indexOf(id); if (i < 0) l.push(id); else l.splice(i, 1); LSS(kP(), l); pinSync(); E.toast(i < 0 ? 'Added to Favourites' : 'Removed from Favourites', 'success'); };
  function pinSync() {
    const pt = E.$('pt'); if (!pt) return; let b = E.$('favpin');
    if (!b) { b = document.createElement('button'); b.id = 'favpin'; b.className = 'btn sm'; b.dataset.a = 'favPin'; b.style.marginLeft = '8px'; pt.insertAdjacentElement('afterend', b); }
    const id = curId(), ok = !!E.R[id] && id !== 'favs'; b.style.display = ok ? '' : 'none';
    const on = favP().includes(id); b.textContent = on ? '★' : '☆'; b.title = on ? 'Remove this page from Favourites' : 'Add this page to Favourites'; b.style.color = on ? '#d4a017' : '';
  }
  { const go = E.go; E.go = function () { resetCache(); JP = { t: 0, m: null }; const r = go.apply(this, arguments); try { pinSync(); } catch (x) { /* header not ready */ } return r; }; addEventListener('hashchange', () => { try { pinSync(); } catch (x) { /* ignore */ } }); }

  /* ───────── filters (re-draw only the table so typing keeps focus) ───────── */
  E.hooks.push(e => {
    const t = e.target, f = t && t.dataset && t.dataset.f; if (!f || f.slice(0, 3) !== 'lh.') return;
    const k = f.slice(3), v = t.type === 'checkbox' ? t.checked : t.value;
    if (k === 'lq') { S.lq = v; const hit = allLedgers().find(a => full(a.code) === v); if (hit) { if (S.led !== hit.code) { S.led = hit.code; S.lsq = ''; E.go(); } return; } const r = E.$('lhres'); if (r) r.innerHTML = lres(v); return; }
    if ((k === 'from' || k === 'to' || k === 'vf' || k === 'vt') && v === '' && t.type === 'date') { S[k] = ''; } else S[k] = v;
    if (k === 'q' || k === 'grp' || k === 'zero' || k === 'fav' || k === 'from' || k === 'to') { if (curId() === 'ledgerbook') { const b = E.$('lhb'); if (b) b.innerHTML = lbody(); } else { const l = E.$('lhl'); if (l) l.innerHTML = ltable(); } }
    else if (k === 'lsq') { const b = E.$('lhb'); if (b) b.innerHTML = lbody(); }
    else { const l = E.$('lhv'); if (l) l.innerHTML = vlist(); }
  });
  /* filter the "Add pages" list while typing */
  E.hooks.push(e => { if (e.target && e.target.id === 'fa_q') { const s = e.target.value.toLowerCase(); document.querySelectorAll('#fa_l .fa').forEach(l => { l.style.display = l.dataset.t.includes(s) ? '' : 'none'; }); } });

  /* ───────── voucher keys: F4 Contra, F5 Payment, F6 Receipt, F7 Journal, F8 Sales, F9 Purchases ───────── */
  document.addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || !E.fid) return;
    const mw = E.$('mw'); if (mw && mw.classList.contains('o')) return;
    const K = { F4: () => E.A.trNew && E.A.trNew(), F5: () => E.A.vNew && E.A.vNew('payment'), F6: () => E.A.vNew && E.A.vNew('receipt'), F7: () => E.A.newJV && E.A.newJV(), F8: () => { location.hash = 'sales'; }, F9: () => { location.hash = 'purchases'; } }[ev.key];
    if (!K) return;
    ev.preventDefault();
    if ((ev.key === 'F4' || ev.key === 'F5' || ev.key === 'F6' || ev.key === 'F7') && !can()) return E.toast('View-only access: you cannot post vouchers', 'error');
    try { K(); } catch (x) { E.toast('Could not open that voucher', 'error'); }
  });

  E.ledgerhub = { balances, subBalances, book, state: S, favP, favL, groupOf: grpOf, allLedgers, reset: () => { resetCache(); JP = { t: 0, m: null }; }, jeParties, reconLines };
})(window.ERP);
