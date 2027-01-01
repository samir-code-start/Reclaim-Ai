<p align="center">
  <img src="src/app/icon.svg" width="56" height="56" alt="Reclaim AI logo">
</p>
<h1 align="center">Reclaim AI</h1>
<p align="center">
  Indian micro and small suppliers often see one open balance when only part of it is due. Reclaim AI separates overdue principal from invoices still within terms, pairs each figure with its evidence, and prepares a review-gated reminder you send yourself.
</p>
<p align="center">
  <strong>₹82,600 open. ₹61,360 overdue principal belongs in today’s reminder; ₹21,240 stays out.</strong>
</p>
<p align="center">
  <a href="submission/Reclaim.webm"><img src="docs/icons/play.svg" width="16" height="16" alt=""> Watch walkthrough</a> &nbsp;·&nbsp;
  <a href="#run-locally"><img src="docs/icons/terminal.svg" width="16" height="16" alt=""> Run locally</a> &nbsp;·&nbsp;
  <a href="#crestline-example"><img src="docs/icons/invoice.svg" width="16" height="16" alt=""> See the example</a> &nbsp;·&nbsp;
  <a href="#development"><img src="docs/icons/code.svg" width="16" height="16" alt=""> Development</a>
</p>

![Reclaim AI dashboard showing ₹7,86,620 overdue principal out of ₹8,36,180 total open across synthetic buyers, with the guided Crestline example banner](submission/media/02-dashboard.png)

## Run locally

Run the synthetic demo with **Node.js 22+** and **npm**. No sign-in, database, cloud model key or `.env.local` file is required.

```sh
git clone https://github.com/samir-code-start/Reclaim-Ai.git
cd Reclaim-Ai
npm ci --ignore-scripts
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Open `http://127.0.0.1:3001` and choose **Try Demo** → **View 22 Dec 2026** (if prompted) → **Check Crestline evidence**. The seeded workspace loads 8 synthetic buyers, 12 invoices and 2 partial receipts ([`sample-seed.ts`](src/lib/sample-seed.ts)). Keep real customer records out of the demo.

## Crestline example

*Synthetic demonstration as of 22 Dec 2026. All figures are principal.*

Crestline Packaging Industries (`demo-b03`) shows **₹82,600** open across two unpaid invoices:

| Invoice | Accepted & terms | Due date | Open principal | Included in reminder |
| :--- | :--- | :--- | ---: | ---: |
| [RCL/26-27/006](public/sample-invoices/demo-06-rcl-006.png) | 21 Nov 2026 · no written agreement (15-day default) | 6 Dec 2026 | ₹61,360 | **₹61,360** (16 days overdue) |
| [RCL/26-27/012](public/sample-invoices/demo-12-rcl-012.png) | 6 Dec 2026 · 30 written credit days | 5 Jan 2027 | ₹21,240 | **₹0** (within terms) |
| **Total** | | | **₹82,600** | **₹61,360** |

1. Open [the Crestline evidence view](submission/media/04-evidence.png) and confirm only `006` is overdue.
2. Under **Buyer replies**, choose **Read sample** to inspect the buyer’s ₹50,000 promise for Friday. Set **Exact date** to `2026-12-25` and choose **Confirm reply** ([screenshot](submission/media/05-promise.png)). The overdue balance stays **₹61,360** — a promise is not money received or marked fulfilled.
3. Generate and review the draft ([screenshot](submission/media/06-review.png)). Only `006` appears. Tick the review checkbox.
4. Under **Record Full / Partial Payment**, select `RCL/26-27/006`, enter `10000` dated `2026-12-22`, and choose **Record Payment** ([screenshot](submission/media/07-receipt.png)). The prior approval expires immediately.
5. Regenerate the draft. It requires a fresh review: open principal is now **₹72,600**, overdue principal drops to **₹51,360**, and `012` (₹21,240) stays excluded.

![Updated Crestline case after a ₹10,000 receipt: RCL/26-27/006 shows ₹51,360 remaining and Stage 1 recommendation while RCL/26-27/012 stays excluded at ₹21,240](submission/media/08-updated.png)
*After the ₹10,000 receipt on 22 Dec 2026, the raw invoice stage stays 2, the recommendation softens to Stage 1, and the second draft asks only for ₹51,360 on `006`.*

