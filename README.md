# Montio

Explore the lifecycle of a partner reward in a fictional workspace. This separate, public implementation demonstrates the workflow behind the Montio project.

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=montio-workflow&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=montio-workflow) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![Interactive partner rewards workflow using fictional cases](docs/preview.webp)

## Try it

1. Switch the connection indicator to offline and submit a sample claim as a partner.
2. Reconnect and use the review tab to approve or reject it. Try submitting the same operation twice.
3. Select approved claims for a batch, simulate a payout and inspect the history. Export the claim list to CSV or reset the sandbox.

## How it works

- `src/ledger.ts` folds a bounded sequence of operations into a fresh ledger. Amounts are derived from sample products and stored in integer cents.
- A serial has one product model. Duplicate active claims for the same action are blocked. Only approved claims can enter a payout. The complete batch must pass validation before balances change.
- `src/main.js` supplies the simulated roles, local persistence, connection state and CSV download.
- `tests/workflow.test.mjs` exercises the state transitions and rejection paths.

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

## Scope

The original Montio project dates to 3 December 2026. This sandbox uses invented cases, prices and identifiers. It contains no production code, onboarding credentials, real customer records or payment integration. The role switcher is a teaching device. Only use sample values. The offline switch simulates disconnection after opening the demo.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance.
