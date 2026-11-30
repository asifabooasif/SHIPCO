# v106 - Factory Agent Ultra (on top of your v105)

## The bug in your screenshot: "The AI returned an empty or unreadable answer"
The provider answered HTTP 200 but with no text and no tool call. Usual causes, all handled now (agent-llm.js):
- Reasoning / thinking models (o-series, gpt-5, Gemini 2.5) spent the whole 1500-token budget before writing -> budget raised
  (Claude 2500, OpenAI/Gemini 4096), reasoning effort set low, Gemini thinking budget capped; if it still stops on length the
  call is retried automatically with twice the budget (up to 16000).
- Gemini MALFORMED_FUNCTION_CALL / odd tool stops -> retried once with tools switched off.
- New reply shapes: OpenAI content sent as an array of parts, Gemini "thought" parts (hidden), Gemini thought signatures (sent back).
- Provider overloaded (HTTP 500/502/503/504/529) -> retried automatically twice.
- Safety blocks -> reported at once with their reason.
- When it still fails, the message now says WHY (e.g. "no readable text (MAX_TOKENS)") and the chat falls back to the built-in answer.
- Latent bug fixed: the "answer now" step after the tool loop sent NO tool list while the history contained tool calls, which the Claude API
  rejects. Tools are now always declared and switched off with tool_choice none.

## "Answers anything": seven new tools (js/modules/agent-ultra.js), all read-only
list_reports (all 66 reports, searchable) - run_report (any report, any period / party / item / account / job / employee; numbers come back clean) -
open_screen (a button to the right screen or report) - describe_data and query_records (filter, sort, group, total ANY collection) -
calculate (exact arithmetic, no eval) - how_to (searches the built-in User Guide).
New system prompt: replies in English, Sinhala, Tamil or mixed; report playbook (list -> run -> summarise -> open button);
general accounting knowledge allowed but labelled; arithmetic through calculate; never an empty reply.
Chat shows an "Open <report>" button after the agent has run a report.

## Offline mode (no AI key) is smarter
"Can you give me reports" now shows a real menu (66 reports in 9 groups, buttons for the most used) instead of a keyword guess.
"Profit and loss report" runs it and shows the headline numbers. "How do I record piece-rate wages?" answers from the User Guide.
Other questions still go to the earlier answers (who owes us, cash forecast, job status ...).

## Profile aware
Reports, queries and screens follow each person's hidden menu sections (no P&L or ledger for someone without Accounting).

## Also fixed
- Guardian false alarm: a half-finished save could flash a red "critical" toast that cleared a moment later. Critical findings are now
  re-checked 1.8 s later and shown only if still there (both the after-post timer and the 5-second interval).
- firebase/firestore.rules now allows people to edit their own phone, designation, department and settings (your account-menu test A25).
  >>> Publish firebase/firestore.rules in the Firebase Console (Firestore > Rules > Publish) or those settings stay on the device only.
- Tests: port is configurable (PORT=8766 node tests/<name>.js). Three agent tests updated for the intended behaviour
  (21 tools; empty replies are retried then reported as kind "empty"; final no-tools call keeps the tool list with tool_choice none).

## Tests on this build
agent-ultra-suite 41 (new) - agent-pro 50 (10 consecutive clean runs) - sentinel-brain 32 - sentinel-pro 35 - account-menu 25 -
accounting suites 60/27/19/43 - explorer 7 - fix-suite 32 - opening balances 8 - failure injection 4 - books 40 - 82-step November cycle 82/82.
update-check U2 is a timing-sensitive check that fails now and then (also on v100 and v105) and passes on re-run.

## Not tested
Live calls to Claude / OpenAI / Gemini (no keys or network here): the failure handling is tested against simulated responses in each
provider's documented format. If the AI still misbehaves, the chat now shows the provider's reason; send me that line.

## Update badge (added after the first v106 zip)
The red badge used to say "Update vNNN" even when the SERVER was older than the running page. It means the website's sw.js shows version NNN.
Now: server newer -> "Update vNNN" (as before); server older -> "Server has vNNN" with the reason (incomplete upload or still deploying).
Test U7 added to tests/update-check.js.