## How Reclaim decides what to ask for

- **Records entering the ledger.** Outside the demo, enter invoices manually, import a CSV, or run browser image OCR with Tesseract.js ([`browser-reader.ts`](src/lib/browser-reader.ts)). PDFs use manual entry or optional Gemini extraction in a configured account ([`new/page.tsx`](src/app/invoices/new/page.tsx)). You review suggestions before confirming; duplicates, conflicting buyer details and name-only CSV matches to existing buyers are held for review ([`posting.ts`](src/engine/posting.ts)).
- **Buyer memory.** Summaries match the exact buyer ID, reporting date and confirmed records ([`memory.ts`](src/engine/memory.ts), [`promises.ts`](src/engine/promises.ts)). Rejected, superseded, future and other-buyer facts stay out. Unverified “already paid” replies prompt bank reconciliation rather than reducing balances ([`ReplyReview.tsx`](src/components/ReplyReview.tsx)).
- **Overdue eligibility.** Confirmed open principal splits into overdue, within terms and blocked; held invoices sit outside confirmed totals ([`eligibility.ts`](src/engine/eligibility.ts)). Only confirmed, unblocked, positive overdue principal enters a reminder. Base dates fall back from acceptance to delivery to invoice date with assumptions noted ([`clock.ts`](src/engine/clock.ts)). Without written terms the default is 15 days; written credit is capped at 45 days. Missing written days or confirmed disputes block calculation, and future receipts are excluded ([`index.ts`](src/engine/index.ts)).
- **Stage and worklist ranking.** Raw stages ([`stage.ts`](src/engine/stage.ts)) map overdue days to `0` monitor (0d), `1` gentle (1–15d), `2` firm (16–45d), `3` payment schedule (46–90d) and `4` owner review (91+d, or unresponsive flag on an overdue invoice). A receipt within 30 days softens the recommendation one stage without changing invoice age ([`actions.ts`](src/engine/actions.ts)). Ranking points (a worklist aid, not default prediction) cap at **35** outstanding principal, **25** overdue age, **20** estimated interest, **10** `43B(h)` tax review and **10** risk or evidence gaps ([`priority.ts`](src/engine/priority.ts)). A buyer’s score can reflect total open principal while the outgoing message asks only for overdue principal.
- **Interest and policy review.** Estimated Section 16 interest is shown separately from principal using integer paise, `BigInt` arithmetic, the selected Bank Rate × 3, calendar monthly rests and an actual-days/365 remainder ([`policy.ts`](src/engine/policy.ts), [`interest.ts`](src/engine/interest.ts)). Rate and principal-first receipt allocation are explicit assumptions. A comparison view retains the fixed 45-day, 30-day-block calculation and 40/30/20/10 scoring separately.
- **Before escalation.** Export **MSEFC Summary (.md)** (Micro and Small Enterprises Facilitation Council) or use **Print** ([`documents.ts`](src/engine/documents.ts), [`CaseEvidence.tsx`](src/components/CaseEvidence.tsx)) to review included principal, exclusions, receipts, rate basis, separate estimates and gaps. Tax flags are prompts for professional review and never enter the reminder. Preparing records for an adviser is not a legal notice or filing.

> Not legal advice. Verify calculations, tax flags, eligibility and wording with a qualified accountant or adviser before acting.

## Where AI and human review fit

```mermaid
flowchart TD
  A["Suggested invoice or reply"] --> B["Operator checks wording"]
  B -->|"Confirmed promise"| C["Case history (balance unchanged)"]
  B -->|"Recorded receipt"| D["Recalculate overdue principal"]
  C --> E["Select eligible overdue invoices"]
  D --> E
  E --> F["Render template and verify"]
  F --> G["Read-only preview and manual send"]
```

