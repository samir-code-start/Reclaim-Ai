<h1 align="center">
  <img src="src/app/icon.svg" width="32" height="32" align="absmiddle" alt="" />&nbsp;Reclaim AI
</h1>

<p align="center">
  <strong>Overdue invoice tracking, buyer memory and recovery support for Indian MSEs</strong>
</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-15191F?style=flat&amp;logo=nextdotjs&amp;logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-087C9C?style=flat&amp;logo=react&amp;logoColor=white" />
  <img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat&amp;logo=typescript&amp;logoColor=white" />
  <img alt="Firebase Auth" src="https://img.shields.io/badge/Firebase-Auth-B45309?style=flat&amp;logo=firebase&amp;logoColor=white" />
  <img alt="Supabase DB" src="https://img.shields.io/badge/Supabase-DB-047857?style=flat&amp;logo=supabase&amp;logoColor=white" />
  <img alt="Gemini API" src="https://img.shields.io/badge/Gemini-API-6151AC?style=flat&amp;logo=googlegemini&amp;logoColor=white" />
</p>

<p align="center">
  <a href="submission/Reclaim.webm"><img src="docs/icons/play.svg" width="16" height="16" align="absmiddle" alt="" />&nbsp;Walkthrough</a> &nbsp;
  <a href="#run-locally"><img src="docs/icons/terminal.svg" width="16" height="16" align="absmiddle" alt="" />&nbsp;Run&nbsp;locally</a> &nbsp;
  <a href="#crestline-example"><img src="docs/icons/invoice.svg" width="16" height="16" align="absmiddle" alt="" />&nbsp;Case&nbsp;study</a> &nbsp;
  <a href="#development"><img src="docs/icons/code.svg" width="16" height="16" align="absmiddle" alt="" />&nbsp;Development</a>
</p>

Reclaim AI helps Indian micro and small enterprises (MSEs) decide **which buyer to contact, which invoices to include and how much to request**. It brings invoice terms, receipts and buyer replies into one case file. The supplier checks the evidence and decides whether to send a reminder or prepare the case for professional review.

On 22 Dec 2026, Crestline Packaging Industries has **â‚¹82,600** outstanding in the sample ledger. Only **â‚¹61,360** belongs in the reminder. The remaining â‚¹21,240 falls due two weeks later under a [separate purchase order](samples/v1/evidence/PO-012.png).

![Recovery dashboard on 22 Dec 2026 with â‚¹7,86,620 overdue, â‚¹49,560 within terms and seven buyers needing attention](submission/media/02-dashboard.png)

