<p align="center">
  <img src="src/app/icon.svg" alt="" width="64" height="64">
</p>
<h1 align="center">Reclaim AI</h1>
<p align="center">
  <strong>Know what’s overdue. Show the proof. Ask for the right amount.</strong><br>
  Invoice recovery for Indian micro and small businesses.
</p>
<p align="center">
  <a href="submission/Reclaim.webm"><img src="docs/icons/play.svg" width="18" height="18" alt=""> Watch the demo</a> &nbsp; · &nbsp;
  <a href="#meeras-shop"><img src="docs/icons/invoice.svg" width="18" height="18" alt=""> See the example</a> &nbsp; · &nbsp;
  <a href="#run-locally"><img src="docs/icons/terminal.svg" width="18" height="18" alt=""> Run locally</a> &nbsp; · &nbsp;
  <a href="#engineering"><img src="docs/icons/code.svg" width="18" height="18" alt=""> Engineering</a>
</p>

![Reclaim AI dashboard showing buyer priorities and the guided Crestline example with synthetic data](submission/media/02-dashboard.png)

## Meera’s shop

**A customer owes Meera ₹82,600. How much should she ask for today?**

Meera runs a small industrial supplies shop. She needs to pay her wholesaler before she can restock for the next order. Her ledger shows one balance for Crestline Packaging Industries, her invoices are in a folder, and the buyer’s latest promise is buried in a message.

She wants to call before closing time. If she asks for the full balance, she risks chasing a regular customer for an invoice that still has two weeks of credit left.

*Meera is fictional. The figures below come from the [synthetic demo records](src/lib/sample-seed.ts) as of 22 December 2026. All amounts are principal in Indian rupees.*

| Crestline invoice | Evidence Meera checks | Open | Overdue |
| :--- | :--- | ---: | ---: |
| [RCL/26-27/006](public/sample-invoices/demo-06-rcl-006.png) | Accepted 21 Nov. No written terms recorded. The demo uses 15 days. | ₹61,360 | ₹61,360 |
| [RCL/26-27/012](public/sample-invoices/demo-12-rcl-012.png) | Accepted 6 Dec with 30 days of written credit. Due 5 Jan 2027. | ₹21,240 | ₹0 |
| **Total** | | **₹82,600** | **₹61,360** |

Reclaim shows Meera the invoices behind the balance and leaves ₹21,240 out of the reminder. Then the buyer replies.

> We’ll pay ₹50,000 on Friday.

Meera confirms that Friday means **25 December**. The promise goes into the buyer’s history. The overdue balance stays at **₹61,360**.

When Meera checks her bank statement and records a separate ₹10,000 receipt against invoice 006, Reclaim withdraws the earlier draft and asks her to review a new one. **₹51,360 is now overdue.** She has a specific question for the buyer.

> Could you confirm when you’ll settle the remaining ₹51,360 on invoice RCL/26-27/006? I’ve recorded the ₹10,000 payment against it.

*Illustrative wording. Meera reviews the message and decides whether to send it.*

[See the invoice evidence](submission/media/04-evidence.png) · [Review the promise](submission/media/05-promise.png) · [Compare the first draft](submission/media/06-review.png) · [See the updated draft](submission/media/08-updated.png)

## Why this matters

