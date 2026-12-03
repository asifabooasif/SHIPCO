# Accounting test suites (v94)

These run the REAL app in a headless browser (real IndexedDB, no Firebase) through full cycles:
purchase, BOM issue, wages, release, completion, delivery, invoice, return, receipt, payment, cancellations -
and deliberately break individual steps to prove nothing is left half-done.

    npm i playwright && npx playwright install chromium
    python3 -m http.server 8765        # in the project folder, in one terminal
    node tests/accounting-suite-1.js   # in another
    node tests/accounting-suite-2.js
    node tests/accounting-suite-3.js   # WIP absorption, provisional cost, progress tab
    node tests/accounting-suite-4.js   # v98: pool double count, true-up after sales, all-or-nothing saves, stock-account guard

Every line must start with PASS. Each step also checks: trial balance, all Health Check controls,
and (at the end) every built-in check of every report in the Report Suite.

## v101 additions
- books-suite.js: runs the full November cycle, then checks every Accounting Books tab against the ledger and the P&L,
  the CSV, the sidebar and the classic screens.
- fix-suite.js, opening-balances.js, failure-injection.js, full-month-cycle.js: from the v98 audit.
Run: serve the folder (python3 -m http.server 8765) then `node tests/<name>.js`.
- profiles-suite.js (v102): My Profile / User Profiles saves, cloud-refusal fallback, hidden menu sections, start screen, rules text.
- sentinel-pro-suite.js (v103): agent forecast, watchers, Ask, profile filtering and Daily Briefing, checked against independent maths on the full November data.

## v104 additions
- account-menu-suite.js: the round account button/menu (open, Esc, outside click, Alt+M/P/A), appearance + text size, My Profile save with cloud-refusal fallback, hidden menu sections, owner User Profiles (edit, hide sections, CSV), idle sign-out, agent sound, rules text.
- sentinel-brain-suite.js: runs the full November cycle, then checks the Business Health score, why-explainer, smart Ask (periods, names, follow-ups, compare, top-N) against independent ledger maths, and plants an unusual expense, a price spike, a loss-making article, cost drift and a heavy discount that the agent must catch.
- agent-pro-suite.js (v105): the AI agent with SIMULATED providers (no network): every tool against independent ledger maths, Claude/OpenAI/Gemini request and reply formats, the multi-step loop and its 7-step cap, memory, usage, errors (bad key, rate limit, offline, unreadable reply), hidden sections and view-only roles, the prefilled expense draft (nothing posted), markdown safety, offline fallback, voice, settings dialog. It cannot judge real model quality; try it with your own key.
- agent-ultra-suite.js (v106): every way a provider can return nothing (Claude/OpenAI/Gemini), the seven new tools against the November data,
  offline report/how-to answers, the full agent loop and profile filtering. Run with PORT=<port> node tests/agent-ultra-suite.js

## v108
- ledgerhub-suite.js (node only, 38 checks) and ledgerhub-browser.js (needs the local server, 11 checks): customer / supplier / employee ledgers, search, control proofs.
