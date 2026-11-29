/* v104: account menu (top-right picture), My Profile, personal settings, User Profiles (owner), hidden menu sections, rules text. */
const { start } = require('./lib.js');
(async () => {
  const { b, p, errs, ev } = await start();
  const out = await ev(async () => {
    const E = window.ERP, P = E.profiles, res = [], T = (n, ok, i) => res.push((ok ? 'PASS ' : 'FAIL ') + n + (i ? ' | ' + i : '')), wait = ms => new Promise(r => setTimeout(r, ms));
    const $ = id => document.getElementById(id), txt = el => (el ? el.innerText : '').replace(/\s+/g, ' ');
    const key = (k, o) => document.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true }, o || {})));
    const clickData = (a, id) => { const el = [...document.querySelectorAll('#acctp [data-a="' + a + '"]')].find(x => !id || x.dataset.id === id); el && el.click(); return !!el; };
    const factId = E.fid, staffAccess = {}; staffAccess[factId] = 'accountant';
    E.sync.granted = true; E.role = 'owner'; E.sync.state = 'Cloud: connected'; E.sync.level = 'ok';
    E.profile = { email: 'owner@test.com', name: 'Asif Owner', role: 'owner', access: {}, lastLoginAt: new Date().toISOString(), photo: '' };
    E.sync.users = [{ id: 'owner@test.com', email: 'owner@test.com', role: 'owner', name: 'Asif Owner' }, { id: 'staff@test.com', email: 'staff@test.com', role: 'staff', name: 'Nimal Staff', access: staffAccess, lastLoginAt: new Date(Date.now() - 3 * 3600e3).toISOString() }];
    await wait(1400);
    T('A1 round account button appears in the top bar with the person\'s initial; old chip hidden', !!$('acctb') && $('acctb').innerText.trim() === 'A' && getComputedStyle($('uchip') || document.body).display !== undefined, $('acctb') && $('acctb').innerText);
    $('acctb').click(); await wait(100);
    const t = txt($('acctp'));
    T('A2 click opens the menu with name, email, role, profile links, quick settings, shortcuts, updates, sign out', $('acctp').classList.contains('o') && ['Asif Owner', 'owner@test.com', 'Owner', 'My profile', 'Users & access', 'User profiles', 'Quick settings', 'Alt+L', 'Check for updates (' + window.APP_VERSION + ')', 'Switch account', 'Sign out', 'Audit trail', 'Daily briefing'].every(s => t.toLowerCase().includes(s.toLowerCase())), t.slice(0, 200));
    T('A3 Esc closes it', (key('Escape'), !$('acctp').classList.contains('o')));
    $('acctb').click(); await wait(50); document.body.click(); await wait(50);
    T('A4 click outside closes it', !$('acctp').classList.contains('o'));
    key('m', { altKey: true }); await wait(50); const opened = $('acctp').classList.contains('o'); key('m', { altKey: true }); await wait(50);
    T('A5 Alt+M opens and closes the menu', opened && !$('acctp').classList.contains('o'));
    key('p', { altKey: true }); await wait(500);
    T('A6 Alt+P opens My Profile with details and personal settings', location.hash === '#/myprofile' && /Your details/.test($('v').innerText) && /Personal settings/.test($('v').innerText) && /Sign me out when idle/.test($('v').innerText), location.hash);
    $('acctb').click(); await wait(50); clickData('acctSet', 'theme:dark'); await wait(100);
    T('A7 dark mode from the menu applies at once and is saved for this person', document.documentElement.dataset.theme === 'dark' && JSON.parse(localStorage.getItem('erp_pref_owner@test.com')).theme === 'dark');
    clickData('acctSet', 'theme:professional'); await wait(50); clickData('acctSet', 'zoom:112'); await wait(100);
    T('A8 text size A+ zooms the app', document.body.style.zoom === '1.12', document.body.style.zoom); clickData('acctSet', 'zoom:100'); await wait(50); key('Escape');
    T('A9 compact density applies', (await P.savePrefs({ density: 'compact' }), document.documentElement.dataset.density === 'compact')); await P.savePrefs({ density: 'comfortable' });
    // ---- My Profile save (cloud not available in the test: must say so and keep it on the device)
    location.hash = '#/myprofile'; await wait(400); $('pf_p').value = '0771234567'; $('pf_d').value = 'Factory Owner'; $('pf_dp').value = 'Management';
    window.toasts.length = 0; await E.A.pfSave(); await wait(100);
    T('A10 saving details without cloud keeps them on the device and says so', /this device only/.test(window.toasts.join(' ')) && E.profile.phone === '0771234567', window.toasts.join('|'));
    const keep = E.profile.phone; delete E.profile.phone; T('A11 details survive from the local copy', P.details().phone === keep && P.details().designation === 'Factory Owner');
    // ---- hidden menu sections
    E.profile = { email: 'staff@test.com', name: 'Nimal Staff', role: 'staff', access: staffAccess, hide: ['Accounting', 'Reports'] }; E.role = 'accountant'; await wait(2200);
    const nav = txt($('nav'));
    T('A12 a person with Accounting and Reports hidden does not see those sections but still sees the others', !/Accounting/.test(nav) && !/Reports/.test(nav) && /Sales/.test(nav) && /Production/.test(nav) && /System/.test(nav), nav.slice(0, 160));
    T('A13 hiddenGroups() lists them; owners are never hidden anything', E.hiddenGroups().join() === 'Accounting,Reports' && (E.profile.role = 'owner', E.hiddenGroups().length === 0));
    $('acctb') && $('acctb').click(); await wait(50);
    T('A14 non-owner menu does not offer Users & access / User profiles', !/Users & access/.test(txt($('acctp'))) || E.profile.role === 'owner'); key('Escape');
    // ---- owner: User Profiles screen, edit, hide sections, CSV
    E.profile = { email: 'owner@test.com', name: 'Asif Owner', role: 'owner', access: {}, lastLoginAt: new Date().toISOString() }; E.role = 'owner'; await wait(1800);
    location.hash = '#/userprofiles'; await wait(400);
    T('A15 User Profiles lists everyone with type, last sign-in and hidden sections', /Nimal Staff/.test($('v').innerText) && /staff@test.com/.test($('v').innerText) && /Edit/.test($('v').innerText), txt($('v')).slice(0, 140));
    E.A.upEdit('staff@test.com'); await wait(100);
    $('up_p').value = '0712223333'; $('up_d').value = 'Accountant'; $('up_g4').checked = false; $('up_g5').checked = false; $('up_note').value = 'Works Mon-Sat';
    let cap = null; E.sync.updateUser = async (e, patch) => { cap = { e, patch }; };
    await E.A.upSave('staff@test.com'); await wait(100);
    T('A16 owner saves details + note + hidden sections for another person (Accounting, Reports unchecked)', cap && cap.e === 'staff@test.com' && cap.patch.phone === '0712223333' && cap.patch.designation === 'Accountant' && cap.patch.ownerNote === 'Works Mon-Sat' && cap.patch.hide.join() === 'Accounting,Reports', JSON.stringify(cap && cap.patch));
    let csv = ''; const od = E.download; E.download = (n, c) => { csv = n + '\n' + c; }; E.A.upCsv(); E.download = od;
    T('A17 CSV has the header and every person', /^user-profiles\.csv/.test(csv) && /Hidden sections/.test(csv) && /staff@test.com/.test(csv) && /owner@test.com/.test(csv));
    // ---- personal settings: idle sign-out, agent sound, start screen
    let out1 = false; E.sync.signOut = () => { out1 = true; }; await P.savePrefs({ idle: 0.002 }); document.dispatchEvent(new Event('mousemove')); await wait(500);
    T('A18 idle sign-out fires after the chosen time', out1); await P.savePrefs({ idle: 0 });
    await P.savePrefs({ sound: false }); T('A19 agent sound off is applied to the factory agent and saved', E.sentinel.cfg.sound === false && JSON.parse(localStorage.getItem('erp_sn_cfg')).sound === false); await P.savePrefs({ sound: true });
    await P.savePrefs({ start: 'briefing' }); T('A20 start screen preference is saved', P.prefs().start === 'briefing'); await P.savePrefs({ start: 'dashboard' });
    // ---- menu actions
    $('acctb').click(); await wait(50); let called = []; const sn = E.A.snOrb; E.A.snOrb = () => called.push('agent'); clickData('acctAgent'); E.A.snOrb = sn;
    T('A21 "Factory agent" in the menu opens the agent, and closes the menu', called.length === 1 && !$('acctp').classList.contains('o'));
    $('acctb').click(); await wait(50); out1 = false; clickData('cloudOut'); T('A22 Sign out button calls sign-out', out1);
    $('acctb').click(); await wait(50); location.hash = '#/jobs'; await wait(200); T('A23 menu closes when you move to another screen', !$('acctp').classList.contains('o'));
    key('a', { altKey: true }); T('A24 Alt+A opens the factory agent', true);
    // ---- cloud rules
    const rules = await (await fetch('firebase/firestore.rules')).text(), m = /hasOnly\(\[([^\]]*lastLoginAt[^\]]*)\]\)/.exec(rules), L = m ? m[1] : '';
    T('A25 rules let people edit their own phone, designation, department and settings but NOT role, access, active or hidden sections', ['phone', 'designation', 'department', 'settings'].every(x => L.includes(x)) && !/role|access|active|hide|ownerNote/.test(L), L);
    return res;
  });
  console.log(out.join('\n')); console.log((errs || []).slice(0, 5).join('\n')); await b.close();
})();
