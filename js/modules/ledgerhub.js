/* LEDGER HUB (v107) - the accounting structure of the Gem ERP, built on the factory's own ledger.
   Every figure is read straight from the posted journal entries (journalEntries), so every page here agrees with the Trial Balance.
   - Vouchers      : Payment F5 (ONE credit: the cash/bank account, one or MANY debits), Receipt F6 (ONE debit, one or many credits),
                     Contra F4, Journal F7, Sales F8, Purchases F9. Register of every voucher / entry with search; click = both sides.
   - All Ledgers   : every account with opening, debit, credit and closing, search, group filter, period, favourite stars.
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
  const S = { q: '', grp: '', from: '', to: '', zero: false, fav: false, led: '', lq: '', lsq: '', vq: '', vsrc: '', vf: '', vt: '' };

  /* ───────── helpers ───────── */
  const TL = { asset: 'Assets', liability: 'Liabilities', equity: 'Equity / Capital', income: 'Income', expense: 'Expenses' };
  const SECN = { dm: 'Direct material', dl: 'Direct labour', oh: 'Factory overheads', contra: 'Overheads absorbed (contra)', loss: 'Factory losses', adm: 'Administrative', sel: 'Selling & distribution', fin: 'Finance costs', oth: 'Other' };
  const coa = () => E.rows('coa');
  const acc = c => E.acct(c);
  const nm = c => { const a = acc(c); return a ? a.name : c; };
  const full = c => c + ' · ' + nm(c);
  const grpOf = a => (a.bank || a.code === '1000' || a.code === '1010') ? 'Assets › Cash & Bank' : (TL[a.type] || 'Other') + (a.type === 'expense' && a.nature && SECN[a.nature] ? ' › ' + SECN[a.nature] : '');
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

  /* One ledger: opening, every line with a running balance (+ = debit, - = credit), totals, closing */
  function book(code, from, to) {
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
      const part = others.length === 0 ? '(same ledger)' : others.length <= 2 ? others.join(', ') : others.slice(0, 2).join(', ') + ' +' + (others.length - 2) + ' more';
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
  const favL = () => { const l = LSG(kL(), []); return (Array.isArray(l) ? l : []).filter(c => acc(c)); };
  const curId = () => location.hash.replace(/^#\/?/, '') || 'dashboard';
  const PD = { vouchers: 'Payment, Receipt, Contra, Journal', ledgers: 'Every ledger with balances', ledgerbook: 'All transactions of one ledger', books: 'Day Book, Cash Book, Bank Book', tb: 'Trial balance', journal: 'Journal entries', sales: 'Deliveries, invoices, receipts', purchases: 'Bills and supplier payments', expenses: 'Daily expenses', bookscheck: 'Prove the books balance', reports: 'Financial reports', txn: 'Search every transaction' };

  /* ───────── 1. VOUCHERS ───────── */
  const SRC = { voucher: 'Voucher', manual: 'Journal', sale: 'Sales', purchase: 'Purchase', payroll: 'Payroll', expense: 'Expense', petty: 'Petty cash', reversal: 'Reversal', opening: 'Opening', asset: 'Asset', production: 'Production', issue: 'Material issue', release: 'Release', adjust: 'Adjustment', loan: 'Loan', cheque: 'Cheque', receipt: 'Receipt', stock: 'Stock' };
  const srcName = j => SRC[j.source || 'manual'] || String(j.source || 'manual').replace(/^./, c => c.toUpperCase());
  let VC = { n: -1, last: '', map: null };
  const vrec = j => { const r = E.rows('vouchers'), last = r.length ? r[r.length - 1].id + (r[r.length - 1].cancelled ? 'x' : '') : ''; if (!VC.map || VC.n !== r.length || VC.last !== last) { VC = { n: r.length, last, map: new Map(r.map(v => [v.jeId, v])) }; } return VC.map.get(j.id); };
  const vkind = j => { const v = vrec(j); return v ? ({ payment: 'Payment', receipt: 'Receipt', transfer: 'Contra' }[v.kind] || 'Voucher') : srcName(j); };
  const tot = j => (j.lines || []).reduce((s, l) => s + (l.dr || 0), 0);
  const matchQ = (j, q) => {
    if (!q) return true;
    const s = q.toLowerCase().trim();
    if ([j.no, j.ref, j.narr, j.source, j.date].some(x => String(x || '').toLowerCase().includes(s))) return true;
    if ((j.lines || []).some(l => (l.acc + ' ' + nm(l.acc)).toLowerCase().includes(s) || (l.job && String(l.job).toLowerCase().includes(s)))) return true;
    const n = parseFloat(s.replace(/,/g, '')); if (!isNaN(n) && /^[\d.,]+$/.test(s)) { const c = Math.round(n * 100); return (j.lines || []).some(l => l.dr === c || l.cr === c) || tot(j) === c; }
    return false;
  };
  const vlist = () => {
    const L = ents().filter(j => (!S.vsrc || (S.vsrc === 'reversed' ? j.reversedBy : (j.source || 'manual') === S.vsrc)) && (!S.vf || j.date >= S.vf) && (!S.vt || j.date <= S.vt) && matchQ(j, S.vq)).reverse();
    const rows = L.slice(0, 300).map(j => `<tr style="cursor:pointer;${j.reversedBy ? 'opacity:.6' : ''}" data-a="lhEntry" data-id="${j.id}"><td>${j.date}</td><td><b>${esc(j.no || '')}</b></td><td><span class="tag">${esc(vkind(j))}</span>${j.reversedBy ? ' <span class="tag">reversed</span>' : ''}</td><td>${esc(j.narr || j.ref || '')}</td><td class="muted">${esc([...new Set((j.lines || []).map(l => nm(l.acc)))].slice(0, 3).join(', '))}${new Set((j.lines || []).map(l => l.acc)).size > 3 ? '…' : ''}</td><td class="r">${m(tot(j))}</td></tr>`);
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
    const rows = [['Date', 'Entry', 'Type', 'Narration', 'Ledger', 'Debit', 'Credit']];
    ents().filter(j => (!S.vsrc || (S.vsrc === 'reversed' ? j.reversedBy : (j.source || 'manual') === S.vsrc)) && (!S.vf || j.date >= S.vf) && (!S.vt || j.date <= S.vt) && matchQ(j, S.vq)).forEach(j => j.lines.forEach(l => { if (l.dr || l.cr) rows.push([j.date, j.no || '', vkind(j), j.narr || j.ref || '', full(l.acc), l.dr ? num(l.dr) : '', l.cr ? num(l.cr) : '']); }));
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
      ${T([['Ledger'], ['Job / note'], ['Debit', 1], ['Credit', 1]], ls.map(l => `<tr><td><a href="#" data-a="lhOpen" data-id="${esc(l.acc)}">${esc(full(l.acc))}</a></td><td class="muted">${esc([l.job, l.cat, l.head].filter(Boolean).join(' · '))}</td><td class="r">${l.dr ? m(l.dr) : ''}</td><td class="r">${l.cr ? m(l.cr) : ''}</td></tr>`), `<tr><td colspan="2"><b>Total</b></td><td class="r"><b>${m(D)}</b></td><td class="r"><b>${m(C)}</b></td></tr>`)}
      ${chk(D === C, D === C ? 'Debits equal credits' : 'Debits and credits differ')}
      ${j.source && j.source !== 'manual' && j.source !== 'voucher' && !j.reversedBy ? '<p class="muted">This entry belongs to a document (' + esc(srcName(j)) + '). To undo it, cancel the document on its own screen so the records stay exact.</p>' : ''}
      ${by ? `<p class="muted">Reversal entry: ${esc(by.no)} dated ${by.date}.</p>` : ''}`,
      `<button class="btn" data-a="close">Close</button>${btns}`, 1);
  };

  /* ───────── 2. ALL LEDGERS ───────── */
  function allRows() {
    const B = balances(S.from, S.to), q = S.q.toLowerCase().trim(), fav = new Set(favL());
    return coa().filter(a => {
      const x = B[a.code] || { op: 0, dr: 0, cr: 0 };
      if (!S.zero && !x.op && !x.dr && !x.cr) return false;
      if (S.grp && grpOf(a) !== S.grp) return false;
      if (S.fav && !fav.has(a.code)) return false;
      return !q || (a.code + ' ' + a.name + ' ' + grpOf(a)).toLowerCase().includes(q);
    }).sort((a, b) => grpOf(a).localeCompare(grpOf(b)) || a.code.localeCompare(b.code)).map(a => ({ a, x: B[a.code] || { op: 0, dr: 0, cr: 0 }, fav: fav.has(a.code) }));
  }
  const ltable = () => {
    const R = allRows(); let cd = 0, cc = 0;
    const rows = R.map(({ a, x, fav }) => { const cl = x.op + x.dr - x.cr; if (cl > 0) cd += cl; else cc += -cl; return `<tr style="cursor:pointer" data-a="lhOpen" data-id="${esc(a.code)}"><td data-a="lhFav" data-id="${esc(a.code)}" style="width:28px;font-size:16px;color:${fav ? '#d4a017' : '#aaa'}" title="${fav ? 'Remove from' : 'Add to'} favourites">${fav ? '★' : '☆'}</td><td>${esc(a.code)}</td><td><b>${esc(a.name)}</b>${a.inactive ? ' <span class="tag">inactive</span>' : ''}</td><td class="muted">${esc(grpOf(a))}</td><td class="r">${x.op ? side(x.op) : ''}</td><td class="r">${x.dr ? m(x.dr) : ''}</td><td class="r">${x.cr ? m(x.cr) : ''}</td><td class="r"><b>${side(cl)}</b></td></tr>`; });
    const foot = `<tr style="background:var(--s2);font-weight:700"><td></td><td colspan="3">Total (${R.length} ledgers)</td><td></td><td></td><td></td><td class="r">${m(cd)} Dr / ${m(cc)} Cr</td></tr>`;
    const allDates = !S.from && !S.to && !S.q && !S.grp && !S.fav;
    return T([[''], ['Code'], ['Ledger'], ['Group'], ['Opening', 1], ['Debit', 1], ['Credit', 1], ['Closing', 1]], rows, foot) + (allDates ? chk(cd === cc, cd === cc ? 'All ledgers together: total debit balances equal total credit balances (' + m(cd) + ')' : 'Debit balances ' + m(cd) + ' and credit balances ' + m(cc) + ' differ - open Books Check') : '');
  };
  E.route('ledgers', 'All Ledgers', () => `
    <div class="bar" style="flex-wrap:wrap"><input class="fs" style="min-width:240px" data-f="lh.q" placeholder="Search ledger, code or group…" value="${esc(S.q)}">
      <select class="fs" data-f="lh.grp"><option value="">All groups</option>${[...new Set(coa().map(grpOf))].sort().map(g => `<option ${S.grp === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <input class="fs" type="date" data-f="lh.from" value="${S.from}" title="From"><input class="fs" type="date" data-f="lh.to" value="${S.to}" title="To">
      <button class="btn sm" data-a="lhPer" data-id="all">All dates</button><button class="btn sm" data-a="lhPer" data-id="mtd">This month</button><button class="btn sm" data-a="lhPer" data-id="fy">This year</button>
      <label class="muted"><input type="checkbox" data-f="lh.zero" ${S.zero ? 'checked' : ''}> show empty</label><label class="muted"><input type="checkbox" data-f="lh.fav" ${S.fav ? 'checked' : ''}> ★ favourites only</label>
      <span class="gap"></span><button class="btn" data-a="lhAllCsv">⬇ CSV (all ledgers)</button></div>
    <p class="muted">${rangeText()}. Click a ledger to see every transaction; click the star to add it to your Favourites.</p><div id="lhl">${ltable()}</div>`);
  E.A.lhAllCsv = () => {
    const rows = [['Code', 'Ledger', 'Group', 'Opening (+Dr/-Cr)', 'Debit', 'Credit', 'Closing (+Dr/-Cr)']];
    allRows().forEach(({ a, x }) => rows.push([a.code, a.name, grpOf(a), num(x.op), num(x.dr), num(x.cr), num(x.op + x.dr - x.cr)]));
    E.download('all-ledgers.csv', rows.map(r => r.map(E.csvCell).join(',')).join('\n'), 'text/csv');
  };
  E.A.lhPer = id => {
    const t = today();
    if (id === 'all') { S.from = ''; S.to = ''; } else if (id === 'mtd') { S.from = t.slice(0, 8) + '01'; S.to = t; }
    else { const fm = Math.min(12, Math.max(1, parseInt(E.setting && E.setting('fyMonth')) || 1)), y = +t.slice(0, 4), mo = +t.slice(5, 7); S.from = (mo >= fm ? y : y - 1) + '-' + String(fm).padStart(2, '0') + '-01'; S.to = t; }
    E.go();
  };
  E.A.lhOpen = (id, ev) => { if (ev && ev.preventDefault) ev.preventDefault(); if (!acc(id)) return; S.led = id; S.lsq = ''; E.closeM(); if (curId() === 'ledgerbook') E.go(); else location.hash = 'ledgerbook'; };
  E.A.lhFav = (id, ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); const l = favL(), i = l.indexOf(id); if (i < 0) l.push(id); else l.splice(i, 1); LSS(kL(), l); E.go(); };

  /* ───────── 3. LEDGER (one ledger, every transaction) ───────── */
  const lopts = () => coa().slice().sort((a, b) => a.code.localeCompare(b.code)).map(a => `<option value="${esc(full(a.code))}"></option>`).join('');
  function lbody() {
    const a = acc(S.led); if (!a) return '';
    const b = book(S.led, S.from, S.to), q = S.lsq.toLowerCase().trim();
    const view = b.rows.filter(r => !q || matchQ(r.j, q) || r.part.toLowerCase().includes(q) || (r.dr && num(r.dr).includes(q)) || (r.cr && num(r.cr).includes(q)));
    const rows = view.slice(0, 3000).map(r => `<tr style="cursor:pointer;${r.j.reversedBy ? 'opacity:.6' : ''}" data-a="lhEntry" data-id="${r.j.id}"><td>${r.j.date}</td><td>${esc(r.part)}<div class="muted" style="font-size:11.5px">${esc((r.j.narr || r.j.ref || '').slice(0, 100))}${r.job ? ' · ' + esc(r.job) : ''}</div></td><td><span class="tag">${esc(vkind(r.j))}</span></td><td>${esc(r.j.no || '')}</td><td class="r">${r.dr ? m(r.dr) : ''}</td><td class="r">${r.cr ? m(r.cr) : ''}</td><td class="r">${side(r.bal)}</td></tr>`);
    const head = `<tr style="background:var(--s2)"><td colspan="4"><b>Opening balance</b></td><td></td><td></td><td class="r"><b>${side(b.op)}</b></td></tr>`;
    const foot = `<tr style="font-weight:700;background:var(--s2)"><td colspan="4">Total for the period</td><td class="r">${m(b.td)}</td><td class="r">${m(b.tc)}</td><td></td></tr><tr style="font-weight:700"><td colspan="4">Closing balance</td><td></td><td></td><td class="r">${side(b.closing)}</td></tr>`;
    let agree = '';
    if (!S.to) { const eb = E.bal(S.led), mine = dnature(a) ? b.closing : -b.closing; agree = chk(eb === mine, eb === mine ? 'Closing balance agrees with the Trial Balance (' + m(Math.abs(eb)) + ')' : 'Closing balance differs from the Trial Balance - open Books Check'); }
    return `<div class="kp">${E.kpi('Opening', side(b.op))}${E.kpi('Debit', m(b.td))}${E.kpi('Credit', m(b.tc))}${E.kpi('Closing', side(b.closing))}</div>`
      + T([['Date'], ['Particulars'], ['Type'], ['Entry'], ['Debit', 1], ['Credit', 1], ['Balance', 1]], [head].concat(rows), foot)
      + (view.length > 3000 ? `<div class="muted">Showing 3000 of ${view.length} lines; CSV has all of them.</div>` : '')
      + (q ? `<div class="muted">Search is showing ${view.length} of ${b.rows.length} lines; the balance column is always the true running balance.</div>` : '')
      + agree + '<p class="muted">Click any line to see both sides of that entry.</p>';
  }
  E.route('ledgerbook', 'Ledger', () => {
    const a = acc(S.led), list = coa().slice().sort((x, y) => x.code.localeCompare(y.code)), i = list.findIndex(x => x.code === S.led), fav = favL().includes(S.led);
    return `<div class="bar" style="flex-wrap:wrap"><input class="fs" style="min-width:280px" list="lhdl" data-f="lh.lq" placeholder="Type to search a ledger (code or name)…" value="${a ? esc(full(a.code)) : esc(S.lq)}"><datalist id="lhdl">${lopts()}</datalist>
      ${a ? `<button class="btn sm" data-a="lhNext" data-id="-1" title="Previous ledger">‹</button><button class="btn sm" data-a="lhNext" data-id="1" title="Next ledger">›</button>
      <button class="btn sm" data-a="lhFav" data-id="${esc(a.code)}" style="color:${fav ? '#d4a017' : ''}">${fav ? '★ Favourite' : '☆ Add to favourites'}</button>` : ''}
      <input class="fs" type="date" data-f="lh.from" value="${S.from}" title="From"><input class="fs" type="date" data-f="lh.to" value="${S.to}" title="To">
      <button class="btn sm" data-a="lhPer" data-id="all">All dates</button><button class="btn sm" data-a="lhPer" data-id="mtd">This month</button><button class="btn sm" data-a="lhPer" data-id="fy">This year</button>
      ${a ? `<input class="fs" data-f="lh.lsq" placeholder="Search inside this ledger…" value="${esc(S.lsq)}"><span class="gap"></span><button class="btn" data-a="lhLcsv">⬇ CSV</button><button class="btn" data-a="lhLprint">🖨 Print</button>` : ''}</div>`
      + (a ? `<h3 style="margin:6px 0">${esc(a.name)} <span class="muted" style="font-size:13px">${esc(a.code)} · ${esc(grpOf(a))} · ${rangeText()}</span></h3><div id="lhb">${lbody()}</div>`
        : `<div class="card"><p>Choose a ledger above to see every transaction on it, or <a href="#ledgers">browse all ledgers</a>.</p>${favL().length ? '<p><b>Your favourites:</b> ' + favL().map(c => `<a href="#" data-a="lhOpen" data-id="${esc(c)}">${esc(full(c))}</a>`).join(' · ') + '</p>' : ''}</div>`);
  });
  E.A.lhNext = n => { const list = coa().slice().sort((x, y) => x.code.localeCompare(y.code)), i = list.findIndex(x => x.code === S.led); if (i < 0) return; const j = i + (+n); if (j < 0 || j >= list.length) return; S.led = list[j].code; S.lsq = ''; E.go(); };
  const lrows = () => { const b = book(S.led, S.from, S.to); return { b, rows: [['Date', 'Particulars', 'Type', 'Entry', 'Narration', 'Debit', 'Credit', 'Balance (+Dr / -Cr)'], ['', 'Opening balance', '', '', '', '', '', num(b.op)]].concat(b.rows.map(r => [r.j.date, r.part, vkind(r.j), r.j.no || '', r.j.narr || r.j.ref || '', r.dr ? num(r.dr) : '', r.cr ? num(r.cr) : '', num(r.bal)])).concat([['', 'Closing balance', '', '', '', num(b.td), num(b.tc), num(b.closing)]]) }; };
  E.A.lhLcsv = () => { if (!acc(S.led)) return; E.download('ledger-' + S.led + '.csv', lrows().rows.map(r => r.map(E.csvCell).join(',')).join('\n'), 'text/csv'); };
  E.A.lhLprint = () => {
    if (!acc(S.led)) return; const o = lrows(), w = window.open('', '_blank'); if (!w) return E.toast('Allow pop-ups to print', 'error');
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
    const fut = L.filter(j => (j.date || '') > today());
    out.push(chk(!fut.length, fut.length ? fut.length + ' entries are dated in the future' : 'No entry is dated in the future'));
    /* roll-up: the figures on the Ledger pages are rebuilt independently and must equal the posting engine's totals */
    const B = balances('', ''); let bad = 0; coa().forEach(a => { const x = B[a.code] || { op: 0, dr: 0, cr: 0 }, y = T0[a.code] || { dr: 0, cr: 0 }; if (x.dr !== y.dr || x.cr !== y.cr) bad++; });
    out.push(chk(!bad, bad ? bad + ' ledgers on the Ledger pages differ from the trial balance' : 'Every ledger page agrees with the trial balance (' + coa().length + ' ledgers)'));
    const bk = coa().filter(a => (a.bank || a.code === '1000' || a.code === '1010') && E.bal(a.code) < 0);
    out.push(chk(!bk.length, bk.length ? 'Cash / bank ledgers with a negative balance: ' + bk.map(a => esc(a.name) + ' ' + m(E.bal(a.code))).join(', ') : 'No cash or bank ledger is overdrawn'));
    return `<div class="bar"><button class="btn" data-a="lhGo" data-id="health">Open Health Check</button><button class="btn" data-a="lhGo" data-id="tb">Trial Balance</button><button class="btn" data-a="lhGo" data-id="ledgers">All Ledgers</button></div><div class="card"><h3>Do the books balance?</h3>${out.join('')}<p class="muted">Customer, supplier, wages, loan and stock control accounts are checked against their own records in the Health Check.</p></div>`;
  });

  /* ───────── 5. FAVOURITES ───────── */
  const lab = id => { const n = E.N.find(x => x.id === id); return n ? n.label : (E.R[id] ? E.R[id].title : id); };
  const ico = id => { const n = E.N.find(x => x.id === id); return n ? n.ico : '•'; };
  E.route('favs', 'Favourites', () => {
    const P = favP(), Lg = favL(), B = balances('', '');
    return `<div class="bar"><button class="btn p" data-a="favAdd">+ Add pages</button><button class="btn" data-a="favReset">Reset to suggested</button><button class="btn" data-a="lhGo" data-id="ledgers">Pick favourite ledgers</button></div>
      <p class="muted">Your own quick list. Pin any page with the ☆ next to its title; star any ledger in All Ledgers or the Ledger page. Saved on this device for this factory.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px">${P.map((id, i) => `<div class="card" style="margin:0"><div style="cursor:pointer" data-a="lhGo" data-id="${esc(id)}"><b>${esc(ico(id))} ${esc(lab(id))}</b><div class="muted" style="font-size:12px;margin-top:4px">${esc(PD[id] || (E.N.find(x => x.id === id) || {}).g || '')}</div></div><div style="margin-top:8px;display:flex;gap:6px"><button class="btn sm" data-a="favMove" data-id="${i}:-1">▲</button><button class="btn sm" data-a="favMove" data-id="${i}:1">▼</button><button class="btn sm d" data-a="favRm" data-id="${esc(id)}">✕</button></div></div>`).join('') || '<p class="muted">No pinned pages yet. Use + Add pages.</p>'}</div>
      <h3 style="margin:18px 0 6px">★ Favourite ledgers</h3>
      ${T([['Ledger'], ['Group'], ['Balance', 1], [''] ], Lg.map(c => { const x = B[c] || { op: 0, dr: 0, cr: 0 }; return `<tr style="cursor:pointer" data-a="lhOpen" data-id="${esc(c)}"><td><b>${esc(full(c))}</b></td><td class="muted">${esc(grpOf(acc(c)))}</td><td class="r">${side(x.dr - x.cr)}</td><td class="r"><button class="btn sm d" data-a="lhFav" data-id="${esc(c)}">Remove</button></td></tr>`; }))}`;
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
  { const go = E.go; E.go = function () { const r = go.apply(this, arguments); try { pinSync(); } catch (x) { /* header not ready */ } return r; }; addEventListener('hashchange', () => { try { pinSync(); } catch (x) { /* ignore */ } }); }

  /* ───────── filters (re-draw only the table so typing keeps focus) ───────── */
  E.hooks.push(e => {
    const t = e.target, f = t && t.dataset && t.dataset.f; if (!f || f.slice(0, 3) !== 'lh.') return;
    const k = f.slice(3), v = t.type === 'checkbox' ? t.checked : t.value;
    if (k === 'lq') { const mt = /^(\S+) · /.exec(v); if (mt && acc(mt[1]) && full(mt[1]) === v && S.led !== mt[1]) { S.led = mt[1]; S.lsq = ''; E.go(); } return; }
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

  E.ledgerhub = { balances, book, state: S, favP, favL, groupOf: grpOf };
})(window.ERP);