*Sample portfolio on 22 Dec 2026. The dashboard covers eight buyers. The [Crestline case](#crestline-example) below covers one.*

**Guide** Â· [Roles](#who-uses-the-case-file) Â· [Invoice intake](#invoice-intake) Â· [Overdue engine](#overdue-engine) Â· [Buyer memory](#buyer-memory) Â· [Follow-ups](#follow-ups) Â· [Legal preparation](#legal-preparation) Â· [Storage](#storage-and-privacy) Â· [Architecture](#architecture)

## Run locally

Use Node.js 22 or later and npm. Node.js 24 also runs the [sample verifier](samples/v1/verify.mjs). The built-in demo needs no account, database, API key or environment file.

```sh
git clone https://github.com/samir-code-start/Reclaim-Ai.git
cd Reclaim-Ai
npm ci --ignore-scripts
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Open [the local app](http://127.0.0.1:3001) and select **Try Demo**. Choose **View 22 Dec 2026** if prompted, then **Check Crestline evidence**. The demo loads [eight buyers, twelve invoices and two partial receipts](src/lib/sample-seed.ts). It uses synthetic records and stops at message preview.

To try your own synthetic invoice, exit the demo and choose **Open Dashboard** in an unconfigured local checkout. Use an empty workspace to try the sample CSV. The seeded demo already contains those invoices.

## Crestline example

Both Crestline invoices use the acceptance date to calculate the deadline. The difference is in the terms. Here is the account as of **22 Dec 2026**.

| Invoice | Acceptance and terms | Due date | Open | In reminder |
| --- | --- | --- | ---: | ---: |
| [RCL/26-27/006](public/sample-invoices/demo-06-rcl-006.png) | [21 Nov 2026](samples/v1/evidence/GRN-006.png) Â· 15-day default | 6 Dec 2026 | â‚¹61,360 | â‚¹61,360 |
| [RCL/26-27/012](public/sample-invoices/demo-12-rcl-012.png) | 6 Dec 2026 Â· [30 days in writing](samples/v1/evidence/PO-012.png) | 5 Jan 2027 | â‚¹21,240 | â‚¹0 |
| **Total** | | | **â‚¹82,600** | **â‚¹61,360** |

1. **Check the [case summary](submission/media/04-evidence.png).** Invoice 006 is 16 days overdue. Invoice 012 remains within terms.
2. **Record the [buyerâ€™s promise](submission/media/05-promise.png).** Under **Buyer replies**, choose **Read sample**. The reply says â€œWeâ€™ll pay â‚¹50,000 on Friday.â€ Set **Exact date** to `2026-12-25` and select **Confirm reply**. The promise appears as **Upcoming**. The overdue amount stays â‚¹61,360.
3. **Inspect the [first draft](submission/media/06-review.png).** Generate the Stage 2 email. Check that it names only 006, then tick the review box.
4. **Record the [actual receipt](submission/media/07-receipt.png).** Under **Record Full / Partial Payment**, select 006, enter `10000`, use `2026-12-22` and select **Record Payment**. The earlier draft expires.
5. **Generate the [updated draft](submission/media/08-updated.png).** The account now has â‚¹72,600 open. The â‚¹10,000 receipt reduces the request to **â‚¹51,360**. The promise moves to **Review match** because the receipt covers only part of the promised amount.

The standard local email acknowledges the receipt before asking for the remainder.

> Thank you for the payment of â‚¹10,000.00 on 22 Dec 2026.
>
> As of 22 Dec 2026, overdue principal for RCL/26-27/006 is â‚¹51,360.00. Due date: 6 Dec 2026.
>
> Please confirm a payment schedule for the remaining principal.

<details>
<summary><strong>Three more checks using the same sample ledger</strong></summary>

Use a fresh demo for each check so earlier edits stay out of the result.

| Question | What to try | Expected result |
| --- | --- | --- |
| When does an invoice become overdue? | Change the reporting date from 5 to 6 Jan 2027 in Settings. | Crestline 012 joins the request the day after its due date. Eligible principal rises from â‚¹61,360 to â‚¹82,600. |
| Can a later receipt change an earlier report? | Inspect [Aarav 001](public/sample-invoices/demo-01-rcl-001.png) on 9 and 10 Dec 2026. | The invoice shows â‚¹1,18,000 on the 9th and â‚¹98,000 on the 10th, the date of its [â‚¹20,000 receipt](samples/v1/evidence/PARTIAL-DEMO-001.png). |
| What happens if the buyer disputes 006? | On 22 Dec 2026, select the quantity dispute sample, link it to 006 and confirm it. | â‚¹61,360 becomes blocked and â‚¹21,240 stays within terms. The open balance is still â‚¹82,600. No collection draft is available. |

</details>

## Who uses the case file

| Person | Decision | Where to work |
| --- | --- | --- |
| Supplier or business owner | Which accounts need attention today? | Search the dashboard, inspect the priority factors and open a [buyer quick view](submission/media/03-preview.png). |
| Accounts operator | Which transactions and replies have supporting evidence? | Check invoice fields, resolve held items, record receipts and review replies against the originals. |
| Owner reviewing a reminder | Is the amount right, and is this the intended recipient? | Check the exact wording, select the channel and send manually outside the demo. |
| Chartered accountant or legal adviser | Which dates, assumptions or missing records need scrutiny? | Review the CSV report, printed case and Markdown summary supplied by the owner. |

These are responsibilities in the workflow. One person can cover several. A personal account owns one workspace. Buyers reply through existing channels and advisers can review exported records without an app login.

## Invoice intake

Start with **Settings**. Enter the supplier name used in reminders, then check the contact details, enterprise size, Udyam registration and trader status. These fields supply the case summary and affect tax review flags.

In **Add & verify invoice**, select an existing buyer or create one. Check the invoice number, principal, issue date, delivery, acceptance and written credit terms against the source.

| Input | How it works |
| --- | --- |
| Manual entry | Enter the fields directly or reject a suggestion and correct it by hand. |
| PNG, JPEG or WebP | Run English [Tesseract.js OCR](src/lib/browser-reader.ts) in the browser. Compare the suggested fields with the original wording. |
| PDF or image with online reading | A configured account can choose **Read with Gemini**. The document goes to the online provider. For a PDF in local mode, enter the fields manually. |
| CSV | Review additions, duplicates, holds and rejected rows before confirming. Check the proposed increase in principal and download rejected rows for correction. |

Uploads accept files up to **4 MB**. Confirm a checked invoice or choose **Save as Unconfirmed (Hold)**. A held invoice stays outside confirmed totals until corrected and confirmed. The case file shows recorded values, source quotes and a file fingerprint when available. Confirming a field records an operator decision. It does not authenticate the document. Keep the original file separately.

<details>
<summary><strong>CSV format, duplicate checks and buyer identity</strong></summary>

Use UTF-8, up to 2 MB and 2,000 data rows. A minimal example with written terms follows.

```csv
buyer_name,invoice_number,invoice_date,amount_rupees,acceptance_date,has_written_agreement,agreed_credit_days
River Tools,RT-101,2026-12-01,12500.50,2026-12-02,yes,30
```

Dates accept `YYYY-MM-DD` or `DD/MM/YYYY`. Use one amount column. The example uses rupees. The [sample CSV](samples/v1/imports/all.csv) uses integer `principal_paise`. Both represent invoice principal before receipts. Record receipts separately.

- The [register check](src/engine/posting.ts) compares the financial year and normalised invoice number across the supplierâ€™s workspace. A matching file fingerprint can also reveal a conflict. Exact duplicates preserve the existing invoice and its receipts.
- For a new invoice against an existing buyer, a name-only CSV match goes to review. Verify the GSTIN or select the buyer manually. Conflicting names, registrations or contact details also need review.
- CSV rows held during import stay outside the ledger. Correct the source and retry. An invoice explicitly saved on hold remains in the case file for review.
- Try [exceptions.csv](samples/v1/imports/exceptions.csv) in an empty workspace. The [parser](src/engine/csv.ts) accepts one row and rejects a repeat, an impossible date and a negative amount.

</details>

## Overdue engine

The [calculation engine](src/engine/index.ts) works from a reporting date, the supplier profile and the buyerâ€™s records. The default date follows India time. Change it in **Settings** to reconstruct an earlier position from the recorded transaction dates.

### From invoice to reminder

1. **Select the records.** Match the buyer ID. Exclude invoices issued after the reporting date. Apply valid receipts only to their matching confirmed invoices, from the issue date through the reporting date.
2. **Set the due date.** Start with acceptance. If it is missing, use delivery, then invoice date, and flag the assumption. Apply 15 days when there is no written agreement. For written terms, use the recorded days up to 45. Missing written days or a relevant confirmed dispute blocks the calculation.
3. **Calculate the unpaid principal.** Subtract allocated receipts. An invoice due today has zero days overdue. Once its principal is settled, it cannot support another principal reminder.
4. **Separate the balances.** The [same eligibility rule](src/engine/eligibility.ts) determines the overdue invoices in the case, the draft and the adviser summary. Only confirmed, unblocked invoices with positive unpaid principal and at least one overdue day qualify.

**Confirmed open principal = overdue + within terms + blocked.** Held invoices sit outside that equation. Interest and tax review flags stay outside the request.

### Priority and follow-up stage

The **Todayâ€™s priorities** list ranks buyers for review. **Needs attention** includes overdue, blocked and unconfirmed items. A buyer can appear here because someone needs to fix a record.

| Raw stage | Days overdue | Suggested response before adjustments |
| --- | ---: | --- |
| 0 Â· Monitor | 0 | Wait or review missing evidence. |
| 1 Â· Gentle | 1â€“15 | Ask for a payment update. |
| 2 Â· Firm | 16â€“45 | Ask for a specific date or remittance reference. |
| 3 Â· Final | 46â€“90 | Request a payment schedule. |
| 4 Â· Review | 91+ | Ask the owner to review a formal follow-up. |

The highest [invoice stage](src/engine/stage.ts) sets the buyerâ€™s raw stage. An unresponsive flag moves an already overdue case to Stage 4. A qualifying receipt on the account within the last 30 days softens the [recommended response](src/engine/actions.ts) by one stage.

Crestline remains 16 days late after the payment, so its raw stage stays at 2 while the suggestion drops to 1. A suggestion of 0 suppresses collection drafts.

<details>
<summary><strong>Why Crestline scores 18 out of 100 before the new receipt</strong></summary>

A case without open overdue principal scores zero. Otherwise the [priority function](src/engine/priority.ts) rounds each contribution to whole points. The first three scale up to the thresholds below.

| Input | Maximum | Crestline on 22 Dec 2026 | Points |
| --- | ---: | --- | ---: |
| Confirmed open principal | 35 at â‚¹5,00,000 | â‚¹82,600 | 6 |
| Longest overdue period | 25 at 180 days | 16 days | 2 |
| Estimated interest | 20 at â‚¹50,000 | â‚¹504.33 | 0 |
| Tax review | 10 | Flag raised for the sample profile | 10 |
| Evidence or response risk | 10 | Information only | 0 |

Each warning or blocking gap adds four risk points up to ten. An unresponsive flag contributes the full ten. A high score puts the account earlier in the queue. Only the eligible invoices set the amount to request.

Open **Compare priority methods and open balances** to see the effect of removing within-term invoices and the alternative reference calculation. Those comparison columns leave the active order unchanged.

</details>

### Receipts and corrections

Select a confirmed invoice, enter a full or partial amount, payment date and optional reference. Check the remaining amount before posting. The [posting rules](src/engine/posting.ts) reject duplicate references and overpayments. The receipt date must fall between issue and the earlier of today and the reporting date. Similar payments without distinct references need reconciliation.

A historical report ignores later receipts. The entry form still reserves amounts already allocated on later dates. This prevents the same balance from being allocated twice. Outside the demo, reverse an incorrect receipt before re-entering it. The app restricts archiving linked records. Archived items stay outside active balances and can be restored.

## Buyer memory

Reclaim AI rebuilds [buyer memory](src/engine/memory.ts) from the exact buyer ID, reporting date and confirmed records. Use [Buyer memory](src/components/BuyerMemoryCard.tsx) to inspect the sources behind a recommendation. Filter the [activity timeline](src/components/BuyerTimeline.tsx) by invoice, payment, reply, promise, dispute, draft or handoff. Pending, rejected, replaced, future and other-buyer records stay out of the active summary.

### Review a reply

Paste one reply, up to 1,500 characters, or select a fixed demo reply. Choose the related invoice if applicable. Compare the original wording with the proposed classification, amount and date. Correct, confirm or reject the reading. If it conflicts with a prior commitment, choose whether to retain two separate events or replace the earlier decision.

| Buyer says | Operator checks | Effect on the case |
| --- | --- | --- |
| â€œWeâ€™ll pay â‚¹50,000 on Friday.â€ | Confirm the exact date. | Track the promise by date. Principal stays unchanged. |
| â€œWe have already paid â‚¹50,000. Please check.â€ | Reconcile the bank entry and record the receipt separately. | The claim prompts verification. Only the receipt reduces principal. |
| â€œWe dispute the invoiced quantity.â€ | Select the affected invoice and check the delivery record. | A confirmed dispute blocks the affected amount. |
| â€œPayment is delayed because approval is pending.â€ | Ask for a firm date. | The explanation creates no payment or dated commitment. |
| Unclear or contradictory wording | Inspect the original and resolve ambiguity manually. | The reader can return **unknown**. |

### Promise tracking

The [promise report](src/engine/promises.ts) distinguishes **Upcoming**, **Due today**, **Overdue**, **Fulfilled** and **Review match**. Inspect ambiguous or partial matches under **Review receipt links**. A commitment counts as kept when the full amount arrived by the promised date. A late full payment can fulfil the promise and still count as missed for punctuality.

The app waits for **three resolved promises** before displaying a reliability percentage. Matches under review stay out of that calculation. It can use that history to order equally scored overdue buyers. Average payment delay requires **two settled invoices**. A manually confirmed send counts towards previous follow-ups. An unapproved draft does not.

## Follow-ups

Choose email or WhatsApp in the buyer case. Email offers standard, warm, formal and concise styles. The [draft builder](src/lib/draft-context.ts) takes the eligible invoice numbers, dates, receipts and principal from the case. If three or more invoices reach Stage 2 or higher, the app suggests reviewing them together.

| Task | Local behaviour | Optional online assistance |
| --- | --- | --- |
| Invoice reading | Browser OCR for images or manual fields | Gemini receives the selected document and suggests fields for review. |
| Reply reading | [Local rules](src/lib/replies.ts) identify explicit wording, dates and amounts. | The [reply route](src/app/api/replies/analyze/route.ts) checks for sensitive patterns, masks text and verifies the proposed reading against the original. |
| Email | [Templates](src/lib/templates.ts) choose a request using case history and stage. | The [email route](src/app/api/drafts/email/route.ts) checks the current account and sends structured signals. The model can select a date, schedule, reconciliation, promise follow-up or dispute request. |
| WhatsApp | The same principal check feeds a shorter local template. | No model call is required. |

The app inserts the numbers and [checks the rendered text](src/lib/guards.ts). The model cannot set an amount or change the due date. If online drafting fails, a local template is available only when the app can still verify the workspace. Expired access or stale records require a refresh.

Read the **Exact message** preview and verify the recipient independently. The text is read-only. Correct the source record and regenerate if a figure is wrong. Changes to the case, confirmed replies, channel, style or receipts invalidate the previous review.

Outside the demo, **Open email app** or **Open WhatsApp** shares the draft with the selected app. You send it there. **Mark as sent manually** records your confirmation. Reclaim AI has no inbox listener, scheduled sender or delivery tracking.

## Legal preparation

Use **MSEFC Summary (.md)** in a buyer case to prepare records for a discussion with a chartered accountant or legal adviser about the Micro and Small Enterprises Facilitation Council (MSEFC). **Print** opens the browserâ€™s print view. The dashboardâ€™s **Export CSV report** covers the whole portfolio, even when a buyer filter is active. Each invoice row includes its status, date basis, principal, receipts, outstanding balance, estimates, stages and reporting date.

### What to verify before escalation

| Review | What Reclaim AI provides | What to check against the originals |
| --- | --- | --- |
| Parties | Supplier classification, registration details and buyer contact fields when available | Correct legal identities, registration and recipient |
| Dates and terms | Invoice dates, acceptance or fallback basis, written days, due dates and calculation steps | Purchase order, delivery record, goods receipt and any objection |
| Amount | Eligible principal, specific exclusions, dated payments, references and remaining principal | Bank entries, credit adjustments and invoice allocation |
| Estimates | Applied rate, calculation policy, period breakdown, separate interest estimate and tax review flag | Applicable rate history, dates, treatment of partial receipts and tax assumptions |
| Missing evidence | Warnings, disputes, held counts and assumptions marked for review | Unresolved discrepancies and any supporting documents still needed |

For Crestline after the receipt, the [Markdown export](src/engine/documents.ts) lists **â‚¹51,360** for review on 006. It identifies 012 as **Within terms** and shows â‚¹21,240 separately. The estimate of â‚¹504.33 is visible in the account statement. It stays out of the â‚¹51,360 request.

Keep the original invoices, agreements, correspondence and bank evidence with the export. The summary contains recorded details and calculations. It does not bundle the original files.

<details>
<summary><strong>Interest, tax flags and comparison calculations</strong></summary>

The active [calculation policy](src/engine/policy.ts), `calendar-allocations-v2`, uses the [terms-based due date](src/engine/clock.ts). The [Section 16 estimate](src/engine/interest.ts) starts the following day. The engine stores amounts in integer paise and rates in basis points, using `BigInt` for intermediate arithmetic.

- **Rate.** The sample uses a provisional Bank Rate of 6.25%, multiplied by three to give 18.75% annually. In Settings, inspect the source and effective date. Use **Fetch Live RBI Rate** and check whether the [lookup](src/lib/rbi-rates.ts) returned a live value or the fallback. You can also enter a verified rate. One selected rate applies across the period.
- **Accrual.** The engine compounds at calendar monthly rests and prorates remaining days over 365. It rounds half-up to the paise at each rest or partial period. Check month boundaries with an accountant.
- **Allocation.** Receipts reduce principal first. The estimate accrues through the receipt date and resumes on the lower principal the next day. This explains why the 22 Dec receipt changes the request immediately while the estimate through that day stays â‚¹504.33. Earlier estimates can remain after principal is settled.
- **Tax review.** The [43B(h) check](src/engine/exposure.ts) flags unblocked overdue principal when the saved supplier profile is micro or small, Udyam-registered and a non-trader. This is an application rule for review. It adds no tax amount to a reminder.
- **Comparison.** The `reference-30-v1` calculation uses a fixed 45-day recovery period and 30-day interest blocks. Its separate 40/30/20/10 ranking is for comparison only.

</details>

> **Scope of the prototype.** The calculations are estimates pending professional review. A stage, score or export cannot establish filing eligibility. Reclaim AI does not issue legal notices, submit claims or guarantee recovery. Verify the facts and applicable rules with a qualified adviser.

For statutory context, see [Chapter V of the MSMED Act, 2006](https://www.indiacode.nic.in/bitstream/123456789/19412/1/msme_act_2006.pdf#page=9) and the [Ministry of MSMEâ€™s delayed payment guidance](https://ramp.msme.gov.in/ramp/RAMP-initiative/msme-samadhaan/msme-samadhaan).

## Storage and privacy

| Workspace | Where records live | What to expect |
| --- | --- | --- |
| Try Demo | Tab-scoped session storage | Synthetic data only. Exiting clears the demo. Drafts are previews. |
| Local dashboard | IndexedDB in this browser profile | No sign-in. Clearing site data removes the workspace. Other browsers and devices have separate records. |
| Personal account | Firebase sign-in and an owner-specific Supabase workspace | Requires server configuration. Storage, optional history and online analysis need separate setup and testing. |

Local saves check the stored revision. Personal saves check the expected server revision. If another tab or session has newer data, compare changes before reloading. Unsaved edits may be lost. The app does not automatically merge conflicting snapshots.

Use synthetic data for evaluation. Keep original documents and independent backups. The portfolio CSV contains buyer contacts, invoice amounts and estimates. It cannot restore the workspace. Share it only with intended reviewers. Remove private data before submitting issues or requesting online analysis.

## Architecture

The Next.js App Router hosts a React interface and server routes. The TypeScript engine has no dependency on the browser, database or model provider. The same case result supplies the review screen, export and draft.

```mermaid
flowchart TD
    A["Invoice, OCR or CSV"] --> B{"Review"}
    B -->|Hold or reject| C["Outside confirmed totals"]
    B -->|Confirm| D["Invoice ledger"]
    E["Recorded receipt"] --> D
    F["Reviewed buyer reply"] -->|Promise or claim| G["Buyer memory"]
    F -->|Confirmed dispute| H["Overdue engine"]
    D --> H
    H --> I["Case and exports"]
    H -->|Eligible principal| J["Checked draft"]
    G -->|Request wording| J
    J --> K["Human review"]
```

<details>
<summary><strong>Implementation map and server routes</strong></summary>

| Area | Entry points |
| --- | --- |
| Screens | [Dashboard](src/app/dashboard/page.tsx), [invoice entry](src/app/invoices/new/page.tsx), [buyer case](src/app/buyer/%5Bid%5D/page.tsx), [settings](src/app/settings/page.tsx) |
| State | [Workspace provider](src/components/ReclaimProvider.tsx), [local persistence](src/lib/local-workspace.ts), [server persistence](src/lib/workspace-server.ts) |
| Calculations | [Buyer case](src/engine/index.ts), [evidence gaps](src/engine/gaps.ts), [priority](src/engine/priority.ts), [interest](src/engine/interest.ts) |
| Review | [Case evidence](src/components/CaseEvidence.tsx), [reply review](src/components/ReplyReview.tsx), [buyer memory](src/components/BuyerMemoryCard.tsx), [timeline](src/components/BuyerTimeline.tsx) |
| Server endpoints | [Session](src/app/api/auth/session/route.ts), [sign-out](src/app/api/auth/signout/route.ts), [workspace](src/app/api/workspace/route.ts), [RBI lookup](src/app/api/rates/rbi/route.ts) |
| Online readers and drafting | [Invoice extraction](src/app/api/invoices/extract/route.ts), [reply analysis](src/app/api/replies/analyze/route.ts), [email request selection](src/app/api/drafts/email/route.ts), [quotas](src/lib/rate-limit.ts) |

</details>

## Development

The [package scripts](package.json) run the [OCR asset setup](scripts/prepare-ocr.mjs) before development and builds. Run the following checks from the repository root.

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

For a data-only check with Node.js 24, run the following command. It needs no installed dependencies.

```sh
node samples/v1/verify.mjs
```

The expected first line is `Verified 39 images, 3 CSVs, 2 seeded payments, 8 buyers and all five stages at 2026-12-22`. This check covers the synthetic fixtures. Live OCR quality, hosted account isolation and model performance require separate evaluation.

<details>
<summary><strong>Configure an isolated personal workspace and optional online features</strong></summary>

1. Copy [`.env.example`](.env.example) to `.env.local` and replace only the settings you use. Match `NEXT_PUBLIC_APP_URL` to the local origin. Keep Admin credentials, private keys and provider tokens out of Git and `NEXT_PUBLIC_*`.
2. Enable Firebase email/password sign-in. Configure matching web and Admin projects. Set up Firebase third-party authentication in Supabase. The app uses the publishable key and the signed-in userâ€™s token.
3. For a fresh disposable database with `RECLAIM_STORAGE=personal` and `RECLAIM_HISTORY=0`, start with the [private workspace migration](supabase/migrations/202612290001_private_workspaces.sql). Check access with two synthetic accounts.
4. Read the [migration and recovery guide](supabase/LEDGER_OPERATIONS.md) before considering any other migration. The [ledger conversion](supabase/migrations/202612310001_auditable_ledger.sql) revokes direct workspace access. The [history migration](supabase/migrations/202701010001_personal_history_events.sql) requires separate preparation and reconciliation before enabling `RECLAIM_HISTORY=1`. Never apply the full sequence to an existing workspace without a tested migration and rollback plan.
5. For optional Gemini requests, configure the serverâ€™s `LLM_API_KEY` and model settings. Production quota checks require `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` with Redis `EVAL` support. Without a working quota store, production online calls are unavailable.

</details>

<details>
<summary><strong>Regression tests and troubleshooting</strong></summary>

| Symptom or change | Check |
| --- | --- |
| The demo amounts differ | Start a fresh demo and use 22 Dec 2026. Check [receipt dates](tests/receipt-date.test.ts) and [principal classification](tests/principal.test.ts). |
| Rows disappear during import | Inspect rejected rows and held identities. Review [import integrity](tests/import-integrity.test.ts) and [posting checks](tests/posting.test.ts). |
| A reply changes the wrong buyer | Check buyer IDs, invoice scope, effective dates and replacements in the [memory tests](tests/memory.test.ts). |
| A draft disappears | Check whether a receipt, reply or changed workspace invalidated it. Review [draft context](tests/draft-context.test.ts) and [message checks](tests/guards.test.ts). |
| A calculation changes | Run the [policy tests](tests/policy.test.ts) and [engine properties](tests/engine-properties.test.ts). The reference interest fixture remains skipped pending accountant sign-off. |
| Turbopack cannot start local workers | Try `npm run build -- --webpack`. |

See the [browser walkthrough](tests/manual/phase_f.py), [sample kit](samples/v1/README.md) and [verification notes](submission/EVIDENCE.md) for the scenarios behind the checks. The [requirements register](docs/V1_REQUIREMENTS.md) tracks intended scope, including work that may still be pending.

</details>

## Contributing

Start with the [contributor guide](AGENTS.md). [Report a problem](https://github.com/samir-code-start/Reclaim-Ai/issues) with synthetic input, a reporting date, expected output and actual output. Include a regression test for changes to calculations, identity matching or draft eligibility. Report security issues privately.

## Project and license

Built for [Irys Prove & Build, Challenge 02](https://hack2skill.com/event/irys_hackathon/). [Stateful Swarms](https://github.com/dl1683/irys-stateful-swarms) inspired the use of shared case history. Reclaim AI implements its own buyer memory and calculation engine.

[MIT License](LICENSE) Â· Copyright Â© 2026 Samir Gunjite.
