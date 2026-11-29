/* ACCOUNT MENU (v104) - the round picture at the top right, like Google / Microsoft apps.
   One tap opens: who you are, your factory (and a switcher), quick settings (appearance, text size, agent sound), shortcuts to
   My Profile / Users & Access / Audit Trail / Notifications / Daily Briefing / the factory agent, keyboard shortcuts, install app,
   check for updates, cloud status, switch account and sign out. Keyboard: Alt+M opens it, Esc closes it. */
(E => {
  'use strict';
  const P = () => E.profiles, H = s => E.esc(String(s == null ? '' : s));
  const AM = E.acctMenu = { open: false };
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  const css = document.createElement('style');
  css.textContent = `#uchip{display:none!important}
  #acctb{border:0;background:none;padding:2px;cursor:pointer;border-radius:50%;display:inline-flex;align-items:center;margin-right:4px}#acctb:focus-visible,#acctb[aria-expanded=true]{outline:2px solid var(--ac)}
  #acctb .av{width:32px;height:32px;border-radius:50%;background:var(--ac);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:600;overflow:hidden}#acctb .av img{width:100%;height:100%;object-fit:cover}
  #acctp{position:fixed;top:54px;right:10px;width:360px;max-width:calc(100vw - 20px);max-height:calc(100vh - 70px);overflow:auto;background:var(--s);color:var(--tx,inherit);border:1px solid var(--bd);border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.28);z-index:99995;padding:14px;display:none}
  #acctp.o{display:block}#acctp .hd{display:flex;gap:12px;align-items:center;padding:6px 4px 12px}#acctp .big{width:56px;height:56px;border-radius:50%;background:var(--ac);color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600;overflow:hidden;flex:0 0 56px}#acctp .big img{width:100%;height:100%;object-fit:cover}
  #acctp .pill{display:inline-block;font-size:11px;padding:2px 8px;border-radius:20px;background:var(--bg);border:1px solid var(--bd)}
  #acctp .sec{border-top:1px solid var(--bd);padding:10px 0 2px;margin-top:8px}#acctp .sec>small{display:block;color:var(--mu,#777);font-size:11px;letter-spacing:.5px;text-transform:uppercase;margin:0 4px 6px}
  #acctp .it{display:flex;gap:10px;align-items:center;width:100%;border:0;background:none;color:inherit;text-align:left;padding:9px 8px;border-radius:10px;cursor:pointer;font-size:14px}#acctp .it:hover,#acctp .it:focus-visible{background:var(--bg);outline:none}#acctp .it .k{margin-left:auto;font-size:11px;color:var(--mu,#777);border:1px solid var(--bd);border-radius:6px;padding:1px 6px}
  #acctp .row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;font-size:13px}#acctp .seg{display:inline-flex;border:1px solid var(--bd);border-radius:9px;overflow:hidden}#acctp .seg button{border:0;background:var(--s);color:inherit;padding:5px 10px;cursor:pointer;font-size:12px}#acctp .seg button.on{background:var(--ac);color:#fff}
  #acctp .ft{display:flex;gap:8px;margin-top:10px}#acctp .ft button{flex:1}@media(max-width:600px){#acctp{top:48px;right:6px;left:6px;width:auto}}`;
  document.head.appendChild(css);

  const who = () => E.profile || null;
  const avatar = p => { const nm = (p && (p.name || p.email)) || '?', ph = (p && p.photo) || (E.sync && E.sync.user && E.sync.user.photoURL) || ''; return ph ? `<img src="${H(ph)}" referrerpolicy="no-referrer" alt="" onerror="this.remove()">` : H(nm[0].toUpperCase()); };

  /* the round button in the top bar */
  const mount = () => {
    const tr = document.querySelector('header.top .tr'); if (!tr) return;
    let b = E.$('acctb');
    if (!who() || (E.sync && E.sync.granted === false && !E.profile)) { if (b) b.style.display = 'none'; return; }
    if (!b) { b = document.createElement('button'); b.id = 'acctb'; b.type = 'button'; b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('data-a', 'acctToggle'); tr.appendChild(b); }
    const p = who(), html = `<span class="av" title="${H((p.name || p.email) + ' · account')}">${avatar(p)}</span>`;
    b.style.display = ''; if (b.dataset.h !== html) { b.innerHTML = html; b.dataset.h = html; }
    if (!E.$('acctp')) { const d = document.createElement('div'); d.id = 'acctp'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Account menu'); document.body.appendChild(d); }
  };
  setInterval(mount, 1000); document.addEventListener('DOMContentLoaded', mount); if (document.readyState !== 'loading') mount();

  const seg = (k, cur, opts) => `<span class="seg">${opts.map(([v, l]) => `<button type="button" class="${String(cur) === String(v) ? 'on' : ''}" data-a="acctSet" data-id="${k}:${v}">${l}</button>`).join('')}</span>`;
  const item = (ico, label, act, id, key) => `<button type="button" class="it" data-a="${act}" ${id ? `data-id="${H(id)}"` : ''} role="menuitem"><span>${ico}</span><span>${label}</span>${key ? `<span class="k">${key}</span>` : ''}</button>`;
  const go = r => { close(); location.hash = '#/' + r; };

  const render = () => {
    const p = who(); if (!p) return '';
    const pr = P() ? P().prefs() : {}, d = P() ? P().details() : {}, owner = E.isOwner && E.isOwner(), facs = E.visibleFactories ? E.visibleFactories() : E.D.factories;
    const cur = E.factory && E.factory(), role = (E.ROLE || {})[E.role] || E.role || '';
    const detail = [d.designation, d.department].filter(Boolean).join(' · ');
    const lvl = E.sync && E.sync.level, col = lvl === 'ok' ? '#16a34a' : lvl === 'bad' ? '#dc2626' : '#d97706';
    return `<div class="hd"><div class="big">${avatar(p)}</div><div style="min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis">${H(d.name || p.name || p.email)}</b><div class="muted" style="font-size:12px;overflow:hidden;text-overflow:ellipsis">${H(p.email)}</div>${detail ? `<div class="muted" style="font-size:12px">${H(detail)}</div>` : ''}<span class="pill">${owner ? 'Owner' : H(role)}</span></div></div>
    ${item('👤', 'My profile &amp; settings', 'acctGo', 'myprofile', 'Alt+P')}
    ${owner ? item('🔐', 'Users &amp; access', 'acctGo', 'access') + item('🪪', 'User profiles', 'acctGo', 'userprofiles') : ''}
    <div class="sec"><small>Factory</small>${facs.length > 1 ? facs.map(f => `<button type="button" class="it" data-a="acctFac" data-id="${H(f.id)}" role="menuitemradio" aria-checked="${cur && cur.id === f.id}"><span>${cur && cur.id === f.id ? '✅' : '🏭'}</span><span>${H(f.name)}</span></button>`).join('') : `<div class="row"><span>🏭 ${H((cur && cur.name) || 'No factory yet')}</span></div>`}</div>
    <div class="sec"><small>Quick settings</small>
      <div class="row"><span>Appearance</span>${seg('theme', pr.theme, [['professional', '☀'], ['dark', '🌙'], ['auto', 'Auto']])}</div>
      <div class="row"><span>Text size</span>${seg('zoom', pr.zoom, [[90, 'A-'], [100, 'A'], [112, 'A+'], [125, 'A++']])}</div>
      <div class="row"><span>Agent sound</span>${seg('sound', pr.sound, [[true, 'On'], [false, 'Off']])}</div></div>
    <div class="sec"><small>Work faster</small>
      ${item('🤖', 'Factory agent', 'acctAgent', '', 'Alt+A')}${item('📋', 'Daily briefing', 'acctGo', 'briefing', 'Alt+B')}${item('🔎', 'Transaction explorer', 'acctGo', 'txn', 'Alt+L')}${item('🕑', 'Audit trail (who did what)', 'acctGo', 'audit')}${item('🔔', 'Notification center', 'acctGo', 'notify')}</div>
    <div class="sec"><small>App</small>
      ${deferred ? item('📲', 'Install this app', 'acctInstall') : ''}${item('🔄', 'Check for updates (' + H(window.APP_VERSION || '') + ')', 'forceUpdate')}${item('🖨', 'Print this screen', 'acctPrint')}${item('⛶', 'Full screen', 'acctFull')}
      <div class="row"><span>☁ Cloud</span><b style="color:${col}">${H((E.sync && E.sync.state) || 'Local only')}</b></div>
      <div class="row"><span>Shortcuts</span><span class="muted" style="font-size:12px">Alt+M menu · Alt+P profile · Alt+B briefing · Alt+A agent · Alt+L explorer · Esc close</span></div></div>
    <div class="ft"><button type="button" class="btn" data-a="cloudSwitch">Switch account</button><button type="button" class="btn d" data-a="cloudOut">Sign out</button></div>`;
  };

  function open() { mount(); const pn = E.$('acctp'), b = E.$('acctb'); if (!pn || !b) return; pn.innerHTML = render(); pn.classList.add('o'); b.setAttribute('aria-expanded', 'true'); AM.open = true; const f = pn.querySelector('.it'); f && f.focus(); }
  function close() { const pn = E.$('acctp'), b = E.$('acctb'); pn && pn.classList.remove('o'); b && b.setAttribute('aria-expanded', 'false'); AM.open = false; }
  AM.openMenu = open; AM.closeMenu = close;
  E.A.acctToggle = () => AM.open ? close() : open();
  E.A.acctGo = r => go(r);
  E.A.acctFac = async id => { close(); try { await E.sync.switchTo(id); } catch (e) { E.toast(e.message || 'Could not switch', 'error'); } };
  E.A.acctAgent = () => { close(); if (E.A.snOrb) E.A.snOrb(); else go('briefing'); };
  E.A.acctSet = async v => { const [k, raw] = String(v).split(':'), val = raw === 'true' ? true : raw === 'false' ? false : /^\d+$/.test(raw) ? +raw : raw; if (P()) await P().savePrefs({ [k]: val }); const pn = E.$('acctp'); if (pn && AM.open) pn.innerHTML = render(); };
  E.A.acctPrint = () => { close(); setTimeout(() => window.print(), 100); };
  E.A.acctFull = () => { close(); const d = document; d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen && d.documentElement.requestFullscreen(); };
  E.A.acctInstall = async () => { if (!deferred) return; close(); deferred.prompt(); try { await deferred.userChoice; } catch (e) { } deferred = null; };
  const oTheme = E.A.theme; E.A.theme = () => { const dark = document.documentElement.dataset.theme !== 'dark'; if (P() && who()) P().savePrefs({ theme: dark ? 'dark' : 'professional' }); else oTheme && oTheme(); };

  /* close on outside click / Esc / navigation; keyboard shortcuts */
  document.addEventListener('click', e => { if (AM.open && !e.target.closest('#acctp') && !e.target.closest('#acctb')) close(); });
  addEventListener('hashchange', close);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && AM.open) { close(); const b = E.$('acctb'); b && b.focus(); return; }
    if (!e.altKey || e.ctrlKey || e.metaKey || !E.fid) return;
    const k = e.key.toLowerCase(), map = { m: () => E.A.acctToggle(), p: () => go('myprofile'), b: () => go('briefing'), a: () => E.A.acctAgent() };
    if (map[k]) { e.preventDefault(); map[k](); }
  });
  /* arrow keys inside the menu */
  document.addEventListener('keydown', e => { if (!AM.open || !['ArrowDown', 'ArrowUp'].includes(e.key)) return; const its = [...E.$('acctp').querySelectorAll('.it')], i = its.indexOf(document.activeElement); e.preventDefault(); (its[(i + (e.key === 'ArrowDown' ? 1 : -1) + its.length) % its.length] || its[0]).focus(); });
})(window.ERP);
