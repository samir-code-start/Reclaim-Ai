# Reclaim

**Get paid what you are owed, with proof.**

Reclaim helps micro and small suppliers in India recover money from buyers who pay late. It works out what is owed from confirmed figures and fixed rules, keeps a complete case file on every buyer, drafts the follow-ups, and prepares a complaint file for the MSE Facilitation Council when polite reminders are not enough.

> 🚧 **Status:** hackathon prototype for IRYS Prove & Build, Challenge 02 (Open-Source Engineering & Building). Synthetic data only. Legal and calculation conventions are awaiting CA verification. **Not legal advice.**

## Contents

- [The problem](#the-problem)
- [What Reclaim does](#what-reclaim-does)
- [How it works](#how-it-works)
- [The roles inside Reclaim](#the-roles-inside-reclaim)
- [Rules it always follows](#rules-it-always-follows)
- [How the calculations work](#how-the-calculations-work)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Testing and the proof page](#testing-and-the-proof-page)
- [Roadmap](#roadmap)
- [Documentation](#documentation)
- [Contributing and licence](#contributing-and-licence)

## The problem

Micro and small suppliers often wait months for invoices that the law says should be paid within the agreed period (never more than 45 days), or within 15 days if nothing is agreed in writing. The money stays stuck, and the business runs short of cash.

Owners rarely chase effectively because:

- **They do not know their rights.** Late payment can entitle them to interest, and buyers can face a tax consequence for paying late.
- **They do not know where to complain.** A government facilitation council exists for this, but few owners have heard of it.
- **Chasing takes time.** Tracking invoices, working out interest and writing firm but polite messages is a job in itself.
- **Records are scattered.** Promises on WhatsApp, invoices in folders and payments in a ledger are never in one place, so a complaint is hard to prove.

## What Reclaim does

| Feature | In plain words |
| --- | --- |
| Private accounts | Sign in so your buyers, invoices and files stay private to you |
| Add invoices | Upload a PDF or photo (read by an AI model) or type details in, then check and confirm |
| Exact calculations | Due date, days late, interest owed and buyer tax exposure flag, with the working shown |
| Buyer case file | One place for everything about a buyer, with a source for every item |
| Today's list | Who to contact today, and why |
| Reply reader | Reads a buyer's reply and suggests a promise, dispute, excuse or silence for you to confirm |
| Promise reminders | In-app badge when a confirmed promised date passes with no matching payment |
| Smart drafts | Email and WhatsApp messages using the buyer's history; nothing sends automatically |
| Complaint file | A drafted statement of facts for the MSE Facilitation Council, with source links and missing documents listed |
| Gap and conflict alerts | Warns about missing papers and about statements that do not add up |
| Mark payment received | You record a full or part payment and every number updates |
| File completeness meter | Shows how complete a complaint file is, such as 6 of 9 items (never a "chance of winning") |
| Promise reliability | Shows how often a buyer kept promises ("not enough data" below 3) |
| CA verification pack | Every input, formula and assumption in one export so an accountant can recompute by hand |
| Proof page | Stored benchmark results comparing plain AI, AI with chat memory and Reclaim on synthetic cases, plus optional capped live runs |

## How it works

1. Sign in to your private account.
2. Add buyers and invoices by upload or manual entry.
3. Review and confirm what was extracted. Nothing is used until you approve it.
4. Reclaim calculates due dates, interest, the tax exposure flag, gaps, conflicts and the priority ranking, showing every formula.
5. Paste buyer replies, confirm any promises and log payments when they arrive.
6. Generate checked drafts (you send them yourself), a drafted complaint file and a CA pack.

```text
Input ─► Review & confirm ─► Engine ─► Pipeline ─► Case file (blackboard) ◄─ Agents
                                                            │
                                    Drafts · Complaint file · CA pack ─► UI
```

## The roles inside Reclaim

| Role | Job |
| --- | --- |
| The Reader | Reads invoices and replies and points out what they say. Never decides. |
| The Calculator | Produces every amount, date and legal test, always with its working. |
| The Case File | Shared memory. Every item has a source and time; old items are never overwritten. |
| The Writer | Drafts messages, the one-line reasons and the complaint summary using placeholders filled by code. |
| The Checker | Blocks drafts with any amount or date not in the file and complaint sentences with no source link. |
| You, the owner | Confirm what was read, approve every draft and choose when to send. |
| Your CA | Verifies the figures and legal reasoning from the export. |

## Rules it always follows

- **AI never does the maths.** Amounts and dates come only from the engine.
- **You confirm before anything is used.** AI output stays unconfirmed until you approve it.
- **Nothing is sent automatically.** Reclaim prepares messages and you send them.
- **Every claim has a source.** No source, no statement.
- **Records are never overwritten.** Changes add a new record that supersedes the old one.
- **Synthetic data only** during the prototype.
- **Not legal advice.** Always verify with your CA.

## How the calculations work

> ⚠️ These conventions are **UNVERIFIED** and awaiting CA confirmation. See `docs/ASSUMPTIONS.md`.

- **Appointed due date:** acceptance date plus the agreed credit days (maximum 45) when there is a written agreement, or plus 15 days when there is none. The same date drives days overdue, interest and the tax exposure flag.
- **Interest:** compound interest with monthly rests at three times the RBI bank rate, running from the day after the appointed due date.
- **Tax exposure flag:** a yes or no flag for the buyer-side deduction rule, not a tax bill.
- **Precision:** money is integer paise, rates are basis points, dates are UTC `YYYY-MM-DD`. No floating-point currency.
- **Transparency:** every result carries its formula, inputs, worked steps, legal source and assumptions.

## Tech stack

| Layer | Choice |
| --- | --- |
| App | TypeScript (strict), Next.js App Router |
| Data and files | Supabase (Postgres with row-level security, private Storage) |
| Auth | Firebase Authentication, verified by Supabase third-party auth |
| Validation | Zod at every boundary |
| Tests | Vitest |
| AI | One swappable `LlmClient` interface, mocked in tests |

## Project structure

```text
reclaim/
├── engine/      pure calculation functions (no I/O, no AI)
├── blackboard/  note model, schemas and storage interface
├── agents/      extractor, reply reader, drafter, complaint writer, explainer, guards
├── pipeline/    engine results written to the case file
├── app/         pages and API routes
├── eval/        proof-page cases, runner and stored results
├── tests/       unit, golden, contract and RLS tests
└── docs/        product, data, engine and build documents
```

## Getting started

The project is in active development. Commands below show the intended workflow and will be finalised as phases land.

**Prerequisites:** Node.js 20+, a Supabase project, a Firebase project, and an API key for your chosen LLM provider.

```bash
git clone <repo-url>
cd reclaim
npm install
cp .env.example .env.local   # fill in your own keys; never commit .env.local
npm run dev
```

### One-time setup

1. Firebase: enable Email/Password sign-in and authorise `localhost`.
2. Supabase: add Firebase under Authentication, Third-Party Auth, using your Firebase project ID.
3. Supabase: run the migrations and confirm the private `invoices` storage bucket exists.
4. Make sure every user gets the `role: 'authenticated'` claim and that the client refreshes its ID token after sign-up.
5. Put all keys in `.env.local`. Server-only keys (`SUPABASE_SECRET_KEY`, Firebase Admin, `LLM_API_KEY`) must never use a `NEXT_PUBLIC_` prefix.

## Testing and the proof page

```bash
npm test      # unit, golden, contract and RLS tests
npm run eval  # re-run the proof-page experiment
```

- **Golden tests:** hand-computed cases, checked by a CA before being treated as verified.
- **Proof page (`/proof`):** compares **A.** plain AI, **B.** AI with chat memory and **C.** Reclaim on 15 to 20 synthetic cases. Results are stored and shown as they came out, including where Reclaim loses.
- **Live demo runs:** optional, login required, rate limited, switched off by default, and always clearly labelled as outside the verified baseline.

## Roadmap

| Stage | Items |
| --- | --- |
| v1 | Everything in the feature table above |
| Second priority | Impact summary, Hindi and Marathi drafts |
| Not now | WhatsApp chat import, settlement calculator |
| Later | Visual case timeline, cost of delay, Tally import, multi-client CA dashboard |

## Documentation

*(Note: `docs/` files listed below are maintained outside this branch until promoted.)*

- `Reclaim_Implementation_Guide.md`: base engineering design
- `docs/01_PRODUCT_AND_ARCHITECTURE.md`: features, architecture, auth, security
- `docs/02_DATA_AND_API.md`: schema, RLS, storage, API contract
- `docs/03_ENGINE_AND_AGENTS.md`: engine, agents, guardrails, screens
- `docs/04_BUILD_PLAN.md`: phases, tests, proof page, launch checklist
- `docs/ASSUMPTIONS.md`: unverified items for CA review
- `docs/RECOMMENDED_UPDATES.md`: risks and proposed changes

## Contributing and licence

Issues and pull requests are welcome, especially those that improve calculation accuracy or the test cases. Please run the tests first and use synthetic data only.

Released under the [MIT Licence](LICENSE).

---

**Disclaimer:** Reclaim provides information to support you and your Chartered Accountant. It is not legal, tax or financial advice. Verify every figure with a qualified professional before acting on it.
