# Reclaim • Synthetic demo kit

**Set the reporting date to 22 December 2026.** Use an isolated browser profile with no customer data. Do not send messages, follow outbound links or file anything. The dates below are fixed examples of the current engine conventions.

[12 main invoices](invoices-preview.png) · [9 review cases](review-preview.png) · [7 supporting documents](evidence-preview.png) · [11 buyer messages](replies-preview.png)

## Three-minute walkthrough

1. Start a fresh judge workspace, load samples once and set the date in Settings. The built-in seed includes eight buyers, twelve invoices and two receipts. Avoid importing the CSV into that same workspace.
2. Open Crestline. Compare [006](invoices/demo-06-rcl-006.png) with [012](invoices/demo-12-rcl-012.png). ₹82,600 is open. Only ₹61,360 was overdue on 22 December. Show the [goods receipt](evidence/GRN-006.png) and the [separate order for 012](evidence/PO-012.png).
3. Open Aarav. Compare [001](invoices/demo-01-rcl-001.png) with its [₹20,000 receipt](evidence/PARTIAL-DEMO-001.png). The remaining principal on this invoice is ₹98,000. Two other invoices remain open.
4. Compare ForgeWorks (gentle), BluePeak (firm), Horizon (final), Aarav (pre-complaint) and Eastern (monitor only). Deccan 007 lacks acceptance proof. GreenRoute 010 has a 36-day written term.
5. For a separate upload demo, start empty and choose [009](invoices/demo-09-rcl-009.png). If extraction is unavailable, enter the visible fields manually and review before confirming. Use [INVABC](review/INVABC.png) to demonstrate approval checks in isolation.

**Known demo limits.** T08, T13, T14 and T21 remain open. Do not represent a generated demand, historical balance or unlocked handoff as verified. The sample picker offers the 12 main PNGs. Additional review images are manual uploads. Replies and evidence are staged for future workflows. A buyer’s statement alone never records a receipt.

## Case index

| Test | Inputs and expected check |
|---|---|
| T01–T03 | Use isolated synthetic accounts A and B and a fresh judge profile. Check empty start, load, restart, exit and reset independently. Authentication and isolation need live tests. |
| T04–T05 | Upload a main PNG or an [archived PDF](../archive/e88ce8c/sample-invoices/demo-06-rcl-006.pdf). Use HOLD-01 for hold and rejection, BLOCK-01 for missing days. Compare exact quotes in [invoices.json](invoices.json). |
| T06–T07 | [Review cases](review.json) cover a 60-day term, due today, missing dates, paise precision and a financial-year boundary. Compare 006 without written terms and 007 without acceptance. Accountant-reviewed interest figures remain pending. |
| T08 | Compare 001 on 9 and 10 December, expecting ₹118,000 then ₹98,000. Match PAID-01 with FULL-01, then replay the same receipt to check duplicate protection. |
| T09–T10 | Retain the original CONFLICT-01 beside GRN-ALT. Compare all five stages and the Crestline split. |
| T11–T12 | Paste [reply text](replies/) individually using dates in [replies.json](replies.json). Compare 01 with receipt 001, 02 with 004, 03 expired, 04 pending, 05 dispute, 06 excuse, 07 unsupported claim, 08 ambiguous, 09 conflicting. Use 01, 10 and 11 together for three Aarav commitments. Confirm each separately. Use no reply for a silence control. |
| T13–T14 | Check both channels for 006 only. Separately review INVABC then apply AFTER-REVIEW. Both links should require fresh approval. |
| T15–T17 | Link 006 to GRN-006. Withhold the order for 007. Compare [supporting records](evidence.json) with message 09 and GRN-ALT with CONFLICT-01. Export date, rate, inputs, policy and source IDs for review. |
| T18 | Replay identical invoices with and without confirmed reply history. Record actual outcomes, including regressions. No measured results are bundled. |
| T19–T22 | Change the reporting date and supplier settings, check evidence quotes, preserve 009 exactly, reject an altered date and unsupported amount, then test fallback and quotas with mock responses. |

## Import and verification

- [All invoices](imports/all.csv) and [six delayed buyers](imports/six-buyers.csv) are alternative invoice-only imports. The compact selection omits Eastern and GreenRoute. Record receipts separately. [Exceptions](imports/exceptions.csv) contains one valid row, a duplicate, an impossible date and a negative amount.
- Files in this kit use integer paise and ISO dates. Match by invoice number. Review cases are independent scenarios. Do not merge every file into a single ledger.
- From the repository root run `node samples/v1/verify.mjs` with Node 24. It checks seed alignment, main image copies, PNG headers, CSV parsing, stages and the Crestline split. Live extraction, UI behaviour, account isolation and financial policy require separate checks.
- The [original seed snapshot](../archive/e88ce8c/sample-seed.ts.txt) and its 12 PDFs are preserved outside the public directory. Previously saved browser records can still reference the old PDF names. Use a fresh isolated profile.
