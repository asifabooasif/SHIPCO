# v104 - account menu, profiles restored, and a much smarter factory agent (on top of v103)

## Why v102 / v103 looked "not updated"
The repository you uploaded was v103 but **js/modules/profiles.js (the v102 file) was missing**. index.html and sw.js both point to it, so the
profile features never loaded, hidden menu sections did nothing, and the browser could not finish installing the new offline cache.
v104 contains profiles.js again (rebuilt and extended). Upload ALL files from this zip.

## 1. Account menu (the round picture at the top right, like Google)
One tap opens: your photo/initial, name, email, role, designation; My profile; Users & access and User profiles (owners); your factory and a
factory switcher; quick settings (appearance Light / Dark / Auto, text size, agent sound); factory agent, Daily briefing, Transaction explorer,
Audit trail, Notification center; Install app (when the browser offers it); Check for updates (shows the running version); Print this screen;
Full screen; cloud status; keyboard shortcuts; Switch account; Sign out.
Keyboard: Alt+M menu, Alt+P profile, Alt+B briefing, Alt+A agent, Alt+L explorer, Esc closes. Works with arrow keys and on phones.
File: js/modules/accountmenu.js. The old name chip is hidden.

## 2. Profiles and personal settings (js/modules/profiles.js)
- **My Profile** (everyone): name, phone, designation, department; appearance, text size, density (comfortable / compact), the screen that opens
  at sign-in, sign out when idle (15 / 30 / 60 min), agent sound / pop-ups / animations; your access and hidden sections.
- **User Profiles** (owners): everyone's details, a private note, which menu sections each person sees; Save CSV.
- Saved in the cloud on the person's own entry when allowed; otherwise on that device, and the screen says so.
- **Publish firebase/firestore.rules** (Firebase Console > Firestore > Rules > paste > Publish). The only change: people may edit their own
  phone, designation, department and settings. They still cannot touch role, access or hidden sections.

## 3. Sentinel Brain - the factory agent gets intelligence (js/modules/sentinel-brain.js)
- **Business Health score (0-100)**: cash, collections, profit, stock cover, books integrity, jobs on time. Each part says why, and the fix
  that gains the most points. Overview > Business Health, and a health card at the top of the Daily Briefing.
- **Anomaly detection** (each becomes an agent task with what / why / steps): unusual expense for its account; supplier price spike;
  cheaper supplier for the same item; job cost drift against earlier jobs; selling below cost or thin margin; heavy discounts.
- **Why explainer**: "why did profit / expenses / sales change", and where cash went: this month so far against the same number of days
  before, down to the accounts and customers that caused it.
- **Smart Ask**: periods (yesterday, last week, last 30 days, in October, last year), names (customers, suppliers, articles), compare,
  top-N, "slowest paying", weekly summary, "how can I improve profit", "anything unusual", "business health", and follow-ups such as
  "and last month?" or "what about Cus B". Everything else falls through to the older answers.
- It never posts entries by itself.

## Files
New: profiles.js, accountmenu.js, sentinel-brain.js, tests/account-menu-suite.js, tests/sentinel-brain-suite.js.
Changed: index.html, sw.js (cache v104), js/modules/appupdate.js (v104), firebase/firestore.rules, tests/README.md, tests/update-check.js.

## Tests on this build
Suites 1-4: 60 / 27 / 19 / 43 - explorer 7 - fix-suite 32 - books-suite 40 - opening-balances 8 - failure-injection 4 of 4 -
sentinel-pro 35 (the two profile checks that failed on the incomplete upload now pass) - sentinel-brain 32 (incl. 82-step November cycle) -
account-menu 25 - update-check 6 (U2 is a timing check against the test web server and can fail right after another run; it passed 3 of 3 on rerun).

## Not tested
Live Firebase with real users and the rules, your real data, printing, and phone browsers. Try on a copy of your data first.

## After uploading
1. Upload every file and folder to the repo and commit. 2. Wait a minute, open the site, press Ctrl+Shift+R (phone: close and reopen twice).
3. The badge at the top must read v104; the round picture opens the account menu.
