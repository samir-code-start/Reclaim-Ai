# Reclaim AI — project documentation

**Product brief and engineering handoff · 29 December 2026 · Prototype baseline e88ce8c**

## The decision Reclaim helps someone make

An Indian micro or small supplier has delivered goods and is waiting to be paid. Invoices live in a folder, payments in a ledger and promises in messages. The owner needs to know who deserves attention today, which amount can be supported, and what to say without damaging the relationship. If escalation becomes necessary, the accountant needs to reproduce the figures and identify missing evidence.

Reclaim is a receivables follow-up workspace between invoicing and formal dispute resolution. It assembles a buyer history, computes estimates from approved inputs and drafts a message for review. The owner remains responsible for confirming facts and sending anything. A professional reviews legal applicability. The app does not move money, determine liability, predict case success or file a complaint.

### A concrete example

On 22 December 2026, the synthetic Crestline case contains two confirmed invoices. The engine's current credit-day conventions give the following dates.

| Invoice | Accepted | Terms | Due | Principal | Decision on 22 Dec |
|---|---|---|---|---:|---|
| RCL/26-27/006 | 21 Nov | No written agreement, 15-day assumption | 6 Dec | ₹61,360 | 16 days late. Include in follow-up. |
| RCL/26-27/012 | 6 Dec | 30 days written | 5 Jan 2027 | ₹21,240 | Keep in open balance only. |

The owner sees **₹82,600 open**, of which **₹61,360 is overdue**. Only 006 belongs in a reminder. Interest, if displayed, must be separately identified and reviewed. The existing draft builder can include both invoices. This example defines expected behaviour for the repair.

Now imagine the buyer writes “We will pay invoice 006 on 28 December 2026.” In V1 the Reader highlights that exact sentence. The owner confirms its meaning. On 29 December, a missing matching receipt produces an in-app reminder. If the buyer says “already paid”, the system requests reconciliation. Only a recorded payment changes the balance. This second part is proposed behaviour.

## People and responsibilities

| Person | Primary job | Successful outcome |
|---|---|---|
| Owner or collections operator | Review invoices, payments and messages | Can explain why a specific buyer is first and approve a defensible request |
| Accountant or CA | Check assumptions and calculations | Rebuilds a figure from source IDs, terms, rate and period rows |
| Judge or evaluator | Try a case without onboarding friction | Loads isolated synthetic facts and verifies one success and one controlled failure |
| Maintainer | Change one rule safely | Replays fixtures and traces the change to feature and test IDs |

## V1 user journey and acceptance

1. **Enter privately.** Register or sign in with email, or create an expiring judge workspace. A skippable tour ends with samples or an empty workspace. Restart in Settings. Reset and exit must affect only the intended demo.
2. **Capture evidence.** Start from a PDF, photo or manual form. Show the original alongside suggested values and quotes. Unknowns stay unknown. Allow hold, correction, explicit rejection and confirmation. CSV must use the same approval policy.
3. **Calculate.** Present the chosen base date, terms, rate source, principal, receipts, elapsed days, estimated interest and review flags. A blocked date needs an explanation. Keep open, overdue, held and disputed amounts distinguishable.
4. **Prioritise.** Explain the amount, age, interest share, tax review flag and promise reliability. Show the reason beside the next action. Never penalise an owner for missing promise history.
5. **Understand a reply.** Paste one message, review the verbatim extract and suggested promise, dispute or excuse, then accept or reject. Silence requires an observable elapsed interval or an explicit owner decision. Do not invent a quote for silence.
6. **Reconcile a promise.** Link to buyer, invoice, promised date and amount when known. Match confirmed receipts once. Ambiguous or partial matches need review. Show a badge after the date passes without settlement. Below three resolved promises show “Not enough data”. Show the fraction as well as the rate thereafter.
7. **Prepare a follow-up.** Use confirmed records only. Review exact amounts, dates, sources, channel and recipient. A change invalidates approval. The owner opens their chosen app and manually decides whether to send.
8. **Prepare for review.** Link every factual sentence to current records. Separate missing evidence from conflicting evidence. Explain a completeness count such as 6 of 9 by listing applicable items. The count has no predictive meaning.
9. **Export or erase.** Provide one versioned accountant pack and a separate owner-confirmed erasure process. During normal operation corrections preserve history. Approved account erasure must remove owned data under the agreed retention policy.
10. **Demonstrate evidence.** Let evaluators inspect real stored runs of the same engine with and without confirmed case history. Include failures, limits, dates and versions. Live evaluation is optional and capped.

The detailed [V1 register](V1_REQUIREMENTS.md) preserves all 155 supplied points and the earlier 21 deliverables. A narrow demo is a delivery milestone. It does not remove any V1 requirement.

## Current architecture and proposed changes

The existing App Router client uses AuthProvider for identity and ReclaimProvider for case state. A local JSON object contains profile, settings, buyers, invoices, payments and checklist. Changing the data recomputes buyer projections. The server currently handles selected integrations. There is no active shared case database in this checkout.

```mermaid
flowchart LR
  I[Invoice or reply] --> R[Reader suggestion]
  R --> V[Quote and schema checks]
  V --> U{Owner decision}
  U -->|Reject| N[Excluded record]
  U -->|Confirm| C[Confirmed case history]
  C --> E[Deterministic calculator]
  C --> W[Writer]
  E --> W
  W --> K{Sources and values valid?}
  K -->|No| X[Block and explain]
  K -->|Yes| A[Owner review]
  A --> H[Manual handoff]
  C --> P[Accountant export]
  E --> P
```