AI can suggest invoice or reply fields. For configured, authenticated email requests, the model selects only a limited request type; code renders a controlled template and checks every figure ([`route.ts`](src/app/api/drafts/email/route.ts), [`draft-context.ts`](src/lib/draft-context.ts), [`templates.ts`](src/lib/templates.ts), [`handoff.ts`](src/lib/handoff.ts)). Demo, local and WhatsApp drafts use local templates. The **Exact message** preview is read-only ([`buyer/[id]/page.tsx`](src/app/buyer/[id]/page.tsx)). Any case change or payment expires approval. Demo is preview-only; outside it, you open email or WhatsApp and send manually. Opening a link is not proof of delivery.

## Privacy and modes

| Mode | Where records live | Notes |
| :--- | :--- | :--- |
| **Try Demo** | Synthetic data in current tab storage | Cleared on exit; no sign-in or online AI calls |
| **Local dashboard** | IndexedDB in this browser profile | Clearing site data removes it; local OCR and templates only |
| **Personal account** | Separate Supabase workspace via Firebase Auth | Optional online AI sends only submitted text/images when invoked |

Use synthetic data while evaluating. Do not upload confidential invoices or personal details into public demos or issues.

<details>
<summary><strong>Advanced configuration (optional accounts, Supabase and hosted AI)</strong></summary>

1. Copy [`.env.example`](.env.example) to `.env.local` in an isolated test checkout. Keep server credentials out of `NEXT_PUBLIC_` variables and Git.
2. Enable Firebase email/password sign-in and configure matching web and Admin credentials, plus Firebase third-party auth in Supabase with the publishable key.
3. For a fresh `RECLAIM_STORAGE=personal` database, apply only [`202612290001_private_workspaces.sql`](supabase/migrations/202612290001_private_workspaces.sql). Do **not** apply all migrations blindly: [`202612310001_auditable_ledger.sql`](supabase/migrations/202612310001_auditable_ledger.sql) revokes direct table access, and [`202701010001_personal_history_events.sql`](supabase/migrations/202701010001_personal_history_events.sql) is opt-in with `RECLAIM_HISTORY=1`. Read [`supabase/LEDGER_OPERATIONS.md`](supabase/LEDGER_OPERATIONS.md) first.
4. Optional online AI requires server-side `LLM_API_KEY` and model config. In production, daily quota enforcement requires `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` with Redis `EVAL` support; without it, production disables online calls while local dev can use process memory.

</details>

## Development

Next.js, React and TypeScript power the app. Financial rules live in the independent [`src/engine/`](src/engine/) package, and server routes sit under `src/app/api/`.

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

With Node 24, `node samples/v1/verify.mjs` checks the synthetic images, CSVs, seeded receipts and stage coverage ([`samples/v1/verify.mjs`](samples/v1/verify.mjs)). If Turbopack cannot reach local workers, run `npm run build -- --webpack`. Key regression tests:

- [`tests/memory.test.ts`](tests/memory.test.ts) — excludes rejected, superseded, future and other-buyer facts.
- [`tests/receipt-date.test.ts`](tests/receipt-date.test.ts) — keeps later receipts out of earlier reporting dates.
- [`tests/draft-context.test.ts`](tests/draft-context.test.ts) — limits email and WhatsApp drafts to eligible overdue invoices.
- [`tests/engine-properties.test.ts`](tests/engine-properties.test.ts) — engine invariants plus a skipped reference interest fixture awaiting accountant sign-off.

Historical test runs, synthetic reply checks and screenshots (see [`submission/EVIDENCE.md`](submission/EVIDENCE.md)) do not establish live model accuracy, uptime or production readiness. For the optional Edge walkthrough, see [`tests/manual/phase_f.py`](tests/manual/phase_f.py).

## Contributing & license

[Open an issue](https://github.com/samir-code-start/Reclaim-Ai/issues) with a synthetic example, reporting date and expected output. Include a regression test with calculation changes and report security issues privately.

Licensed under [MIT](LICENSE). Built for [Irys Prove & Build, Challenge 02](https://hack2skill.com/event/irys_hackathon/); [Stateful Swarms](https://github.com/dl1683/irys-stateful-swarms) inspired the shared case history (Reclaim AI is an independent implementation).
