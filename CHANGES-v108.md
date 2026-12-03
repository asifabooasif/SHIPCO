# v108 - every ledger appears (customers, suppliers, employees), searchable

## What was wrong in v107
The Ledger Hub only listed the ledgers of the Chart of Accounts (1200, 2000, 1250 ...). Customers, suppliers and employees are not
chart accounts - the journal only knows the control account (1200 Receivables) - so searching a customer name found nothing.

## What v108 does (one file changed: js/modules/ledgerhub.js)
- ALL LEDGERS now lists EVERY ledger: the chart-of-accounts ledgers AND every customer, supplier and employee (advances & loans).
  Search by name, code, phone or group ("nimal", "0771...", "suppliers"). Show-empty is ON by default, and a typed search always finds
  a ledger even when it has no transactions yet.
- LEDGER page: type any customer / supplier / employee / account name; matching ledgers appear as a clickable list under the box
  (works on phones). Opening, every transaction, running Dr / Cr balance, period, search inside, previous / next, star, CSV, Print.
  Customer and supplier ledgers use exactly the same figures as Parties > Statement and the Report Center party ledger (cheques,
  returns, refunds, advances included); each page shows a proof line.
- Every journal entry is linked to its customer / supplier (through the invoice, bill, receipt, payment, delivery or cheque that
  posted it; reversals follow the original). So:
    * in the 1200 / 2000 / bank ledgers, "search inside this ledger" finds a customer's entries by name;
    * the Vouchers register search finds entries by customer / supplier name; CSV has a Customer / supplier column;
    * the entry viewer links to the customer / supplier ledger.
- Control proof: customer ledgers = 1200 less 2400, supplier ledgers = 2000 less 1260, employee ledgers = 1250. Shown on All Ledgers
  and in Books Check. A customer record that drifts from the ledger is flagged (a difference is a real finding - open Health Check).
  The chart-of-accounts total debit = total credit proof is unchanged and does not count the sub-ledgers twice.
- Books Check: month-end depreciation (dated the last day of the month) is no longer flagged as "dated in the future".
- Favourite stars work on customer / supplier / employee ledgers too.

## Files
EDIT js/modules/ledgerhub.js, js/modules/appupdate.js (v108), sw.js (cache lanka-erp-v108)
EDIT tests/ledgerhub-suite.js (38 checks), tests/books-suite.js (month-end date)
NEW  tests/ledgerhub-browser.js (11 checks in a real browser)
NEW  CHANGES-v108.md
Nothing posts differently. No accounting rule, posting or document screen was changed.

## Tested
- node tests/ledgerhub-suite.js : 38 passed.
- node tests/ledgerhub-browser.js (headless Chromium, real app): 11 passed.
- Existing real-browser suites run on this build: accounting-suite-1..4, fix-suite, opening-balances all PASS; books-suite all PASS.
## Not tested
Your real data (I do not have your backup) and phones. Open All Ledgers > search a customer, then Books Check, once after copying.
