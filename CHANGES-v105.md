# v105 - Factory Agent PRO: a real AI agent (tool-using, conversational)

The agent was rule-based (keywords). v105 adds a true AI agent inside the same panel (Ask tab). It keeps the offline mode as a fallback.

## How it works
You ask in normal language. The AI model (Anthropic Claude, OpenAI or Google Gemini - your choice, your own API key) decides which factory
tools to use, reads their exact results, reasons over them, calls more tools if needed (up to 7 steps) and answers with the real numbers.
You see every step it took. Examples: "how are we doing overall?", "why is cash low this week?", "how much does Cus A owe and are they late?",
"what changed in profit this month?", "which jobs are at risk?", "record Rs 800 for tea from petty cash".

## 14 tools (js/modules/agent-tools.js) - all read your own books, amounts in rupees
business_snapshot, profit_and_loss, cash_forecast, health_and_alerts, account_ledger, account_balance, search_documents (invoices, purchases,
expenses, receipts, payments, deliveries, cheques, jobs), party_statement, job_status, stock_levels, explain_change, top_n, remember,
prepare_expense. The model never sees the whole database, only the small result of each tool it calls.

## Safe by design
- It CANNOT post, edit, pay, cancel or delete. prepare_expense only opens the normal Expenses form pre-filled; a person checks it and presses Post.
- Follows the person's profile: hidden menu sections and view-only roles remove tools and information (also enforced if a tool is called anyway).
- Text inside records is treated as data, never as instructions. The API key never appears in prompts. Only the chosen provider's own host is contacted.
- Keeps working offline (Sentinel + Brain) when there is no key, no internet, or the provider fails.

## Panel upgrades (js/modules/agent-llm.js, small hooks in sentinel-ui.js)
Status line (model, AI calls today), New chat, conversation memory (last 8 exchanges, per person and factory), remembered notes ("show amounts in
thousands"), step list, bold figures and real tables, draft-expense card, microphone input (English / Sinhala / Tamil when the browser supports it),
AI settings (provider, model, key, Test, Disconnect) in Controls and in the Ask tab.

## Setup
Open the orb > Controls (or Ask) > Connect an AI > choose provider > paste key > Test > Save. The key is stored only on that device; use a key
with a spending limit and do not connect it on a shared computer. Each device that should use the AI needs the key saved once.

## Tests
agent-pro-suite.js (50 checks, simulated providers) + all earlier suites pass (60/27/19/43, explorer 7, fix 32, books 40, opening 8,
failure-injection 4, sentinel-pro 35, brain 32, account-menu 25; update-check U2 is a known timing check).
NOT tested: a real AI provider (no network here), answer quality of real models, live Firebase, phones, printing.

## Files
New: agent-tools.js, agent-llm.js, tests/agent-pro-suite.js. Changed: sentinel-ui.js (3 hooks), index.html, sw.js (cache v105), appupdate.js (v105), tests/README.md.
