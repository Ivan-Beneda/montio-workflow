# Montio

Explore the lifecycle of a partner reward in a fictional workspace. This separate, public implementation demonstrates the workflow behind the Montio project.

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=montio-workflow&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=montio-workflow) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![Interactive partner rewards workflow using fictional cases](docs/preview.webp)

## Try it

1. Start with the sample records. Switch **Online** to **Offline** and file a sale for device MX-1005, model Aqua 12. On its device record, claim commissioning as well. A second sale is blocked before submission. The model stays tied to that device.
2. Reconnect and open **Review**. Select all four pending claims, inspect the item list and approve the selection. The approved balance is now €505. A rejected request can instead be filed again, with its earlier decision retained.
3. In **Payouts**, select all approved items except #003. Check the €470 total and the remaining €35 before confirming the simulation. The journal opens at payout M-002.
4. Choose **Payout** in the journal filter, then search for MX-1005. The full matching payout includes four lines. Open the claims from the statement, return to that selection, print the A4 statement or export its lines to CSV.

[Mobile claim](docs/entry.webp) · [Payout review](docs/decision.webp) · [Statement and totals](docs/breakdown.webp)

## How it works

- `src/ledger.ts` folds a bounded sequence of operations into a fresh ledger. Amounts are derived from sample products and stored in integer cents.
- A serial has one product model. Duplicate active claims for the same action are blocked. Only approved claims can enter a payout. The complete batch must pass validation before balances change.
- [The device and batch tools](src/reports.ts) link sale and commissioning by serial, preview all proposed changes and generate claim, journal and statement CSVs in integer cents. Selection spans pages. A filtered payout summary includes every item in each matching batch.
- [The workspace](src/workspace.js) uses the existing operation list in this browser. Supported browsers serialise cooperating tabs with Web Locks. A stale tab must reload before committing. An open claim can keep its draft during that reload. Without Web Locks a snapshot check still detects earlier changes, but simultaneous writes can race.
- [The views](src/views.js) provide a sortable claim list, a device record and a balance journal. The four equipment illustrations are schematic drawings for the fictional models. Escape returns from a detail or closes a dialog. Checkboxes select the visible page and the batch toolbar reports additional selections outside it.
- [The journal calculation](src/ledger.ts) rebuilds the approved balance at each event. Each payout line must match one earlier approval and its recorded rate. The final available and paid sums must agree with the claim states. A successful response only establishes internal consistency for the supplied sample operations.

## Run locally

Use Node.js 24 or newer. From the repository root run

```sh
npm ci
npm run check
npm test
npm start
```

Open [English](http://127.0.0.1:4173/) or [Slovak](http://127.0.0.1:4173/?lang=sk). Set `PORT` to choose another local port. Run `npm run build` for the static client in `dist/`.

## Verification service

The local server accepts JSON at `POST /api/lab`. The portfolio mounts the same handler at `POST /api/montio`. The handler receives a list of operations (`ops`) and recomputes totals, event count and claim count. Requests over 32 KiB are rejected. The handler keeps no account, database or replay archive. Static-only hosting leaves the client functional without server confirmation.

## Design references

Checked on 18 December 2026. The [Slovak Bosch partner programme](https://www.bosch-homecomfort.com/sk/sk/rodinne-a-bytove-domy/pre-partnerov/) describes rewards for installed equipment, while [Viessmann Slovakia](https://www.viessmann.sk/sk/obchodni-partneri/montazni-partneri/instalateri.html) describes installer work through commissioning and maintenance. These informed the choice of a device record. The example rates, product drawings, €50 minimum, decisions and approval rules are local design choices.

[Stripe’s reconciliation report](https://docs.stripe.com/reports/payout-reconciliation) helped shape the link between a payout and its individual lines. The demo has no Stripe integration. The interaction design uses [Carbon’s table selection guidance](https://carbondesignsystem.com/components/data-table/usage/), [GOV.UK’s review step](https://design-system.service.gov.uk/patterns/check-answers/) and W3C guidance on [sortable headers](https://www.w3.org/WAI/ARIA/apg/patterns/table/examples/sortable-table/) and [dialog focus](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Technical references include [same-origin Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) and [printing page counters](https://developer.chrome.com/blog/print-margins).

## Local checks

The default Node tests cover the ledger, statements and loopback HTTP service, including malformed JSON, unknown fields, duplicate payments and the 32 KiB limit for both fixed and streamed requests.

For the optional browser suite make Playwright and axe-core resolvable by Node, build the client and run the following in PowerShell with Edge available.

```powershell
npm run build
$env:CHANNEL = 'msedge'
node --test tests/*.test.mjs tests/browser.mjs
```

On 18 December 2026, 16 Node checks and nine Edge scenarios passed with Node 24, Playwright 1.66 and axe-core 4.14. The browser checks covered two languages, keyboard return paths, one rejected and resubmitted claim, offline edits, cross-tab conflicts, invalid saved data, a mismatched server response and 22 automated accessibility checks. The portfolio route was exercised against the loopback handler using a local route mapping. No public backend was contacted.

Separate layout checks sampled 25 widths from 288 through 1366 pixels across five views in both languages. A four-line payout printed on one page. For a 70-line payout, the two A4 documents each contained all 70 unique device IDs over four pages, with the batch reference on every page. Browser print settings may affect pagination. Accessibility automation covers only the tested states.

## Scope

The original Montio project dates to 3 December 2026. This sandbox uses invented cases, prices and identifiers. It contains no production code, onboarding credentials, real customer records or payment integration. The role switcher is a teaching device. Only use sample values. The offline switch simulates disconnection after opening the demo.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance.
