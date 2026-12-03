# v107 - Ledger Hub (the Gem ERP accounting structure, built on your factory ledger)

Built on your v106. One new file, five small edits, one new test. Cache name is now lanka-erp-v107.

## What you get (all read straight from the posted journal, so every page agrees with the Trial Balance)
- Accounting > Vouchers (F4 Contra, F5 Payment, F6 Receipt, F7 Journal, F8 Sales, F9 Purchases).
  Payment = ONE credit (the cash / bank account) and one or many debit lines. Receipt = ONE debit and one or many credit lines.
  These open your existing, already-checked voucher forms; control accounts (receivables, payables, wages, stock) stay blocked so sub-ledgers stay exact.
  Below the tiles: a register of EVERY ledger entry with search (entry no, narration, ledger, job, amount), type filter and dates, CSV. Click a line = both sides of the entry.
- Accounting > All Ledgers: every ledger with Opening, Debit, Credit, Closing (Dr/Cr), search, group filter, period (All / This month / This year / dates),
  show-empty, favourites-only, a star on each ledger, CSV. A line at the bottom proves total debit balances = total credit balances.
- Accounting > Ledger: type to search any ledger, previous / next ledger, period, opening balance, every transaction with the other side (particulars),
  running balance in Dr / Cr, search inside the ledger, totals, closing balance checked against the Trial Balance, Print, CSV, star.
- Entry viewer (click any line anywhere): date, type, narration, every debit and credit line with job, totals, reversed-by / reverses links,
  links to each ledger, Print / Cancel for vouchers. Documents (sales, purchases, payroll) must still be cancelled on their own screen.
- Overview > Favourites + a star next to every page title: pin pages, reorder, remove, add from a searchable list, reset; favourite ledgers with balances.
  Saved on the device for each factory (not in the cloud).
- Accounting > Books Check: 11 checks (entries balanced, trial balance, unknown ledgers, one-line entries, negative / two-sided lines, duplicate numbers,
  reversals cancel exactly, vouchers have entries, future dates, every ledger page = trial balance, overdrawn cash / bank).
- Trial Balance rows now open the ledger when clicked.

## Files
- NEW   js/modules/ledgerhub.js
- NEW   tests/ledgerhub-suite.js   (node tests/ledgerhub-suite.js, no browser, 16 checks)
- EDIT  index.html (one script line), sw.js (cache v107 + file list), js/modules/appupdate.js (v107), js/modules/journal.js (Trial Balance rows click through)

## Not changed on purpose
Nothing posts differently. Posting, reversal, locked periods and control-account protection are the existing engine.
Your Ledger Search, Day Book, Cash Book and Trial Balance are untouched.

## Not tested
Not run in a real browser here (the logic is tested against a stand-in ledger). Open each new page once after copying.
