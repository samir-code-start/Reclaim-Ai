# Release evidence · 31 December 2026

## Event check

[Hack2skill’s Irys Prove & Build listing](https://hack2skill.com/event/irys_hackathon/?trk=organization_guest_main-feed-card-text) lists 1 January 2027 as the last registration date. Challenge 02 allows original work. Suggested repositories are optional and other AI tools are allowed. The public page invites comparison with Irys. A separate usage requirement, submission cutoff and time zone, form fields, repository visibility, required URLs and video limits remain unconfirmed. Check the participant portal before submission.

## Online findings

All sources accessed 31 December 2026. Product pages and community threads are snapshots at access. No interviews were conducted.

| Evidence and period | Limitations | Decision |
| --- | --- | --- |
| [Ministry of MSME via PIB](https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2352290&lang=1&reg=3) reports 10.26 crore Udyam and Udyam Assist registrations by 30 November 2026. | Includes businesses outside our audience. | Focus first on small B2B component suppliers who already maintain an invoice list. |
| [PIB, June 2026, page 4](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/jun/doc2026626903401.pdf#page=4) reports 256,892 cumulative Samadhaan applications. | Applications can repeat and do not measure all late payments. | Make original evidence and corrections visible before escalation. |

A planning scenario for an initial channel is 10 accountant practices × 20 supplier clients × 25% with recurring overdue invoices = 50 potential users, assuming distinct clients. These are untested assumptions. No practices or customers are signed up through this exercise.

| Product documentation | Overdue and receipts | Evidence and replies | Reminders |
| --- | --- | --- | --- |
| [Zoho Books](https://www.zoho.com/us/books/help/settings/reminders.html) | Due dates and [payment recording](https://www.zoho.com/in/books/help/payments-received/basic-functions.html) | [Portal comments](https://www.zoho.com/in/books/help/customer-portal/). Promise reconciliation unknown. | Email reminders |
| [TallyPrime](https://help.tallysolutions.com/manage-receivables-outstanding-tally-2/) | Bill ageing and settlement | Transaction details. Reply handling unknown. | Outstanding statements and reminders |
| [Chaser](https://help.chaserhq.com/send-manual-email-chases-using-chase-now) | Scheduled and manual chasing. Partial allocation unknown. | [Notes and tasks](https://help.chaserhq.com/set-reminders-in-notes). Exact quote review unknown. | Multi-channel follow-up |

Unknown means the cited pages did not establish that behaviour. Our demonstration pairs an invoice-level exclusion with a reviewed promise and an approval that expires on a new receipt.

Three anecdotal signals from public discussions, without personal details or a claim of representativeness:

- [Delayed cash inflow](https://www.reddit.com/r/smallbusiness/comments/1yvkksh/) can push back a supplier’s own payments. Show today’s priority first.
- [A client going silent](https://www.reddit.com/r/smallbusinessuk/comments/1ycnlz9/) makes the next step unclear. Keep a dated history.
- [Discomfort asking for payment](https://www.reddit.com/r/SideProject/comments/1yrzrna/) affects tone. Leave the final message with the supplier.

## Technical evidence

A credential-free source copy installed 597 packages from the lockfile. Vitest passed 173 tests across 26 files with one accountant fixture skipped. The local synthetic batch took 382 ms including checks, with 72/72 fields matching, 5 expected abstentions and zero unsupported fields across 18 fixtures. No model calls. TypeScript and lint passed. This does not establish live model performance.

The production build passed. The original six Edge checks passed on loopback. A follow-up verified registration, login, sign-out, session expiry and account switching with simulated Firebase responses. Two temporary Firebase accounts also passed live login and empty workspace reads. The app denied cross-account requests. Both identities were removed. Populated database tests ran locally only. The release journey checked 14 distinct link targets across the landing page, dashboard and Crestline case. It exercised 360, 767, 768 and 1440 CSS pixels in light and dark themes, system preference changes, keyboard focus return, a 200% CSS zoom stress case, long names, large balances, print colour scheme, reader failure and an offline review on an already loaded page. The light Try Demo button measured 5.63:1 contrast. This is a spot check, not a full accessibility audit. The demo made no external or private API requests during the walkthrough.

The [captioned walkthrough](Reclaim.webm) uses eight screens from the synthetic build. The [dashboard](media/02-dashboard.png), [evidence](media/04-evidence.png) and [updated message](media/08-updated.png) are available separately. No hosted deployment has been tested.

## Distribution drafts

**LinkedIn** — A buyer owes ₹82,600. How much should the supplier ask for today? In our synthetic Reclaim case, only ₹61,360 is overdue. Try the Crestline example, check both invoices and see how a partial receipt changes the draft. Which evidence would you want to see before sending?

**Community post** — We built an open-source receivables prototype for small suppliers. Try recording a promise followed by a smaller receipt. Does the distinction between promised and received feel clear? Please use the synthetic examples and keep real invoices private.

**Launch evidence** — Unpublished. Visits, demo starts, completed reviews, responses and adoption are not measured. Attach the approved public website, repository and video links before posting. Internal browser checks do not count as traction.