**Target architecture.** Keep the single application and engine. Introduce a repository interface for owner-scoped reads, append, confirm, reject, supersede and replay. The original brief proposes Firebase Auth with Supabase Postgres, row-level security and private storage. Validate token identity, enforce owner access at every data boundary and prove deny-by-default behaviour with two users before migration. Preserve a synthetic local adapter for development. No separate agent services or vector database are necessary for typed invoice lookups.

### Data contract for the next implementation

| Record | Minimum fields and links | Required invariant |
|---|---|---|
| Workspace | owner ID, mode, expiry, settings, policy version | Every row and file is scoped. Anonymous expiry includes cleanup. |
| Buyer | workspace ID, stable buyer ID, name, validated contacts | Similar names do not justify automatic merging. |
| Source | ID, type, private file reference or message, quote offsets, creator, captured time | A filename alone is insufficient proof. |
| Invoice | ID, buyer, invoice number, dates, terms, principal paise, source and status | Duplicate review uses workspace, buyer and invoice identity. |
| Receipt | ID, invoice, amount paise, paid date, reference, idempotency key | Never infer payment from conversation. Avoid double allocation. |
| Event | ID, kind, source IDs, actor, UTC timestamp, effective date, status, supersedes ID | Append a correction. Reject cycles and cross-owner links. |
| Promise | reply ID, invoice links, promised date, optional amount, resolution and matching receipts | Exclude unresolved or disputed matches from reliability. |
| Calculation | input IDs, policy and engine versions, as-of date, rate, periods, output and assumptions | Same snapshot and policy produce the same value. |
| Draft or complaint | snapshot version, template or model version, claim references, checker result and approval | Unresolved sources block use. Approval is bound to the rendered version. |
| Usage and runs | actor, role, budget day, attempts, run ID, fixture ID and outcome | Reserve before calling. Do not log raw customer payloads. |

### HTTP surface in the snapshot

| Method and route | Input and return | Operational constraint |
|---|---|---|
| GET /api/auth/session | Configuration, judge availability and session user | Unconfigured local mode can return no user. |
| POST /api/auth/session | JSON idToken to verified cookie and session metadata | Disabled anonymous entry is rejected. Claim sync is best effort. |
| POST /api/auth/signout | Clears cookie | Does not erase browser workspace or account. |
| GET /api/sample-invoices | List of sample names, types and URLs | Requires packaged public assets. |
| POST /api/invoices/extract | Multipart file to extraction, source and model metadata | Size and signature checks. Handle 400, 401, 429, 503 and network errors. |
| POST /api/drafts/email | JSON case summary and channel to subject, body, source and guard | Both channels use this route. The input is client-supplied. |
| GET /api/rates/rbi | Optional force refresh to live or fallback metadata | One-hour process cache. A fallback value needs independent verification. |

Proposed commands for case records, replies, deletion, promise resolution and evaluations require new contracts. Each should derive identity from a verified session, validate ownership, accept a version for updates and return a stable reason for blocked operations.

## Calculation and communication policy

The following describes code conventions. It is not a legal determination. The current model prefers acceptance, then delivery, then invoice date. Written credit days are capped at 45. Missing written terms block the clock when passed as null. Otherwise the no-agreement default is 15 days. The code starts interest on the following day. Review acceptance, objections, eligibility, partial payments and effective law with a CA or counsel.

The engine uses basis points (100 equals one percentage point). Its annual input is three times the assumed bank rate. A full-month increment is rounded half-up from opening paise × annual basis points ÷ 120,000. Partial days use opening paise × annual basis points × days ÷ 3,650,000. Month boundaries clamp to calendar month-end. The 625 bp fallback is a fixture, not a verified current rate. One rate applies throughout a calculation. Historical rate tables are deferred.

**Second regression control.** Invoice 001 is ₹118,000 with a ₹20,000 receipt on 10 Dec. A 9 Dec view must show ₹118,000 principal and 10 Dec must show ₹98,000. The current engine subtracts all supplied payments first. Test this separately from the CA-approved interest convention.

| Overdue days | Target message |
|---|---|
| None | Monitor only |
| 1–15 | Gentle reminder |
| 16–45 | Firm reminder |
| 46–90 | Final reminder, qualified estimates only |
| 91+ or unresponsive while overdue | Pre-complaint review, with professional verification |

The current score uses 35 points for outstanding amount, 25 for age, 20 for absolute interest, 10 for exposure and 10 for risk or gaps. Reference caps are ₹5 lakh, 180 days and ₹50,000. Ties use total due then age. This is a heuristic. The owner still needs to define the denominator of “interest share”, promise weights and ambiguous match policy. Keep missing history neutral.

## Delivery boundaries

Today the safe audience is a reviewer using synthetic fixtures in an isolated browser. The first release objective is a reproducible, accurate reminder. V1 requires the remaining history, privacy, evidence, onboarding, evaluation and settings flows. No automatic sending, lender integration or automated filing is authorised.

Before broad release, agree on evidence retention and deletion, a permissible data-processing arrangement, supported supplier cases, the six-versus-eight sample choice and who signs off on the financial fixtures. See [current state](PROJECT_STATE.md) in this repository. Referenced external audit-package files (`04_EXECUTION_ROADMAP.md` and `TESTING.md`) are not stored in this checkout.
