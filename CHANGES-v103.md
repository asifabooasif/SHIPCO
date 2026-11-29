# v103 - Sentinel Pro: extreme-level upgrade of the factory agent (on top of v102)

Everything from v101 (Accounting Books, classic reports) and v102 (profiles, personal settings) is included.

## What the agent can now do (js/modules/sentinel-pro.js - plugs into Sentinel, old engine untouched)
- **Cash forecast, 30 days**: starts from real cash + bank; adds customer invoices at their due date (party credit days), supplier bills at theirs,
  pending cheques at their date, payroll like the last 35 days, unpaid loan instalments. Shows the lowest point and the first day cash goes negative.
  Overdue customer invoices are NOT counted until paid. A pending cheque is never counted twice against its invoice.
- **New watchers** (each says what is wrong, why, and what to do, with numbers):
  cash shortfall (critical inside 7 days) - duplicate entries (expenses, supplier bills, receipts, payments, cheques) -
  raw-material days of cover from real usage - jobs due/late against % released - customers over their credit limit -
  customers who went quiet - sales pace vs the same days last month - month-end close readiness (10 checks).
- **Ask** - 15+ new plain-language answers: briefing / good morning, forecast / "can we pay", month-end checklist, duplicates, top customers,
  sales today / this month, expenses this month, wages this month, cheques due, jobs overdue, "status of job 12", material cover,
  credit limits, quiet customers, "how much does <name> owe". Anything it does not know falls through to the old answers.
- **Daily Briefing** (Overview > Daily Briefing): greeting, cash, 30-day forecast chart and table, what needs you, month-end checklist,
  duplicates, customers, materials and jobs. Print button.
- **Profile aware**: advice for menu sections a person cannot see is not shown to them; view-only people are told to ask an accountant/owner.
- It still never posts accounting entries by itself.

## Files
New: js/modules/sentinel-pro.js, tests/sentinel-pro-suite.js. Changed: index.html, sw.js, js/core/router.js (E.groupOf), js/modules/appupdate.js (v103).

## Tests on this build (all pass)
sentinel-pro-suite 35 (incl. 82-step November cycle) - profiles 24 - suites 1-4 (60/27/19/43) - explorer 7 - fix-suite 31 -
opening balances 8 - failure injection 4 - books-suite 40. update-check U2 is a timing check that fails now and then on v100 too.

## If the live site still shows an old version
GitHub Pages only changes when you upload the files. 1) Unzip factory-manager-v103.zip. 2) In your repo upload/replace ALL files and folders
(keep the same folder layout), commit. 3) Wait about a minute, open the site and press Ctrl+Shift+R (phone: close the app and reopen it twice;
the service worker swaps to the new version on the second open). 4) The version badge / update check should now read v103.
