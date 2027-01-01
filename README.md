<p align="center">
  <img src="src/app/icon.svg" width="64" height="64" alt="">
</p>
<h1 align="center">Reclaim AI</h1>
<p align="center">
  <strong>Open-source invoice recovery for Indian micro and small businesses</strong>
</p>
<p align="center">
  See which invoices are overdue, check the evidence and prepare a payment reminder.
</p>
<p align="center">
  <a href="submission/Reclaim.webm"><img src="docs/icons/play.svg" width="16" height="16" alt=""> Watch demo</a> &nbsp; · &nbsp;
  <a href="#quickstart"><img src="docs/icons/terminal.svg" width="16" height="16" alt=""> Quickstart</a> &nbsp; · &nbsp;
  <a href="#example"><img src="docs/icons/invoice.svg" width="16" height="16" alt=""> Example</a> &nbsp; · &nbsp;
  <a href="#development"><img src="docs/icons/code.svg" width="16" height="16" alt=""> Development</a>
</p>

[![Reclaim AI dashboard showing which buyers to contact and why, using synthetic data](submission/media/02-dashboard.png)](submission/PRODUCT.md)

## Quickstart

Run the synthetic demo with **Node.js 22+** and **npm**. You can skip account creation, database setup and API keys.

```sh
git clone https://github.com/samir-code-start/Reclaim-Ai.git
cd Reclaim-Ai
npm ci --ignore-scripts
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Open [Reclaim AI locally](http://127.0.0.1:3001), select **Try Demo**, then **View 22 Dec 2026** if prompted. Choose **Check Crestline evidence** to follow the example below.

## Example

**Meera’s ledger shows ₹82,600 outstanding. How much should she ask for today?**

Meera runs an industrial supplies shop. She needs to pay her wholesaler before she can restock. Her customer, Crestline Packaging Industries, has two unpaid invoices with different payment terms. Sending a reminder for the full balance would mean asking a regular customer for ₹21,240 two weeks early.

| Invoice | Payment terms | Due date | Open | Overdue |
| :--- | :--- | :--- | ---: | ---: |
| [RCL/26-27/006](public/sample-invoices/demo-06-rcl-006.png) | 15 days assumed | 6 Dec 2026 | ₹61,360 | ₹61,360 |
| [RCL/26-27/012](public/sample-invoices/demo-12-rcl-012.png) | 30 days agreed in writing | 5 Jan 2027 | ₹21,240 | ₹0 |
| **Total** | | | **₹82,600** | **₹61,360** |

*Meera is fictional. The [demo records](src/lib/sample-seed.ts) show principal as of 22 December 2026. Invoice 006 has no recorded written terms, so the demo uses its default payment period.*

Reclaim includes only invoice 006 in the reminder. Crestline replies, **“We’ll pay ₹50,000 on Friday.”** Meera confirms the date and saves the promise. The overdue amount stays at ₹61,360.

Later, Meera checks her bank statement and records a separate ₹10,000 receipt against 006. Reclaim keeps the original invoice, clears the old approval and recalculates the reminder. **Meera can now ask for ₹51,360** and show how she arrived at that figure.

<details>
<summary><strong>Try the promise and partial payment yourself</strong></summary>

1. [Check the evidence](submission/media/04-evidence.png) for both invoices. Compare the acceptance dates and credit terms.
2. Select **Read sample**, set **Exact date** to 25 Dec 2026 and choose **Confirm reply**. [Review the promise](submission/media/05-promise.png) and check that ₹61,360 remains overdue.
3. Generate a follow-up. Confirm that [the first draft](submission/media/06-review.png) refers only to 006, then tick the review box.
4. Under payments, select 006, enter `10000` dated 22 Dec 2026 and choose **Record Payment**. [Check the receipt entry](submission/media/07-receipt.png).
5. Generate a fresh draft. [The updated message](submission/media/08-updated.png) should show ₹51,360 and require a new review.

</details>

<details>
<summary><strong>Why delayed payments matter in India</strong></summary>

India’s [Economic Survey 2025–26, chapter 8](https://www.indiabudget.gov.in/economicsurvey/doc/echapter.pdf#page=379) estimates that delayed payments tie up **₹8.1 lakh crore** across the MSME sector.

A [parliamentary committee release dated 11 March 2026](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2238242&lang=1&reg=3) reported **2,56,892 applications** involving **₹55,244.31 crore** on the MSME Samadhaan portal. Applications can include multiple claims from one business. These figures describe claims filed and cannot tell us how much remains unpaid.

</details>

## Features

- **Invoice review** — Read images with browser OCR, check extracted fields against the source and confirm the details. Enter PDF details manually or use optional Gemini extraction in a configured account.
- **Buyer history** — Review invoices, receipts and confirmed commitments together. See why a buyer appears in the dashboard’s priority list.
- **Payment calculations** — Inspect the dates, assumptions and receipts behind overdue principal and estimated interest. View an earlier reporting date without including later payments.
- **Email and WhatsApp** — Prepare a reminder from eligible invoices, review the exact wording and choose whether to send it yourself.

> [!IMPORTANT]
> This prototype does not send messages automatically or file complaints. Interest estimates, payment assumptions and tax flags need professional review before use.

## Workspaces

| Mode | Storage | Access |
| :--- | :--- | :--- |
| Try Demo | Synthetic records in the current tab, cleared on exit | No sign-in or cloud AI calls |
| Local dashboard | IndexedDB in the current browser profile | Anyone with access to that profile |
| Personal account | A separate Supabase workspace per account | Firebase email and password |

Use synthetic data for evaluation. Clearing site data removes local records. Keep credentials, invoices and personal details out of public issues and screenshots.

<details>
<summary><strong>Configure personal accounts and optional AI</strong></summary>

1. Copy [`.env.example`](.env.example) to `.env.local` in a separate test checkout. Set the app URL to your local origin. Never commit secrets or put server credentials in `NEXT_PUBLIC_` variables.
2. Enable email/password sign-in in Firebase. Configure the web and Admin credentials for the same project. Enable Firebase third-party authentication in Supabase and set the Supabase URL and publishable key.
3. For a fresh database with `RECLAIM_STORAGE=personal`, apply only the [private workspace migration](supabase/migrations/202612290001_private_workspaces.sql). The later ledger migration revokes direct table access. Read [storage operations](supabase/LEDGER_OPERATIONS.md) before changing an existing installation.
4. For online analysis, configure the server-side model settings and `LLM_API_KEY`. Only submit data you have permission to share with the provider.
5. Hosted AI requires `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` with Redis EVAL support for daily user and global limits. If shared quota storage is unavailable, production disables online calls. Local development can use process counters.

Restart the server after configuration changes. Verify isolation with two synthetic accounts before relying on a hosted setup.

</details>

## Development

Reclaim uses Next.js, React and TypeScript. The [calculation engine](src/engine/) runs independently of the UI, database and AI provider. It stores money in integer paise and uses BigInt arithmetic for [interest calculations](src/engine/interest.ts).

The [draft builder](src/lib/draft-context.ts) selects the invoices and amounts. For signed-in email requests, AI can choose a supported request type. Code [renders the template](src/lib/templates.ts) and [checks the result](src/lib/handoff.ts) before review. Demo, local and WhatsApp drafts use local templates.

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

<details>
<summary><strong>Regression tests and browser walkthrough</strong></summary>

| Behaviour | Test |
| :--- | :--- |
| Later receipts leave past balances unchanged | [Receipt dates](tests/receipt-date.test.ts) |
| Both channels exclude invoices still within terms | [Draft scope](tests/draft-context.test.ts) |
| A buyer’s promise leaves the balance unchanged | [Reply review](tests/replies.test.ts) |
| Reference interest amounts await accountant sign-off | [Skipped reference case](tests/engine-properties.test.ts) |

If Turbopack cannot connect to its local workers, build with `npm run build -- --webpack`. Start the production build with `npm run start -- --hostname 127.0.0.1 --port 3216`.

With Python Playwright and Microsoft Edge installed, run `python tests/manual/phase_f.py 3216` in another terminal. The [browser test](tests/manual/phase_f.py) exercises the Crestline example and flags unexpected network calls.

</details>

<details>
<summary><strong>Packaging and release checks</strong></summary>

Set `RECLAIM_WEB=1` before starting to exercise website mode. For standalone packaging, build with `RECLAIM_STANDALONE=1` and include the static and public assets with the generated server.

Run `node scripts/export-source.mjs` to prepare a source copy under `.cache`. Copy [the README icons](docs/icons/) into the export at `docs/icons/`, review media and exclude private development history before sharing. See [release notes](submission/EVIDENCE.md) for the scope of previous checks.

</details>

## Contributing

[Open an issue](https://github.com/samir-code-start/Reclaim-Ai/issues) with a synthetic example, the reporting date and the expected result. Include a regression test with fixes to financial calculations. Report sensitive issues privately to the maintainer.

Built for [Irys Prove & Build, Challenge 02](https://hack2skill.com/event/irys_hackathon/). [Stateful Swarms](https://github.com/dl1683/irys-stateful-swarms) inspired the shared case history. Reclaim AI is an independent implementation.

## License

[MIT](LICENSE)