India’s [Economic Survey 2025–26, chapter 8](https://www.indiabudget.gov.in/economicsurvey/doc/echapter.pdf#page=379) estimates that delayed payments tie up **₹8.1 lakh crore** across the MSME sector. For a shop like Meera’s, that delay can determine whether there’s stock on the shelf tomorrow.

A [parliamentary committee report published on 11 March 2026](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2238242&lang=1&reg=3) recorded **2,56,892 applications** involving **₹55,244.31 crore** on the MSME Samadhaan portal. Those figures describe applications filed. They can include multiple claims from one business and do not measure the amount still unpaid.

Reclaim focuses on the decision before a supplier escalates a dispute. Which invoice is late, what evidence supports the amount, and what has the buyer already said?

## Run locally

Use **Node.js 22 or newer** and npm. A clean checkout needs no account, API key or database for the demo. The first install downloads the dependencies.

```sh
git clone https://github.com/samir-code-start/Reclaim-Ai.git
cd Reclaim-Ai
npm ci --ignore-scripts
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Open [Reclaim AI on your computer](http://127.0.0.1:3001) and select **Try Demo**.

### Reproduce Meera’s case

1. Choose **View 22 Dec 2026** if prompted, then **Check Crestline evidence**. The reporting date matters because invoices age.
2. Compare invoices 006 and 012. Check the acceptance dates and credit terms behind each calculation.
3. Select **Read sample**, set **Exact date** to 25 Dec 2026 and choose **Confirm reply**. Verify that ₹61,360 remains overdue.
4. Generate a follow-up. Check that only 006 appears in the message and tick the review box.
5. Under payments, select 006, enter `10000` dated 22 Dec 2026 and choose **Record Payment**. Generate a fresh draft and check for ₹51,360.

[Step-by-step walkthrough](submission/PRODUCT.md) · [Browser test for this journey](tests/manual/phase_f.py)

## Workspaces and privacy

| Mode | How it works | Where records live |
| :--- | :--- | :--- |
| **Try Demo** | Synthetic invoices and fixed replies. No login, cloud AI or outgoing messages. | Temporary tab storage. Exit clears the demo. |
| **Local dashboard** | Add invoices, review image text, enter PDF details manually and prepare follow-ups. | IndexedDB in the current browser profile. Clearing site data removes local records. |
| **Personal account** | Sign in with Firebase email and password. Optional server features require separate configuration. | Supabase stores a workspace for each account. No shared buyer directory or team invitations. |

Use synthetic data when evaluating this prototype. Anyone with access to the same browser profile may be able to read local records. Keep real invoices, contact details and credentials out of issues, screenshots and test fixtures.

## Engineering

**AI suggests. Code calculates. You approve.**

| Stage | What the application does | Source |
| :--- | :--- | :--- |
| Capture | Browser OCR suggests fields from images. The owner checks them against the document. Configured accounts can request Gemini extraction. | [Invoice entry](src/app/invoices/new/page.tsx) |
| Calculate | TypeScript applies dates and receipts as of the selected day. Money is stored in integer paise and interest calculations use BigInt arithmetic. | [Clock](src/engine/clock.ts) · [Interest](src/engine/interest.ts) |
| Prioritise | The dashboard ranks buyers and explains the score. The case view connects invoice evidence, payments and confirmed promises. | [Priority](src/engine/priority.ts) · [Buyer memory](src/engine/memory.ts) |
| Draft | One eligible invoice set supplies the references, terms and amounts. Optional AI can select an email request from supported choices. Code renders the checked template. WhatsApp drafts stay local. | [Draft context](src/lib/draft-context.ts) · [Templates](src/lib/templates.ts) |
| Review | A changed balance invalidates the previous approval. The owner checks the exact text and recipient before opening a messaging app. | [Handoff checks](src/lib/handoff.ts) · [Buyer case](src/app/buyer/%5Bid%5D/page.tsx) |

> [!IMPORTANT]
> Due dates, interest estimates and tax flags depend on the evidence and calculation assumptions. Have a qualified professional verify them before acting. Reclaim provides no legal or tax advice, sends no automatic messages and files no complaints.

<details>
<summary><strong>Configure optional account storage and AI</strong></summary>

1. Use a separate test project. Copy [`.env.example`](.env.example) to `.env.local` and set the app URL to your local origin. Keep server credentials out of Git and variables prefixed with `NEXT_PUBLIC_`.
2. Enable email/password sign-in in Firebase. Set the Firebase web and Admin variables for the same project. Enable Firebase third-party authentication in Supabase and configure the Supabase URL and publishable key.
3. For a **fresh** database with `RECLAIM_STORAGE=personal`, apply only the [private workspace migration](supabase/migrations/202612290001_private_workspaces.sql). The later ledger migration revokes direct table access. Read [storage operations](supabase/LEDGER_OPERATIONS.md) before changing an existing installation.
4. For optional online analysis, configure the server-side model settings and `LLM_API_KEY`. Only request online processing for data you are authorised to share with the provider.
5. Hosted AI requires `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` with Redis EVAL support for daily user and global limits. Production disables online calls when shared quota storage is unavailable. Local development can use process counters.

Restart the server after changing configuration. Verify account isolation with separate synthetic accounts before relying on a hosted setup.

</details>

## Verification

```sh
npm test
npm run typecheck
npm run lint
npm run build
npm run start -- --hostname 127.0.0.1 --port 3216
```

If a restricted environment blocks Turbopack’s local worker connections, use `npm run build -- --webpack` for the build step.

With the production build running and Python Playwright and Microsoft Edge installed, run `python tests/manual/phase_f.py 3216` in a second terminal. The test checks the guided case and flags unexpected network calls.

| Behaviour | Regression test |
| :--- | :--- |
| A future receipt cannot reduce an earlier balance | [Receipt dates](tests/receipt-date.test.ts) |
| The reminder excludes invoices still within terms | [Draft scope](tests/draft-context.test.ts) |
| A buyer’s message cannot create a receipt | [Reply review](tests/replies.test.ts) |
| Interest conventions still awaiting accountant review | [Engine properties and skipped reference case](tests/engine-properties.test.ts) |

<details>
<summary><strong>Packaging and release notes</strong></summary>

Set `RECLAIM_WEB=1` before starting to exercise website mode. For optional standalone packaging, build with `RECLAIM_STANDALONE=1` and include the static and public assets with the generated server.

Run `node scripts/export-source.mjs` to prepare a source copy under `.cache`. Review the files and media before sharing. Keep original development history containing private material private. See [research and release notes](submission/EVIDENCE.md) for the scope of previous checks.

</details>

## Contributing

Start with a synthetic example, the expected result and a regression test. Keep the [calculation engine](src/engine/) independent of React, databases, network requests and AI models. Report sensitive issues privately to the maintainer.

Built for [Irys Prove & Build, Challenge 02](https://hack2skill.com/event/irys_hackathon/). [Stateful Swarms](https://github.com/dl1683/irys-stateful-swarms) inspired the shared case history. Reclaim AI is an independent implementation.

[MIT License](LICENSE) · [Open an issue](https://github.com/samir-code-start/Reclaim-Ai/issues)
