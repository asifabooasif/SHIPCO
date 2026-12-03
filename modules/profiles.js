/* PROFILES & PERSONAL SETTINGS (restored + extended in v104)
   - Every person: My Profile (details), personal settings (appearance, text size, density, start screen, auto sign-out, agent sounds), access summary.
   - Owner: User Profiles (everyone's details, private note, which menu sections each person sees) with CSV.
   - Cloud copy lives on the person's own erp_users entry (phone, designation, department, settings); if the cloud refuses (rules not yet
     published, offline) everything is kept on this device and the screen says so.
   - Hiding a menu section only tidies the menu; what a person may change is still decided by Users & Access and firebase/firestore.rules. */
(E => {
  'use strict';
  const GROUPS = ['Sales', 'Purchases & Stock', 'Production', 'People & Payroll', 'Accounting', 'Reports'];
  const DEF = { theme: 'professional', density: 'comfortable', zoom: 100, start: 'dashboard', idle: 0, sound: true, popups: true, motion: true };
  const P = E.profiles = { GROUPS, DEF, cloudOk: null };
  const H = s => E.esc(String(s == null ? '' : s));
  const me = () => E.profile || null;
  const email = () => (me() && me().email) || '';
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const kPref = () => 'erp_pref_' + (email() || 'local'), kDet = e => 'erp_pdet_' + (e || email() || 'local');

  /* ---------- effective values ---------- */
  P.prefs = () => Object.assign({}, DEF, ls.get(kPref(), {}), (me() && me().settings) || {});
  P.details = e => { const u = (e && e !== email()) ? ((E.sync.users || []).find(x => x.id === e) || { email: e }) : (me() || {}); return Object.assign({ phone: '', designation: '', department: '' }, ls.get(kDet(u.email || e), {}), pick(u, ['name', 'phone', 'designation', 'department'])); };
  const pick = (o, ks) => { const r = {}; ks.forEach(k => { if (o && o[k]) r[k] = o[k]; }); return r; };
  E.myProfile = () => Object.assign({}, me() || {}, P.details());
  E.hiddenGroups = () => { const p = me(); if (!p || p.role === 'owner' || E.role === 'owner') return []; return (p.hide || p.hiddenSections || []).filter(g => GROUPS.includes(g)); };

  /* ---------- cloud ---------- */
  const cloud = async (mail, patch, asOwner) => {
    try {
      if (asOwner && E.sync && E.sync.updateUser) { await E.sync.updateUser(mail, patch); P.cloudOk = true; return true; }
      if (!(window.firebase && firebase.firestore) || !E.sync || !E.sync.user) { P.cloudOk = false; return false; }
      await firebase.firestore().collection('erp_users').doc(mail).update(patch); P.cloudOk = true; return true;
    } catch (e) { P.cloudOk = false; return false; }
  };
  P.saveMe = async patch => {                      /* details: name / phone / designation / department */
    const e = email(); if (!e) throw new Error('Sign in first');
    ls.set(kDet(e), Object.assign(ls.get(kDet(e), {}), patch));
    const ok = await cloud(e, patch); Object.assign(me() || {}, patch); return ok;
  };
  P.savePrefs = async patch => {
    const next = Object.assign(P.prefs(), patch); ls.set(kPref(), next); P.apply(); const e = email();
    if (e) { const ok = await cloud(e, { settings: next }); if (ok && me()) me().settings = next; return ok; } return false;
  };

  /* ---------- apply the personal settings to the whole app ---------- */
  const css = document.createElement('style');
  css.textContent = `html[data-density=compact] .card{padding:10px 12px}html[data-density=compact] td,html[data-density=compact] th{padding:4px 8px!important}html[data-density=compact] .kp>*{padding:8px 10px}
  .pf-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}.pf-seg{display:inline-flex;border:1px solid var(--bd);border-radius:10px;overflow:hidden}.pf-seg button{border:0;background:var(--s);color:inherit;padding:7px 14px;cursor:pointer;font-size:13px}.pf-seg button.on{background:var(--ac);color:#fff}
  .pf-hero{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.pf-av{width:68px;height:68px;border-radius:50%;background:var(--ac);color:#fff;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:600;overflow:hidden}.pf-av img{width:100%;height:100%;object-fit:cover}`;
  document.head.appendChild(css);
  let lastApplied = '', started = false, lastHidden = '';
  P.apply = () => {
    const p = P.prefs(), h = document.documentElement, key = JSON.stringify(p);
    if (key === lastApplied) return; lastApplied = key;
    const dark = p.theme === 'dark' || (p.theme === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    h.dataset.theme = dark ? 'dark' : 'professional'; try { localStorage.setItem('erp_t', h.dataset.theme); } catch (e) { }
    h.dataset.density = p.density; document.body && (document.body.style.zoom = p.zoom === 100 ? '' : p.zoom / 100);
    try { const SN = E.sentinel; if (SN && SN.cfg) { SN.cfg.sound = !!p.sound; SN.cfg.pop = !!p.popups; SN.cfg.motion = !!p.motion; ls.set('erp_sn_cfg', SN.cfg); } } catch (e) { }
    armIdle(p.idle);
  };
  let idleT = null, idleMin = 0;
  const bump = () => { if (!idleMin) return; clearTimeout(idleT); idleT = setTimeout(() => { if (me() && E.sync && E.sync.signOut) { E.toast('Signed out after ' + idleMin + ' minutes of inactivity', 'warning'); E.sync.signOut(); } }, idleMin * 60000); };
  const armIdle = m => { idleMin = +m || 0; clearTimeout(idleT); if (idleMin) bump(); };
  ['click', 'keydown', 'touchstart', 'mousemove'].forEach(ev => document.addEventListener(ev, bump, { passive: true }));
  /* follow profile changes (cloud snapshot, owner changing hidden sections, first sign-in) */
  setInterval(() => {
    P.apply();
    const hid = JSON.stringify(E.hiddenGroups()); if (hid !== lastHidden) { const first = lastHidden === ''; lastHidden = hid; if (!first || hid !== '[]') { try { E.go(); } catch (e) { } } }
    if (!started && me() && E.fid) { started = true; const st = P.prefs().start; if (st && st !== 'dashboard' && E.R[st] && !location.hash.replace(/^#\/?/, '')) location.hash = '#/' + st; }
  }, 1500);
  P.apply();

  /* ---------- screens ---------- */
  const ago = t => { if (!t) return 'Never'; const s = (Date.now() - new Date(t)) / 1000; return s < 90 ? 'Just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' days ago'; };
  const avatar = (p, big) => { const nm = (p && (p.name || p.email)) || '?', ph = (p && p.photo) || ''; return ph ? `<img src="${H(ph)}" referrerpolicy="no-referrer" alt="" onerror="this.style.display='none'">` : H(nm[0].toUpperCase()); };
  const seg = (name, cur, opts) => `<span class="pf-seg">${opts.map(([v, l]) => `<button type="button" class="${String(cur) === String(v) ? 'on' : ''}" data-a="pfSet" data-id="${name}:${v}">${l}</button>`).join('')}</span>`;
  const SCREENS = [['dashboard', 'Dashboard'], ['briefing', 'Daily Briefing'], ['jobs', 'Jobs'], ['production', 'Daily Production'], ['sales', 'Sales'], ['purchases', 'Purchases'], ['expenses', 'Expenses'], ['txn', 'Transaction Explorer']];

  E.route('myprofile', 'My Profile', () => {
    const p = me(); if (!p) return '<div class="card"><h3>My Profile</h3><p class="muted">Sign in to see your profile.</p></div>';
    const d = P.details(), pr = P.prefs(), facs = (E.visibleFactories ? E.visibleFactories() : E.D.factories);
    const note = P.cloudOk === false ? '<p class="muted" style="color:#b45309">Cloud saving is not available (offline, or the new firebase/firestore.rules are not published yet). Your details and settings are kept on this device.</p>' : '';
    return `<div class="card"><div class="pf-hero"><div class="pf-av">${avatar(p)}</div><div><h2 style="margin:0">${H(d.name || p.name || p.email)}</h2><div class="muted">${H(p.email)} · <b>${H((E.ROLE || {})[p.role] || p.role || '')}</b></div><div class="muted">Last sign-in: ${ago(p.lastLoginAt)}</div></div></div>${note}</div>
    <div class="card"><h3>Your details</h3><div class="pf-g"><div class="f">Name<input id="pf_n" value="${H(d.name || p.name || '')}"></div><div class="f">Phone<input id="pf_p" value="${H(d.phone)}"></div><div class="f">Designation<input id="pf_d" value="${H(d.designation)}" placeholder="e.g. Accountant"></div><div class="f">Department<input id="pf_dp" value="${H(d.department)}" placeholder="e.g. Finance"></div></div><div class="bar"><button class="btn p" data-a="pfSave">Save details</button></div></div>
    <div class="card"><h3>Personal settings</h3><div class="pf-g">
    <div class="f">Appearance<div>${seg('theme', pr.theme, [['professional', '☀ Light'], ['dark', '🌙 Dark'], ['auto', '🖥 Auto']])}</div></div>
    <div class="f">Text size<div>${seg('zoom', pr.zoom, [[90, 'Small'], [100, 'Normal'], [112, 'Large'], [125, 'Extra']])}</div></div>
    <div class="f">Screen density<div>${seg('density', pr.density, [['comfortable', 'Comfortable'], ['compact', 'Compact']])}</div></div>
    <div class="f">Open this screen when I sign in<select id="pf_st" data-a="pfStart">${SCREENS.map(([v, l]) => `<option value="${v}" ${pr.start === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="f">Sign me out when idle<div>${seg('idle', pr.idle, [[0, 'Never'], [15, '15 min'], [30, '30 min'], [60, '1 hour']])}</div></div>
    <div class="f">Factory agent sound<div>${seg('sound', pr.sound, [[true, 'On'], [false, 'Off']])}</div></div>
    <div class="f">Factory agent pop-ups<div>${seg('popups', pr.popups, [[true, 'On'], [false, 'Off']])}</div></div>
    <div class="f">Animations<div>${seg('motion', pr.motion, [[true, 'On'], [false, 'Off']])}</div></div></div></div>
    <div class="card"><h3>Your access</h3>${p.role === 'owner' ? '<p>Owner: every factory, full control.</p>' : facs.map(f => `<p style="margin:4px 0"><b>${H(f.name)}</b> · ${H((E.ROLE || {})[(p.access || {})[f.id]] || (p.access || {})[f.id] || 'No access')}</p>`).join('') || '<p class="muted">No factory access yet.</p>'}<p class="muted">Menu sections hidden for you: ${E.hiddenGroups().length ? H(E.hiddenGroups().join(', ')) : 'none'}. What you may change is set by the owner in Users &amp; Access.</p></div>`;
  });
  E.A.pfSave = async () => {
    try { const ok = await P.saveMe({ name: E.val('pf_n'), phone: E.val('pf_p'), designation: E.val('pf_d'), department: E.val('pf_dp') }); E.toast(ok ? 'Saved' : 'Saved on this device only (cloud not available)', ok ? 'success' : 'warning'); E.go(); } catch (e) { E.toast(e.message, 'error'); }
  };
  E.A.pfSet = async v => { const [k, raw] = String(v).split(':'); const val = raw === 'true' ? true : raw === 'false' ? false : /^\d+$/.test(raw) ? +raw : raw; await P.savePrefs({ [k]: val }); E.go(); };
  E.A.pfStart = () => P.savePrefs({ start: E.val('pf_st') });
  document.addEventListener('change', e => { if (e.target && e.target.id === 'pf_st') E.A.pfStart(); });
  E.nav('System', 'myprofile', '👤', 'My Profile');

  /* ----- owner: everyone's details + hidden menu sections ----- */
  const people = () => { const us = (E.sync.users || []).slice(); if (E.OWNER && !us.some(u => u.id === E.OWNER)) us.unshift({ id: E.OWNER, email: E.OWNER, role: 'owner', name: '' }); return us; };
  E.route('userprofiles', 'User Profiles', () => {
    if (!E.isOwner || !E.isOwner()) return '<div class="card bad">Only owners can see everyone\'s profiles.</div>';
    const us = people(), rows = us.map(u => { const d = P.details(u.id); return `<tr><td><b>${H(d.name || u.name || u.id)}</b><div class="muted">${H(u.id)}</div></td><td>${u.role === 'owner' ? 'Owner' : 'Staff'}</td><td>${H(d.designation)}<div class="muted">${H(d.department)}</div></td><td>${H(d.phone)}</td><td>${ago(u.lastLoginAt)}</td><td>${u.role === 'owner' ? '<span class="muted">Sees everything</span>' : H((u.hide || u.hiddenSections || []).join(', ') || 'None hidden')}</td><td class="r"><button class="btn sm" data-a="upEdit" data-id="${H(u.id)}">Edit</button></td></tr>`; }).join('');
    return `<div class="bar"><span class="gap"></span><button class="btn" data-a="upCsv">Save CSV</button></div><div class="tw"><table><thead><tr><th>Person</th><th>Type</th><th>Designation / department</th><th>Phone</th><th>Last sign-in</th><th>Hidden menu sections</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="muted">No people yet</td></tr>'}</tbody></table></div><p class="muted">Hiding a section only tidies that person's menu. What they can change is still set in Users &amp; Access.</p>`;
  });
  E.nav('System', 'userprofiles', '🪪', 'User Profiles', false); (E.N.find(n => n.id === 'userprofiles') || {}).only = 'owner';
  E.A.upEdit = id => {
    const u = people().find(x => x.id === id); if (!u) return; const d = P.details(id), hid = u.hide || [];
    E.modal('Profile · ' + (d.name || id), `<div class="pf-g"><div class="f">Name<input id="up_n" value="${H(d.name || u.name || '')}"></div><div class="f">Phone<input id="up_p" value="${H(d.phone)}"></div><div class="f">Designation<input id="up_d" value="${H(d.designation)}"></div><div class="f">Department<input id="up_dp" value="${H(d.department)}"></div></div>
    <div class="f">Private note (only owners see it)<textarea id="up_note" rows="2">${H(u.ownerNote || '')}</textarea></div>
    ${u.role === 'owner' ? '<p class="muted">Owners always see every menu section.</p>' : `<div class="f">Menu sections this person sees<div class="pf-g">${GROUPS.map((g, i) => `<label><input type="checkbox" id="up_g${i}" ${hid.includes(g) ? '' : 'checked'}> ${g}</label>`).join('')}</div><small class="muted">Dashboard and System always show.</small></div>`}`,
      `<button class="btn p" data-a="upSave" data-id="${H(id)}">Save</button>`, true);
  };
  E.A.upSave = async id => {
    try {
      const u = people().find(x => x.id === id), patch = { name: E.val('up_n'), phone: E.val('up_p'), designation: E.val('up_d'), department: E.val('up_dp'), ownerNote: E.val('up_note') };
      if (u && u.role !== 'owner') patch.hide = GROUPS.filter((g, i) => { const c = E.$('up_g' + i); return c && !c.checked; });
      const ok = await cloud(id, patch, true); if (!ok) throw new Error('Could not save to the cloud. Check your connection and that you are signed in as an owner.');
      E.A.close && E.A.close(); E.toast('Saved', 'success'); E.go();
    } catch (e) { E.toast(e.message, 'error'); }
  };
  E.A.upCsv = () => { const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"'; E.download('user-profiles.csv', ['Name,Email,Type,Designation,Department,Phone,Last sign-in,Hidden sections'].concat(people().map(u => { const d = P.details(u.id); return [d.name || u.name, u.id, u.role === 'owner' ? 'Owner' : 'Staff', d.designation, d.department, d.phone, u.lastLoginAt || '', (u.hide || u.hiddenSections || []).join('; ')].map(q).join(','); })).join('\n'), 'text/csv'); };
})(window.ERP);
