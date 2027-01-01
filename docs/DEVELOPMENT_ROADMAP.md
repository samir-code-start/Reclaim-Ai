# Reclaim AI development roadmap

## Recommended implementation sequence · 30 December 2026

**First milestone — a supplier can see what is overdue, record a receipt and prepare a principal-only request that agrees with the ledger.** Keep private financial use on hold until persistence, reconciliation and calculation checks pass. The [working-tree audit](PROJECT_STATE.md#working-tree-audit) records the evidence for these decisions. The proposal covers the four supplied references. Historical feature numbers below are for navigation.

[First changes](#first-changes) · [Storage and calculations](#durable-records-and-policy) · [Interface delivery](#interface-and-workflow-delivery) · [Conflict decisions](#conflict-decisions-for-implementation) · [Release checks](#release-decision)

### Decisions to carry forward

| Decision | Why | What would change it |
|---|---|---|
| Keep Next.js, React, strict TypeScript, Tailwind 4, Plex, Firebase identity, Supabase and the pure engine. | They already support the tested workflow. The older reference describes another application. | Revisit individual components only if isolation, reliability or performance tests expose a concrete limit. |
| Keep the 12-invoice fixture. Add a separate, small PPW comparison fixture. | The existing seed tests all five stages and mixed balances. The references do not provide the complete 18-row ledger. | Reproduce the reference portfolio only when its exact inputs and conventions are available. Never tune production constants to a screenshot. |
| Preserve the tested overdue selector, dated principal cutoff, fallback templates, abort handling and manual review. | T08, T13, T14 and T21 passed their specific checks. Their original failures are no longer the first engineering tasks. | Expand the tests to capture invalid recipients, edits, retries and concurrent changes before extending behavior. |
| Use non-destructive reconciliation across CSV, scans and manual entry. | Replacing working data risks losing receipts. Appending immediately already produced mixed identities and duplicates. | A separately reviewed replacement workflow would need an explicit preview, backup and consent. |
| Keep existing calculations visible as provisional estimates during UI changes. Default requests to checked principal. | The reference and app disagree on clocks, accrual, scores and scope. Neither a passing test nor the sample establishes law. | Owner decides ranking and escalation rules. A CA verifies dated fixtures and financial policy. An adviser reviews eligibility and formal language. |
| Keep both manual channels. Route WhatsApp to editable templates and reserve optional model writing for email. | B7, M7 and D5F agree. The current shared endpoint attempts both. | Treat this as a deliberate behavior change with a test that WhatsApp makes zero provider calls. Retain an explicit standard email template even when AI works. |
| Restore source comparison as a scoped review tool. | D5C requests preview. The implementation and browser test presently enforce its absence. A correction needs a visible source. | Replace the no-preview assertion in the dedicated review change. Keep a local, temporary preview separate from any approved evidence retention. |

### First changes

Work through these as separate reviews. For each defect first add a failing regression with synthetic data, make the narrowest correction and run the targeted tests plus the release checks. Where storage support is pending, hold the affected operation and explain why. Keep unaffected accounts usable.

#### 1. Make amounts and handoffs agree

**Owner and accountant · F027–F040, F056–F064, F082–F107, F146–F150, F154 · D5B/D/F/G, B7–8**

1. Extend `src/engine/eligibility.ts` and the case result in `src/engine/index.ts` to return mutually exclusive principal totals for overdue, within terms including today, and blocked open items. Show held items separately. Add a distinct disputed or unresolved bucket when those states exist. Use checked integer additions. Reject an invalid aggregate before display.
2. Use that breakdown in dashboard, buyer page, `lib/draft-context.ts` and `engine/documents.ts`. Show **open principal**, **overdue principal**, **estimated interest** and any **combined estimate** with its scope. Keep future and blocked items in a clearly separated account statement. Do not describe them as a claim. Show no pretend date when the clock is blocked.
3. In `lib/templates.ts`, `lib/prompts.ts` and the draft route, start with overdue principal only. Exclude unchecked interest, tax, prior-reminder claims and filing intentions. Keep unverified free text out of factual passages. Itemize different deadlines and receipts or use accurate aggregate wording. Never attach a sum of several payments to the most recent payment date.
4. Require confirmed recipient, valid channel address, non-empty checked content, current saved context and explicit review before generating an external link. Reject placeholders and empty numbers. Explain which service receives the text. Expose pending, failed and conflicting save states from `ReclaimProvider` to consumers. Keep a local synthetic path with honest session-only wording.

**Exit test.** At 22 Dec, 006 plus 012 reconcile to ₹82,600 open, ₹61,360 overdue and ₹21,240 within terms. Both channel payloads and rendered principal requests include only 006 and ₹61,360. No interest or later amount enters the default request or eligible principal export. A separate statement may show 012. An empty phone, placeholder email, unsupported filing claim, stale response or failed save produces no actionable handoff. Recheck T08/T13/T14/T21.

#### 2. Stop duplicate and invalid postings

**Accountant with owner review for identity · F019–F026, F034–F036, F041–F055, F108–F115 · B2–4, M4–5**

- Stage parsed CSV rows before any write. Show additions, exact matches, proposed amendments, holds, rejected rows and the effect on principal. Publish the accepted headers, UTF-8 example, ISO and explicitly parsed DD/MM/YYYY support, limits and a downloadable template. Warn on invalid optional contacts and unknown or unsupported paid columns. Preserve formula-safe exports. Label the current CSV as a report until a round trip is supported.
- Use one matching function for manual entry, OCR, CSV and corrections. Preserve original invoice numbers, leading zeroes and source names. Compare supplier, registration/series, financial year and invoice number across the register, then verify buyer and billing site. Check dates, amounts and terms across batch and ledger. Use file fingerprints for retries alongside the business key.
- Before submitting a receipt require a confirmed open invoice, a valid business date, positive safe paise and sufficient unallocated principal. Check prior and subsequent allocations on backdating. Offer full or partial, current balance, reference, applied amount and remaining principal. Disable repeated submissions while pending. Preserve inputs on failure. Treat planned future money separately from received money.
- Keep conflicts out of demands. Until transactional posting lands, block ambiguous retries and unsupported paid imports with a recovery path. Never silently zero a paid field or convert a held export into a confirmed debt.

**Exit test.** Re-enter a scan by hand and CSV, then repeat it with a different amount. One balance remains and the differing proposal is held. Same name plus different GSTIN cannot reuse a buyer or recipient. An export with ₹50,000 paid must restore ₹8,36,180 open exactly once or stop before posting with a clear explanation. Test pre-issue, zero, excess, settled, duplicate, future and backdated receipts, including a retry after a lost response.

### Durable records and policy

#### 3. Establish workspace ownership and an auditable ledger

**Backend · F001–F006, F041–F055, F133–F141, F155 · B3–4, M5**

1. Keep judge sessions separate. In private mode fail closed when identity, database or required server configuration is absent. Define supplier workspaces and memberships for owner, staff and scoped CA access. Enforce membership for each operation and storage object, including summaries, exports, search and any future cache. A session alone cannot assign browser data to a supplier.
2. Add stable buyer, verified alias, registration, customer-code, site and contact records. Store source documents or references under an approved retention policy. Version invoices, acceptance, terms, disputes, promises, communication preferences and evidence. Record author, source, business date, actual creation time, review state and superseded ID. Distinguish draft, opened externally, manually marked sent and verified receipt.
3. Post receipts and allocations together in one database transaction. Enforce operation IDs, invoice uniqueness and expected versions in storage. Same operation retry returns its prior result. Similar amount/date without a reference requires review. Record reversals or adjustments. A version conflict preserves both proposals and the last confirmed state.
4. Migrate in an isolated development database first. Read version-1 snapshots without changing them, stage owner-scoped records and compare IDs, counts, receipt allocations, principal and case results at fixed dates. Hold unresolved fields. Switch reads only after parity and a restore drill. Keep the original snapshot read-only for rollback and reconcile any later events before reverting. Never silently adopt browser-only records or overwrite current work.
5. Wait for database acknowledgment before showing saved. Provide retry, refresh and comparison. Re-fetch the current authorized revision before drafting or exporting. Define archive, export, retention, backup, restoration and owner-confirmed deletion with evidence obligations reviewed before deletion.

**Exit test.** In an isolated database use two owners, a CA with separate client access, a judge and two concurrent tabs. Test denied cross-client reads and writes, stale revisions, session expiry, failed saves and recovery. Reopen the same buyer and replay an old CSV and receipt ID. One ₹2,00,000 receipt against 058 leaves ₹2,20,000. With the three supplied principal amounts the buyer remains at ₹13,80,000. Changing client clears results, recipient, selection and pending requests.

#### 4. Decide calculation and ranking policy in a separate review

**Engine, owner and CA · F027–F040, F056–F064, F133–F135, F144 · B5–6, M6, D7**

- Preserve an explicit policy version, basis and reason, assumed versus evidenced dates, applied rate and source, retrieval/effective dates, rounding and allocation assumptions. Determine whether to expose a separate reference recovery clock, the warning date and its FY. Resolve written terms with missing days, delivery fallback, objections and future invoices. Refresh the India-date default across midnight without moving a fixed override.
- Compare current calendar-month estimates to the supplied 30-day reference using identical inputs. Segment accrual at dated allocations, including early, same-day, multiple and full payments. Preserve the estimate before a late payment and show any residual interest separately for review. Decide rate changes, end inclusion, compounding, cap and rounding with the CA. Retain the skipped fixture until independently supplied values are available.
- Return raw invoice stage, buyer-level suggested response and reasons from the engine once. Test age boundaries 0/1/15/16/45/46/90/91, recent verified payments at 0/30/31 days, and three qualifying invoices. Suppress settled demands. An operator's unresponsive flag never establishes a payment obligation or filing entitlement.
- Compare current and reference rankings on the same portfolio. Show the owner how adding a large within-terms invoice changes priority. Keep the balance chart independently ordered. Choose the weights, denominators and tie breaks explicitly before changing the default.

**Exit test.** The 079 comparison explains 10 Oct versus 9 Nov and reconciles each period to its own policy. Verified installments preserve earlier accrual. Raw Stage 4 can coexist with a Stage 3 recommendation and matching email. A settled account produces no collection action. No tax signal enters principal.

### Interface and workflow delivery

Work on shared styling after the baseline and first safety changes. Sequence screen work in the design brief's order. Ship each screen against supported data only. Backend work in 3 and policy work in 4 gate the dependent actions below.

| Order and dependency | Implementation | Acceptance |
|---|---|---|
| **5. Theme, shell and entry** · D2–4, D5A, T1–4 | Map the supplied light/dark tokens once in `app/globals.css`, including focus, fields, overlays, charts and print. Resolve System before paint, persist only the preference under `reclaim-theme`, follow OS changes only in System and tolerate denied storage. Keep scale mark and Plex, 28/36 totals, tabular right-aligned money and mono identifiers. Use 220 px sidebar, 48–56 px header, scoped Ctrl/Cmd+K, collapsible mobile nav and 44 px targets below 768 px. Distinguish empty and sample entry, derive counts, explain transfers, confirm resets. | No 385 px document at 360 px. Both modes across all routes, no flash or lost form edits. Keyboard search returns only the current workspace. Escape restores focus. Sample loading, reset cancellation and sign-out preserve intended data. |
| **6. Recovery overview** · 1, 5 | Provide zero-safe overdue share, assumptions and rate status, independent top-15 outstanding bars with text alternative, actionable attention counts, sortable/filterable priorities, reasons, responsive cards and a 424 px quick view linked to full case. Use empty, unavailable, stale and filtered-empty states. | Mixed account reconciles from chart to case. Keyboard and back navigation preserve sort, filters and scroll. Test 0, 1, 15 and 30 buyers, long names and large balances. |
| **7. Invoice review** · 2, 5, then 3 for persistent evidence | Separate scan, manual and CSV paths. Show preview beside fields with mobile document/fields switch, full view, rescan and local alternatives. Distinguish suggestions, corrections, assumptions, missing and confirmed fields. Compare seller and bill-to details, references, final totals and components. Separate acceptance, terms and contacts. Add embedded PDF text when usable, OCR otherwise, and manual grouping for uncertain pages. | Simulate 058 at ₹4,70,000, correct to ₹4,20,000, verify 20 Aug separately and skip or link the duplicate. Confirm once on an empty ledger. Verify identical confirmed input through all three paths. Changing documents or a stale extraction cannot silently overwrite edits. |
| **8. Buyer, memory and conflicts** · 2–5 | Add buyer switch, section anchors, per-invoice facts, payment preview, source-linked history, last receipt, last confirmed contact, dispute, promise, next follow-up and review queue. Rebuild summaries from approved events on load and change. Surface conflicts from imports and dashboard. | Unknown stays “Not recorded”. Promise date asks staff to check receipts. A dispute prompts reconciliation. Switching site or client removes prior context. Every remembered fact links to the approved source. |
| **9. Composer** · 1, 3, 4, 8 | Bind selected invoice IDs, workspace, site and revision to server-recomputed facts. Show principal by invoice, total account balance, purpose, authorized recipient, history used, stage and exact editable text. Add standard template, optional AI email, shorten/courteous/firmer/regenerate, copy and text download. Validate the final rendered message on every change. Keep WhatsApp template-based, normalize country codes and review compact text. | Reopen after a receipt, rate, recipient, body, account or purpose change and require fresh review. Reject unsupported facts even with valid numbers. Exercise provider outage and late responses. Check the reference's 900-character WhatsApp target and 7,000-character encoded Gmail threshold if Gmail is added. Never open links in automated tests. |
| **10. Summary, Settings and About** · 3, 4, 8, 9 | Preview a dated Markdown revision. Owner verifies parties and Udyam details. Accountant verifies schedule, principal and evidence checklist. CA verifies interest and combined estimate. Owner and adviser verify chronology. Link records and mark replaced snapshots superseded. Group Appearance, profile, calculation and data controls. Explain rate source, fallback, storage, transfers and limitations. | Eight sections, original sources retained, no unsupported chronology, held entries or later sums in claim figures. Old copies clearly superseded after a correction. White print view includes amounts, terms and warnings without clipped fields. No automated filing. |

### Conflict decisions for implementation

| Situation | Allowed action | Block and reviewer |
|---|---|---|
| Consistent authorized account ID or verified mapping | Retrieve that site's approved history. Treat exact GSTIN as a clue and check contradictions. | Accountant confirms the site if uncertain. |
| Similar name, missing ID or shared contact | Suggest candidates, create separately or defer. | No automatic linking or shared history. Accountant resolves. |
| Same name with conflicting registration, or same registration with different branches | Preserve both records and compare sources, terms, contacts, receipts and totals. | Hold the affected request. Accountant verifies site, owner verifies sensitive corrections and reversible merge/split. |
| New recipient or payment instruction | Show old and proposed values together with sources. | Keep the verified destination unchanged and block affected communications pending independent owner verification. |
| Exact retry, conflicting invoice or ambiguous payment | Reuse the operation result, link an exact duplicate or stage a separate amendment. | No silent overwrite or double posting. Accountant checks bank and invoice evidence. |
| Simultaneous edits or failed save | Keep local changes for retry, show differences and retain the last confirmed ledger. | Block stale handoffs and affected exports until confirmed. Other accounts remain usable. |

### Release decision

Each review must show the failing case first, the fix, the passing regression and the affected user journey. Use the [verification log](PROJECT_STATE.md#verification-log) for baseline commands. Test synthetic sample and empty paths with provider success, unavailability, blocked storage, slow responses, partial import, reset cancellation, save failure and stale revisions. Check 360/768/1024/1440 px, both themes and System, 200% zoom, keyboard-only use, focus return, screen-reader status, reduced motion, contrast and print. Compare exact paise and dates before and after styling changes.

Keep real data out until the owner has evidence for identity isolation, recovery, scoped calculations and handoffs. Professional review remains external. No payment processing, predictions, bank feeds, accounting integration, autonomous outreach or government filing. Additional historical V1 ideas such as benchmark pages and AI reply analysis were outside this comparison.

---

## Earlier proposal · 29 December 2026

Retained for history. The sequence above supersedes the earlier task order and implementation assumptions below.

**Draft for owner review · 29 December 2026 · Code baseline `e88ce8c`**

The first milestone is a reminder a supplier can verify against the invoice list. After that, protect private workspaces, preserve case history and use confirmed evidence to improve follow-up decisions.

This proposal sequences the [V1 requirements](V1_REQUIREMENTS.md). The [product documentation](PROJECT_DOCUMENTATION.md) defines the intended experience. [Project state](PROJECT_STATE.md) remains the sole progress and verification record. No implementation or release is authorised by this draft.

## Preview of the first milestone

On 22 December 2026, the synthetic Crestline case should show **₹82,600 open** and **₹61,360 overdue**.

| Invoice | Due | Open principal | What the supplier sees |
|---|---|---:|---|
| RCL/26-27/006 | 6 Dec 2026 | ₹61,360 | 16 days overdue. Include in the reminder. |
| RCL/26-27/012 | 5 Jan 2027 | ₹21,240 | Due later. Keep visible only in the account balance and invoice list. |

An illustrative principal-only reminder reads “Please confirm when we can expect payment of ₹61,360 for invoice RCL/26-27/006, due 6 December 2026.” Show any estimated interest separately. Do not carry the 30-day written terms of 012 into the message for 006.

## Review decisions

| Decision | Recommendation | When needed |
|---|---|---|
| First implementation | Approve task 02 for both channels after the isolated baseline in 01. Keep the guard and payment policy unchanged in that change. | Before coding |
| Ranking under F058 | Use overdue principal for recovery priority. Keep full outstanding principal visible. Confirm the meaning of “outstanding” and the F060 interest-share denominator before changing scores. | Before task 03 scoring changes |
| Financial assumptions | Have the owner and accountant approve payment allocation, excess receipts, month boundaries, rounding, rate sources and tax wording. Preserve the rate and policy version. | Before changing those conventions in 06 |
| Storage | Keep Firebase identity and introduce Supabase behind a data access layer. Confirm retention, deletion and migration rules. | Before 09 |
| Product rules | Agree on promise matching, treatment of insufficient history and the six-buyer versus eight-buyer demo. | Before 14, 15 and 19 respectively |

## Phase 0 · Establish a safe baseline

**01 — Isolate and verify.** Use a clean, sanitised copy with Node 22 or newer, synthetic fixtures and no live keys. Confirm the intended Git remote and preserve both branch tips. Review credential exposure and tracked private assets with the owner. Credential changes, history rewrites, deletion, publishing and deployment require separate authorisation.

Review package scripts, then run the checks below. Record failures separately from setup limitations. Reproduce T13 and T08 before changing behaviour. Keep their fixes in separate reviews.

## Phase 1 · Make balances and reminders agree

**Scope** covers F027–F040, F056–F064, F082–F097, F133–F135, F144, F146–F147, F150 and F154. History-dependent ranking and drafting follow in Phase 4.

### 02 — Select eligible invoices once (T13)

The [dashboard](../src/app/dashboard/page.tsx) checks overdue days and blocked clocks. The [buyer page](../src/app/buyer/%5Bid%5D/page.tsx) selects confirmed invoices with a positive balance and sends buyer-wide amounts to the [shared draft endpoint](../src/app/api/drafts/email/route.ts).

1. Add a failing regression test using `demo-b03` at 2026-12-22. Capture email and WhatsApp request bodies and rendered fallback messages without opening external links.
2. Add a pure selector in `src/engine/eligibility.ts`. Require confirmed status, an unblocked clock, positive days overdue and positive remaining principal. Exclude rejected and superseded records. Keep open, overdue, due-later and blocked principal distinct in integer paise.
3. Build the draft context in `src/lib/draft-context.ts` from those selected records. Derive references, counts, dates, terms, receipts, evidence warnings, exposure, principal and interest together. Preserve distinct terms when eligible invoices differ. Disable generation for an empty selection.
4. Compare the request, rendered subject and body against the preview above. Check both channels, a mocked model response and the no-key fallback. Add held, blocked, fully paid and due-today cases. Keep T21 failures visible until task 05.

**Pass when** only 006 enters the reminder, the account stays at ₹82,600 open, and neither 012, ₹21,240 nor its terms appear in either request or rendered reminder. No message is sent.

### 03–08 · Remaining repairs in order

| Task | Change and code location | Evidence required |
|---|---|---|
| 03 · Dashboard and ranking | Reuse the selector in `engine/index.ts`, `priority.ts`, `actions.ts`, dashboard and buyer views. Explain each ranking factor. | Open principal reconciles to overdue, due-later and blocked principal. Under the proposed F058 rule, adding a future invoice leaves the overdue amount score unchanged. |
| 04 · Review expiry (T14) | Bind approval to case version, reporting date, rate, recipient, channel, instructions and exact content. Discard superseded responses and revalidate before handoff. | Approve INVABC, then record a payment. Both links lock. Repeat for recipient, channel and content edits. A delayed earlier response cannot replace the current draft. |
| 05 · Identifier validation (T21) | In `lib/guards.ts`, protect exact known references before rendered date and number checks. Preserve raw template checks. | Test all seven overdue buyers in the dated fixture across both channels. Accept RCL/26-27/009. Reject altered references, dates and unsupported amounts. Label fallback output. |
| 06 · Payment timing (T08) | In `engine/index.ts` and `interest.ts`, apply receipts once from their effective date. Keep future receipts out of historical totals and draft context. Review interval interest separately. | Invoice 001 shows ₹118,000 on 9 Dec and ₹98,000 on 10 Dec 2026 after a ₹20,000 receipt. Verify same-day, partial and full payments. Identify any pending accountant fixtures explicitly. |
| 07 · Record integrity | In `ReclaimProvider.tsx` and invoice entry, separate creation time from the reporting date, refresh India time across midnight, preserve overrides, prevent duplicate payment IDs and record corrections. Preview CSV rows, resolve buyer identity and confirm batches explicitly. | Replay a payment, correct it and reconstruct the original. Test midnight rollover, a fixed historical view, ambiguous buyer names and duplicate imports. Unconfirmed rows cannot affect demands. |
| 08 · Engineering checks | Configure compatible ESLint tooling, evaluate dependency fixes in small batches and automate the baseline checks. | Compare results with 01, document residual findings and rerun both channel workflows. |

## Phases 2–6 · Build on verified records

| Phase and V1 scope | Implementation order | Acceptance evidence |
|---|---|---|
| **2 · Private workspaces** · F001–F006, F016–F018, F133–F141, F151–F153 | **09** Verify ownership on the server and at the database. Separate expiring judge sessions from private data. **10** Add private evidence storage, per-owner settings, visible save failures, usage limits and account deletion. | Two synthetic owners cannot read each other’s rows or files. Judge reset preserves private data. Test session expiry, failed writes, usage caps and deletion in isolated accounts. |
| **3 · Evidence and history** · F019–F026, F041–F055, F108–F115, F142–F145, F149, F155 | **11** Store immutable case events and source links. **12** Preserve original documents and field quotes, support manual entry, review, hold, rejection and correction. Distinguish missing evidence from conflicting evidence. | Reconstruct a prior view after a correction. Retain the original quote. Exclude unconfirmed, rejected and superseded facts from current demands. |
| **4 · Replies and promises** · F056–F097, F142–F143, F154 | **13** Extract suggestions from a pasted reply with quoted evidence. **14** Confirm commitments and reconcile against recorded receipts. **15** Use verified history in ranking, explanations and manual drafts. | A claimed payment never reduces principal. Test partial fulfilment, expiry and correction. Withhold reliability below three resolved promises. No automatic sending. |
| **5 · Complaint and review tools** · F098–F132, F148 | **16** Assemble a source-linked chronology, gaps and file completeness. **17** Export a versioned accountant’s pack. **18** Compare the same engine with and without confirmed history, including losses, limits and stored fallback results. | Block unsupported claims. Reproduce balances from the export. Explain the completeness denominator. Show measured results only. No automated filing or predictions of success. |
| **6 · Experience and release** · F007–F018, F140 and all V1 requirements | **19** Add a restartable tour, sample or empty start, checklist, provenance labels, accessible mobile layouts and clear error states. **20** Review all 155 requirements against evidence. | Complete both onboarding paths, keyboard and mobile journeys, isolation checks and synthetic end-to-end flows. Record pass, fail, blocked or unverified for every requirement. |

## Architecture and migration

Keep Next.js, TypeScript, the independent calculation engine, Firebase Auth and deterministic fallback templates. Extract one responsibility at a time. Keep model calls, storage and React outside `src/engine/`.

- **Identity and data** — Introduce repositories for workspaces, authorised members, profiles, buyers, invoices, payments and settings. The current [browser store](../src/lib/store.ts) shares one key. Never automatically assign its contents to a signed-in account. Offer a reviewed import with reconciliation before switching storage.
- **Evidence** — Give documents, case events, draft versions and usage records stable IDs. Link corrections to the records they supersede. Preserve both event creation time and business-effective date.
- **Presentation** — Extract draft review, invoice review and buyer timeline components as their workflows change. Avoid a repository-wide file move.

## Verification and handoff

For each defect, reproduce it, write a failing regression test, make the smallest coherent change and rerun the targeted test. If it already passes, investigate the discrepancy. Use the clean baseline and release commands below as appropriate.

```sh
npm ci --ignore-scripts
npm test
npm run typecheck
npm run lint
npm audit --json
npm run build
```

After a successful build, run `npm run start -- --hostname 127.0.0.1` in an isolated environment. Use a fresh browser profile and synthetic fixtures. Inspect handoff links without sending. Record the date, commit, feature IDs, commands, results, remaining risks and next action in [PROJECT_STATE.md](PROJECT_STATE.md) after authorised implementation. Keep historical results dated.
