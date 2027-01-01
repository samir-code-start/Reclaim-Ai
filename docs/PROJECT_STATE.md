# Reclaim AI — current project state

## About & data · 1 Jan 2027 · e88ce8c + working tree

- F107. Redesigned the About page in both themes. The workflow, privacy explanation and six unverified assumptions are separate sections. Calculation details expand by keyboard or click. The rate example is labelled as a default. No backend, engine or account changes.
- Passed `uv run --offline --no-project --with playwright python tests/manual/visual_review.py 3001` and `uv run --offline --no-project --with playwright python tests/manual/account_entry.py 3251`. Inspected demo and simulated personal pages at 320, 768, 1280 and 1366 px. Checked public navigation and keyboard expansion with the simulated profile via `uv run --offline --no-project --with playwright python - 3251`.
- `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd test` passed (224 tests, one existing accountant skip). Live accounts and production build were not tested. Accountant verification remains open.

## Account switch · 1 Jan 2027 · e88ce8c + working tree

- F001–F002. Replaced the dark-mode white-on-white selection on /login and the separate homepage underline with one sliding control. Indigo in dark mode, green in light mode, no animation with reduced motion. Authentication handlers unchanged.
- Passed `uv run --offline --no-project --with playwright python tests/manual/account_entry.py 3251` using simulated accounts, including both switches at 320 px. Inspected fresh Edge captures of both selections at 320 and 1280 px. `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd test` passed (224 passed, one existing skip). Live authentication and production build not exercised.

## Shared workspace navigation · 1 Jan 2027 · e88ce8c + working tree

- F056–F057. Added a collapsible desktop sidebar, grouped mobile navigation, buyer-case highlighting, search and account controls, and demo or personal save status. The light theme shares the homepage green for primary actions with mint accents. Dark mode keeps indigo. Fixed a scroll jump during theme selection. Presentation only.
- Passed `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` (224 passed, one existing accountant skip). Passed `uv run --offline --no-project --with playwright python tests/manual/theme_picker.py 3001 .cache/theme` and `uv run --offline --no-project --with playwright python tests/manual/visual_review.py 3001` for keyboard, scroll, search, sidebar, mobile drawer and contrast.
- Ran `tests/manual/account_entry.py` with screenshot capture using `uv run --offline --no-project --with playwright python - 3251` in an isolated synthetic workspace. Registration, private dashboard, demo return, sign-out and expiry passed. Checked widths 320, 768 and 1280 px. Live accounts and production deployment were outside this pass.

## Appearance picker · 1 Jan 2027 · e88ce8c + working tree

- Shared homepage and workspace header (F001, F056). Light, Dark and System show sun, moon and monitor icons with a check on the active preference. Uses the existing browser preference and system colour scheme. No backend changes.
- `uv run --offline --no-project --with playwright python tests/manual/theme_picker.py 3001 .cache/theme` and `uv run --offline --no-project --with playwright python tests/manual/visual_review.py 3001` passed in Edge. Covered 320 px and desktop picker visibility, keyboard dismissal, device preference changes, reload and demo navigation. `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` passed with 224 tests and one existing skip. Live accounts and physical phones were not tested in this pass.

## Visual review · 1 Jan 2027 · fix/hackathon-backend · e88ce8c + working tree

- F056–F057, F063–F064 and account navigation. Fixed mobile buyer ordering, dashboard actions, signed-in header overflow at 320 px, drawer record visibility, sample invoice alignment and low contrast including the 43B(h) score. Presentation only. No backend or engine changes.
- `uv run --offline --no-project --with playwright python tests/manual/visual_review.py 3001` reproduced the issues and passed after fixes. Checked dashboard, buyer, settings, sample invoices and About text in both themes. Ran `tests/manual/account_entry.py` with additional screenshot capture via `uv run --offline --no-project --with playwright python - 3251`. Synthetic sign-in flow passed at 320, 360 and 1280 px with no horizontal overflow.
- `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd test` passed (224 tests, one existing accountant skip). No live account or production build used. Recheck on physical phones before release.

## Buyer quick view · 1 Jan 2027 · fix/hackathon-backend · e88ce8c + working tree

- F056–F057, F063–F064. Updated the shared dashboard drawer for signed-in and demo users. It separates overdue from total open, expands priority factors, switches between invoices and receipts, and keeps the case link visible. No backend or calculation changes.
- `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` passed (224 tests, one existing accountant skip). `uv run --offline --no-project --with playwright python tests/manual/account_entry.py 3251` passed with synthetic authentication. Ran the drawer portion of `tests/manual/phase_b.py` via `uv run --offline --no-project --with playwright python - 3001` at 1440, 768, 767 and 360 px. Both themes, score expansion, switching records, balances, Escape and focus restoration passed. Live accounts and the full release build were not exercised for this UI change.

## Welcome page and returning sessions · 1 Jan 2027 · fix/hackathon-backend · e88ce8c + working tree

- F001–F005, A2–A3/B1. The responsive home page now includes sign-in, registration, Try Demo and a three-step guide in both themes. Successful authentication and restored verified sessions go directly to the existing dashboard. Signing out or losing the session requires authentication again. Local-only mode retains dashboard access.
- `npm.cmd test` passed 224 tests with one accountant fixture skipped. `npm.cmd run typecheck`, `npm.cmd run lint` and an isolated `npm.cmd run build -- --webpack` passed.
- Ran `uv run --offline --no-project --with playwright python tests/manual/<script> <target>` with `account_entry.py 3251`, `hosted_entry.py 3252`, `phase_f.py 3252` and `demo_isolation_b5.py http://127.0.0.1:3252`. All passed, including dashboard re-entry, demo exit, mobile themes, keyboard navigation and zero external demo requests. The account test passed with a longer wait for session restoration.
- Authentication was simulated. Before release, verify a returning session with a designated live test account.

## Phase 1 audit remediation · 31 Dec 2026 · fix/hackathon-backend · e88ce8c + working tree

B0–B5, F001–F006, F042–F055, F142–F155. This entry supersedes earlier counts and pending UI integration notes.

- AUD-001 — Untracked the private contact card with git rm --cached and confirmed the disk copy remains. Original Git history still contains private material. Do not publish that history. Added archive exclusions and a history-free allowlist export. Ran `node scripts/export-source.mjs`, compared file hashes and checked 174 ZIP entries with no restricted paths. Review media before publication.
- AUD-002/005/006/010 — Online reply JSON and access-denial handling, PAN and grouped number filtering, OCR date and total labels, busy response and worker diagnostics, supported reader choices, accurate copy, source links and memoized buyer summaries. Moved the backend plan to docs. Removed unused legacy helpers.
- AUD-003 — All three AI routes use a shared Redis daily reservation in production. Configure server-only UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN before enabling hosted AI. Without a working store production blocks online calls. Local development can use memory. Checked concurrent caps in a local Redis Lua simulation and mocked REST across module reloads. No external Redis configured or verified.
- AUD-004/007/008 — Preserved timeline IDs, added timestamp/sequence/ID pagination and bounded workspace streams. Reject conflicting cookie request origins and fetch metadata. Private browser regression exposed a late-stage fallback mismatch after reversal. Aligned default and selected wording without relaxing draft verification.
- AUD-009 — Next 16.5.3, Zod 4.6.7, PostCSS 8.5.35, Vitest 5.1.2 and Vite 8.4.6. Nine npm findings before, zero after. Vite warns about future native config loading. npm warns about ESLint 9 support and node-domexception.

Verification on synthetic fixtures and a credential-free source export

- `npm.cmd ci --ignore-scripts --prefer-offline --no-fund --no-audit`, `npm.cmd test` (35 files, 224 passed, one unverified CA skip), `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd audit`, `npm.cmd run build -- --webpack` passed. Earlier isolated `npm.cmd run build` passed with Turbopack before the final template fix.
- `RECLAIM_WEB=1` with `npm.cmd run start -- --hostname 127.0.0.1 --port 3243`. Ran `uv run --offline --no-project --with playwright python tests/manual/<script and arguments>` for `hosted_entry.py 3243`, `demo_isolation_b5.py http://127.0.0.1:3243` and `phase_f.py 3243`. All passed including 14 links, themes, print, loaded-page offline review and no observed private or external demo calls. No full offline cold start claim.
- `node tests/manual/workspace_fixture.mjs` in a disposable checkout and `private_workspace.py 3242` passed with PGlite, simulated identity and intercepted reply responses (JSON, 200 and 403), two tabs, retry, conflicts, reversal, draft and account isolation. Restarted development with `npm.cmd run dev -- --webpack --hostname 127.0.0.1 --port 3001` after stale server errors. Login and dashboard HTTP 200.
- Next verify hosted Redis and the populated Firebase/Supabase matrix in disposable services, then rehearse history migration and recovery. No live DB writes, deployment, Git history rewrite or publication. Live Gemini was not rerun in this phase.

## Quick handoff · 31 Dec 2026 · e88ce8c + uncommitted changes

Read this section first. Preserve local edits. Follow HACKATHON_DEVELOPMENT_PLAN.md with the owner's updated scope below.

`2026-12-31 | B5 (partial — local + live Gemini verified) | fix/hackathon-backend (e88ce8c+wt) | Live Gemini smoke matrix (6/6 gemini-3.5-flash-lite, 0 fallbacks: image extract 2124ms, PDF extract 1606ms, memory draft choice 771ms -> promise_followup, reply w/ "invoice 006" 1255ms, vague Friday -> date:null 721ms, prompt injection ignored 1037ms); Playwright demo_isolation_b5.py PASS (0 Firebase/Supabase/Gemini/external/private calls inside Try Demo, T13/T14, BuyerMemory, Activity timeline, Reset/Exit, 0 "Judge Demo"); 360/768/1440px responsive overflow=False; 401 fail-closed probes on /api/{workspace,invoices/extract,drafts/email,replies/analyze} | 11/11 focused files (58/58 passed incl. T08/T13/T14/T21 & PGlite 3-workspace backfill/rollback), prior full suite 34/34 (215 passed, 1 CA skipped) + typecheck/lint/build 0 | Disposable live Firebase+Supabase populated two-account matrix & backup/restore still pending disposable project access; active Supabase kept strictly read-only | Next: B5 live cloud OR B6`
`2026-12-31 | B4.2 | fix/hackathon-backend (e88ce8c+wt) | Pure src/engine/memory.ts (buildBuyerMemory: settled delay stats, promiseReport metrics, prior markedSent follow-ups, disputes, payment claim check, neutral Insufficient history, sourceRefs[]), PII-free DraftMemorySignals on draft-context/schemas/email route, grounded promise_followup & dispute_check templates, BuyerMemoryCard on /buyer/[id] + concise memory signal on /dashboard, synthetic before/after comparison fixture | 34/34 files (215 passed, 1 CA skipped), typecheck 0, lint 0, build 0 (18 routes) | Live Gemini B5 verification & owner wording review pending | Next: B5`
`2026-12-31 | B4.1 | fix/hackathon-backend (e88ce8c+wt) | Pure src/engine/history.ts (28 lifecycle kinds, supersession cycle/cross-buyer checks, IST businessDate vs recordedAt diff & reconciliation), additive migration 202701010001_personal_history_events.sql (RLS, append-only grants, SECURITY INVOKER atomic reclaim_save_with_history RPC, idempotent reclaim_backfill_baseline_history RPC, zero changes to reclaim_workspaces), HistoryEventSchema, RECLAIM_HISTORY=1 opt-in RPC & paginated readHistory in workspace-server/api, archiveBuyer/restoreBuyer/archiveInvoice/restoreInvoice + event emission in ReclaimProvider, BuyerTimeline UI + archived restore on buyer/dashboard | 33/33 files (211 passed, 1 CA skipped — PGlite atomic rollback, idempotency, RLS, 3-workspace backfill & rollback drill), typecheck 0, lint 0, build 0 (18 routes verified after stopping 2 stale dev servers) | Additive migration kept PGlite-only; active Supabase untouched | Next: B4.2`
`2026-12-31 | B4 | fix/hackathon-backend (e88ce8c+wt) | Wired /api/invoices/extract (explicit user consent, image+PDF, local OCR fallback) & /api/drafts/email (draft-client.ts blocks 401/403/409/stale with zero fallback), kept Try Demo 100% local/offline, direct paise schema validation, buyer provenance=confirmed on Confirm, CSV hold-for-review toggle | 31/31 files (199 passed, 1 CA skipped — principal.test.ts mock fixed), typecheck 0, lint 0, build 0 (18 routes) | Live Gemini upload/draft & Playwright network-intercept test pending B5 | Next: B4.1`
`2026-12-31 | B3 | fix/hackathon-backend (e88ce8c+wt) | gemini-3.5-flash-lite task routing + splitDeadline, shared AiUsageLimiter across all 3 AI routes, principalRaw TS paise parsing, reply invoice fix + GSTIN PII block, privacy-safe telemetry, rbi/sample-invoices fixes | 47/47 AI/API tests (8 files), typecheck 0, lint 0, build 0 (18 routes) | In-memory limiter per-instance (swap before multi-replica prod); live Gemini smoke test pending B5 | Next: B4`
`2026-12-31 | B2 | fix/hackathon-backend (e88ce8c+wt) | Explicit nodejs runtime, isConfiguredValue Supabase check, 413 SNAPSHOT_TOO_LARGE & 503 MALFORMED_SNAPSHOT/INVALID_STORAGE_MODE, _operation strip on authorizedSnapshot, honest storage/delete copy, 3-live-workspace protection & additive migration runbook | 27/27 workspace/ledger tests (5 files), typecheck 0, lint 0, build 0 (18 routes) | Active Supabase kept read-only; live populated verification pending B5 | Next: B3`
`2026-12-31 | B1 | fix/hackathon-backend (e88ce8c+wt) | Placeholder env check, Firebase project match, fail-closed role claim sync, scoped vs global sign-out, unconditional Try Demo (no Judge Demo label), AuthCard contrast fix | 25/25 auth tests (4 files), typecheck 0, lint 0, build 0 (18 routes) | Live Firebase sign-out-everywhere & network-intercept demo test pending B5 | Next: B2`
`2026-12-31 | B0 | e88ce8c+wt on fix/hackathon-backend | External backup (245/245 SHA-256 verified) + baseline lock | npm test 175 passed/1 skipped (27 files), typecheck 0, lint 0, build 0 (18 pages), audit 9 (4 mod/2 high/3 crit) | Fulminare.vcf & dump/local-*.pdf in Git history; origin/main diverged (ahead 24, behind 1) | Next: B1`

- Firebase email/password → one private dashboard per user. No sharing. Try Demo stays synthetic and login-free. Sending stays manual.
- Live Supabase read-only SQL confirmed 3 workspace rows, RLS enabled, one policy and no public reclaim_ledger(text,jsonb) function. Personal mode stores the latest snapshot only (4 MiB). Archive and reversal history can be lost.
- Last full run passed 175 tests, typecheck, lint and build. One accountant fixture skipped. Later focused run passed 61 tests. Local restore and promise updates passed across 8 synthetic buyers.

Next work in order

1. Keep live access read-only. Verify populated isolation, save, reload and recovery in a disposable database. Preserve history before enabling permanent archives. Ledger migration revokes current table access.
2. Connect signed-in uploads and drafts to existing AI routes. Gemini Flash Lite read image and PDF samples and passed email selection. Default email timed out twice. Keep local OCR, templates, manual review and overdue-only amounts.
3. Use confirmed buyer history in recommendations. Today promise tracking is rule-based and AI reads one reply at a time.
4. Recheck the final revision, hosted preview and submission links. Deployment and publication require approval.

## Personal dashboards · 31 Dec 2026 · e88ce8c working tree

A2–A3, E1/E3/E5, F2–F4 · F001–F006, F142–F155. Supersedes the tester restriction and shared workspace design below. Firebase email/password users now open their own dashboard. Workspace selection, invitations and member actions are removed. The server checks the session, password provider, authenticated token and requested owner. Account changes clear the previous view. Try Demo remains synthetic and login-free.

- Default personal storage uses the existing Supabase owner row, latest snapshot only (4 MiB), revision checks and retry recognition. The optional ledger requires the new personal RPC migration on already migrated installations. No schema, grants or deployments changed on the connected project.
- Live check with `node .cache/owner-check.cjs` (temporary local harness). Cleanup preflight returned HTTP 403 before account creation. Used read-only storage checks with two temporary Firebase identities instead. Both signed in twice via password, established sessions and read empty workspaces through localhost:3001. Both directions denied foreign read/save, sharing and mismatched bearer tokens. Direct foreign queries returned no rows on empty accounts. Both identities were deleted and verified absent. No live business records were written. Existing accounts were untouched.
- Credential-free copy ran `npm.cmd test -- tests/personal-storage.test.ts tests/workspace-api.test.ts` (8 passed), `npm.cmd test` (175 passed, one existing accountant skip across 27 files), `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run build` (passed). PGlite applied the owner table migration and tested populated accounts with identical business IDs. API tests covered insert, update, retry and stale revision.
- Browser checks passed using `uv run --offline --no-project --with playwright python tests/manual/<script and arguments>` with `account_entry.py 3220`, `private_workspace.py 3222`, `hosted_entry.py 3221` and `phase_f.py 3221`. Simulated Firebase, disposable ledger and production demo checks ran separately. Test servers stopped. Local /login returned HTTP 200 on port 3001.
- Next verify live insert, update, populated isolation and retrieval after sign-in on a disposable Firebase-linked Supabase project with confirmed cleanup rights. No hosted deployment verified.

## Account login and release verification · 31 Dec 2026 · e88ce8c working tree

A2–A3, E1/E3/E5, F2–F4 · F001–F006, F142–F155. Restored Firebase email registration and login at the owner's request. An empty RECLAIM_TEST_UIDS list previously denied every session, reproduced by two failing tests. Password accounts now receive a verified account cookie. Only listed testers can use private ledger and model routes, with existing membership checks. Ordinary accounts can view their account ID, open Try Demo and sign out. Anonymous sessions remain denied. Private onboarding stays closed. This supersedes the Phase E restriction on creating accounts.

- Recheck the cookie after sign-in and refresh stale role tokens without overwriting existing roles. Demo round trips preserve the account. Standard Next output is the default for npm start. RECLAIM_STANDALONE=1 retains optional standalone builds.
- Isolated copies without live credentials. Ran `npm.cmd test -- tests/judge-auth.test.ts` (two failures before, six passes after), `npm.cmd ci --ignore-scripts --offline --no-audit --no-fund`, `npm.cmd test` (173 passed across 26 files, one existing accountant skip), `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run build` (18 pages). Default production start passed without the standalone warning.
- Ran `uv run --offline --no-project --with playwright python tests/manual/<script and arguments>`. All seven passed. `account_entry.py 3220` exercised simulated Firebase registration, password login, two profiles, tabs, expiry, sign-out and demo return on a synthetic Firebase development build. Adjusted navigation timeouts for cold compilation and updated the stale account mock. `private_workspace.py 3222` ran against the disposable workspace_fixture.mjs PGlite app. Production checks used `npm.cmd run start -- --hostname 127.0.0.1 --port 3221` with RECLAIM_WEB=1 for `hosted_entry.py 3221` and `phase_f.py 3221`, plus port 3223 in local mode for `local_entry.py 3223`, `phase_c.py 3223` and `phase_d.py 3223`.
- Configured localhost port 3001 returned HTTP 200 for the session configuration, Firebase client configuration returned 200, project IDs matched, and Edge verified both form modes. No real account or password was used. Reclaim-login.zip includes 151 files, verified application bytes and ZIP integrity. SHA-256 7ac9c571d083219d4e3e7ac0b0df43f0dd25d0dfc112a4924dbf15ebde4e18eb.

Remaining · Verify a real account session and isolated live ledger on two devices, live reader accuracy, accountant review, retention decisions, final submission requirements and hosted release. No live migrations, credentials, Git history, publishing or deployments changed.

## Hackathon Phase F · 31 Dec 2026 · e88ce8c working tree

F1–F4 · F003–F006, F011–F015, F082–F097, F142–F155 (release journey only). Local release candidate prepared. Public release and event submission remain open.

- F1 · Hack2skill lists registration through 1 Jan 2027 and allows other AI tools and optional repositories. The submission deadline and time zone, form fields, required URLs, repository visibility, video restrictions and separate Irys requirements need participant portal confirmation. See [evidence](../submission/EVIDENCE.md).
- F2 · Local main was 24 ahead, one behind the cached origin/main. Reviewed the remote-only README update 9dedc17 and incorporated the challenge framing while correcting unsupported feature claims. No merge, push or history rewrite. The branch still diverges. History contains 16 PDFs under dump. A pattern check using git log --all -G found no matches for the tested key signatures. This is not exhaustive historical clearance. Keep existing history out of publication pending review. An ignored service account file and local environment were excluded.
- F3 · Added a synthetic dashboard shortcut to reproduce Crestline on 22 Dec 2026, light print overrides and wrapping for long content. Updated the legacy judge-disabled script to verify public demo continuity. Checked 14 distinct link destinations on landing, dashboard and buyer case, system preference, light and dark at 360/767/768/1440, keyboard focus, CSS zoom, large amounts, light print scheme, storage failure, fallback and offline review. No external or private requests during the walkthrough. Light Try Demo contrast 5.63:1. Remaining checks include an approved hosted URL, exhaustive link and contrast review, and deployed logs/analytics.
- F4 · [Product explanation](../submission/PRODUCT.md), eight synthetic screenshots, captioned [video](../submission/Reclaim.webm), README architecture, setup and contribution guide, research and launch copy prepared. Acquisition metrics unmeasured. No live accounts, public posts or uploads.

### Reproduction

Two isolated source copies without credentials, including the final candidate. Ran `npm.cmd ci --ignore-scripts --offline --no-audit --no-fund`, `npm.cmd run test` (171 passed, one existing accountant skip in 25 files), `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build` (18 pages). All commands passed. Used `npm.cmd run start -- --hostname 127.0.0.1 --port 3216` with RECLAIM_WEB=1 and JUDGE_ENTRY_ENABLED=false, and the same start command with port 3217 for local mode. Next emitted its standalone launcher warning. Hosted mode was simulated on loopback.

Passed `uv run --offline --no-project --with playwright python tests/manual/<script and arguments>` with each of the following:

```text
phase_f.py 3216 submission/media
hosted_entry.py 3216
judge_disabled.py 3216
phase_b.py 3217
phase_d.py 3217
judge_entry.py http://127.0.0.1:3217
```

The history-free Reclaim-source.zip contains 150 files. ZIP integrity, local Markdown targets, selected secret patterns and byte equality of packaged application files against the tested copy passed. SHA-256 `646afc7151dd25427bb4149a9e5a7c5ec01f065f0655a5ea48279838b8adb4bf`. Video playback verified at 1440 × 920. No submitted commit exists yet.

Next · Confirm the organiser form and agree on a clean publication destination. Obtain approval before deployment or publication, verify the hosted preview and reproduce from the final submitted revision. Retain the Phase E restrictions on private onboarding.

## Hackathon Phase E · 31 Dec 2026 · e88ce8c working tree

E1–E5 · F001–F006, F041–F055, F142–F155. Local rehearsal passed. Private onboarding remains closed.

- Signed-in users open the selected workspace through the authenticated ledger API. Earlier account-specific IndexedDB records stay separate, with no automatic upload or fallback. Local mode retains IndexedDB. Try Demo retains synthetic tab storage without sign-in.
- Private sessions require exact Firebase UIDs in the server-only comma-separated RECLAIM_TEST_UIDS list. Empty or absent means no private sessions. Public registration is hidden. The normal ledger still requires membership. No production configuration was changed.
- Shared shell, Settings and About & data explain storage, role and save status. Owners manage access, assigned staff edit and assigned CAs read. Changes of account or client remount the workspace and cancel outstanding reads. Comparison and explicit refresh protect unsaved edits. Retries reuse operation IDs, including reversals. Drafts and exports check current access and revision. Online reply review uses the selected client.
- SQL denies revoked access on the next request. Open screens recheck on focus and every 15 seconds while online. Background throttling or network loss can delay clearing visible content.

### Verification

Credential-free copy in `.cache/verify-e`. Two new tests reproduced unexpected session issuance before the fix. Passed `npm.cmd ci --ignore-scripts --offline --no-audit --no-fund`, `npm.cmd run test` (171 passed across 25 files, one existing accountant fixture skipped), `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run build`. Both migrations ran on disposable PGlite with synthetic legacy records. Invalid rows stayed on hold. Restoring a backup reproduced the complete snapshot, receipt allocation and case results on two fixed dates. Tests covered revoked membership, expiry, token mismatch, database outage, stale revisions and lost acknowledgements.

Browser checks passed using `uv run --offline --no-project --with playwright python tests/manual/<script and arguments>` from the repository root.

- `private_workspace.py 3197` against `node tests/manual/workspace_fixture.mjs` output in the isolated copy, with RECLAIM_WEB=1 and `node ../../node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3197` from the generated directory. The fixture replaces identity and HTTP storage boundaries with synthetic identities and PGlite. Checked second browser profile, owner, staff, CA, foreign account denial, delayed response, sign-out, history, search, draft reset, stale tabs, retry, receipt and reversal.
- `local_entry.py 3201`, `phase_d.py 3201` and `hosted_entry.py 3202` against `npm.cmd run start -- --hostname 127.0.0.1 --port 3201` and the same command on 3202 with RECLAIM_WEB=1. Local persistence, reply review, hosted entry, themes, demo separation and exit passed. Next warned about standalone output. The standalone launcher was not tested.

Next · Verify the full Firebase and Supabase path on a separate authorized test project and two physical devices. Agree retention, backup, recovery and erasure before onboarding. Independent accountant review remains open. Keep public access synthetic pending explicit cutover and deployment approval and post-release endpoint checks. No live migration, deployment or production data change occurred.

## Hackathon Phase D · 31 Dec 2026 · e88ce8c working tree

D1–D5 · F062, F065–F097, F123–F132, F142–F155 (reply review and promise tracking only).

- Buyer cases pair source words with editable suggestions, conflicting records and manual fallback. Confirm, reject or replace while preserving history. Try Demo uses fixed synthetic messages without login. Local review uses conservative English rules. Online analysis requires an authorized matching workspace revision and buyer.
- Promises create reminders. Payment claims require separate receipt evidence. Disputes are invoice-specific. The dashboard surfaces the next action. The reporting date is the business date, separate from event time.
- Only unique exact receipt matches qualify automatically. Partial or ambiguous matches require review. Late fulfillment counts as missed. Below three resolved promises, show “Not enough data” and preserve position. For equal overdue scores with sufficient history, lower kept fractions come first. Existing scoring weights stay intact.
- Fixed a regression where saving a first draft changed the empty facts representation and invalidated review.

### Verification

Isolated credential-free copy in `.cache/phase-d-final` · `npm.cmd ci --ignore-scripts --offline --no-audit --no-fund`, `npm.cmd test` (25 files, 169 passed, one existing accountant fixture skipped), `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run build` passed.
Local synthetic evaluation took 57.24 ms for the batch including checks. 18 local runs, 72/72 expected fields, five expected abstentions, zero unsupported facts, balance changes or automatic sends. Zero live calls. Mock API checks exercised authorization, limits, redaction, timeout and unsupported outputs. Controlled reader failure preserved input for manual review in the browser.

`npm.cmd run start -- --hostname 127.0.0.1 --port 3100` served the production build. All 11 browser scripts passed from the repository root using `uv run --offline --no-project --with playwright python tests/manual/<script and arguments>` with these substitutions:

```text
phase_d.py 3100
local_drafts.py 3100
phase_c.py 3100
financial_integrity.py 3100
document_preview.py
posting.py 3100
phase_b.py 3100
judge_entry.py http://127.0.0.1:3100
calculation_policy.py 3100
local_entry.py 3100
draft_review.py
```

Next · Phase E. Verify signed workspace synchronization and live reader accuracy, latency and fallback separately with authorized synthetic accounts. Usage counters are process-local and need shared enforcement before scaling across replicas. No deployment or live account changes.

## Hackathon Phase C · 31 Dec 2026 · e88ce8c working tree

C1–C4 · F019–F055, F082–F097, F108–F122 (invoice review, case evidence, draft scope and payment correction). Kept existing local, hosted and synthetic entry boundaries, dashboard, calculation policy, ranking weights, CSV review and manual sending.

- **Invoice review** — Desktop source and field panes, mobile Document/Fields switching, temporary image and browser PDF preview, zoom, local OCR text, source quotes and manual entry for unreadable images or PDFs. Saved records retain available source references, fingerprints and quotes. Files and full OCR text are not persisted. Users can reject suggestions, hold, correct or reject a held invoice and confirm. Corrections and rejections retain excluded originals in local review history. Held edits stay with their original buyer and recheck duplicates. Existing confirmed invoices are not silently rewritten.
- **Buyer case** — In-page navigation to Overview, Invoices, Payments, Follow-up and Case summary keeps the form mounted. Shows invoice-level status, recorded dates, missing terms, disputes, receipts and related message references. A verified entry means workspace confirmation, not independent verification. Corrected the misleading “Evidence complete” priority label when informational gaps remain. Scores are unchanged.
- **Follow-up** — The on-screen scope and Markdown statement explain exclusions using the same engine predicate as both principal-only drafts. The case displays channel, recipient, exact message, expired approvals and revised balances. Kept local templates, manual handoff and synthetic preview restrictions. Printed case includes the evidence summary and omits the composer.
- **Financial checks** — Crestline on 22 Dec 2026 showed ₹82,600 open, ₹61,360 overdue on 006 and ₹21,240 within terms on 012. Both messages excluded 012. A ₹1,000 receipt reduced the overdue principal to ₹60,360, expired review and regenerated both drafts. Duplicate and later receipts did not alter the balance. Invoice 001 showed ₹1,18,000 on 9 Dec and ₹98,000 on 10 Dec. Pending and rejected reply content stayed out of messages. A promise alone did not change principal.

**Verification** — Node 24.12.0, isolated copy without environment files, synthetic fixtures. Ran `npm.cmd ci --ignore-scripts --offline --no-audit --no-fund`. Baseline `npm.cmd test` passed 152 with one skip. `npm.cmd test -- tests/recovery-review.test.ts` reproduced the missing exclusion explanation and the overstatement of evidence completeness before fixes. Fixed an editor JSX delimiter and optional fingerprint type during development. Final `npm.cmd test` passed 156 in 23 files with one existing accountant fixture skipped. `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run build` passed.

Served with `npm.cmd run start -- --hostname 127.0.0.1 --port 3100`. All ten Edge scripts passed using `uv run --offline --no-project --with playwright python tests/manual/SCRIPT ARG` with the following arguments.

- `phase_c.py 3100`, `document_preview.py`, `financial_integrity.py 3100`, `posting.py 3100`, `calculation_policy.py 3100`
- `local_drafts.py 3100`, `draft_review.py`, `local_entry.py 3100`, `judge_entry.py http://127.0.0.1:3100`, `phase_b.py 3100`

**Limits and next step** — Browser checks covered local and demo modes. Native PDF display and zoom depend on viewer support. No live AI, cloud role checks, real messages or deployment. Next warns about next start with standalone output. Review history is browser-local and needs a storage compatibility check before the Phase E cutover. Phase D still owns reply reading, promise-driven reminders and reconciliation. The earlier cloud readiness blockers remain.

## Hackathon Phase B · 31 Dec 2026 · e88ce8c working tree

B1–B4 · F041–F043, F047–F049, F056–F064 and F133–F141 (presentation and navigation only). Existing financial policy, ranking factors, persistence, login and handoff rules remain in place. This work does not implement promise reliability or the later reply workflow.

- **B1** — The public page explains invoice review, prioritisation and manual follow-up. Its 22 Dec 2026 dashboard preview uses a fresh synthetic seed and the same computation and summary components as the workspace. Hosted Sign In, local Open Dashboard and one-click Try Demo remain available.
- **B2** — Added a 220px sidebar, 56px desktop toolbar, mobile navigation below 768px and Ctrl/Cmd+K search over the current workspace's computed buyers and invoices. Overview separates overdue principal, open balances, within terms, blocked and held amounts. Needs attention counts distinct buyers with overdue or blocked balances or unconfirmed invoices. Estimated interest, date, applied rate, assumptions, comparison, CSV and demo controls remain accessible.
- **B3** — Today's priorities preserves engine order when filtering. Buyer names still link to full cases. Quick view opens a 424px drawer (full screen on mobile) with score factors, next action, balance breakdown, dated invoice links, evidence gaps and recent receipts. Direct links target the invoice section or individual invoice.
- **B4** — Automated internal walkthrough from a fresh local landing page to Crestline's priority reason, amount and supporting invoice took 0.67 seconds. This is an automated navigation check, not independent user validation. On 22 Dec 2026 the drawer showed ₹61,360 overdue on 006, ₹21,240 within terms on 012 and ₹82,600 open. Verified 360, 767, 768 and 1440px, light and dark, keyboard access, focus/filter/scroll restoration, empty results, pending and failed storage, stale tabs, failed saves and isolation after demo exit and account change. An initial test used CSS :target after client navigation. Browser inspection confirmed the right section was visible, so the check now verifies the URL fragment, referenced invoice and viewport directly.

**Verification** — Disposable copies without live environment files, Node 24.12.0. `npm.cmd ci --ignore-scripts --offline --no-audit --no-fund`, `npm.cmd test` (baseline and final 152 passed, one existing accountant fixture skipped), `npm.cmd run lint`, `npm.cmd run typecheck` and `npm.cmd run build` passed. Normal and synthetic Firebase production builds passed. Used `npm.cmd run start -- --hostname 127.0.0.1 --port PORT` and `uv run --offline --no-project --with playwright python tests/manual/SCRIPT ARG`. All 11 Edge scripts passed.

| Build | Scripts and arguments |
|---|---|
| Local 3271 | `phase_b.py 3271`, `local_entry.py 3271`, `posting.py 3271`, `local_drafts.py 3271`, `financial_integrity.py 3271`, `calculation_policy.py 3271`, `judge_entry.py http://127.0.0.1:3271` |
| Local 3100 | `draft_review.py`, `document_preview.py` |
| RECLAIM_WEB=1, no credentials | `hosted_entry.py 3272` |
| Synthetic Firebase settings from Phase A | `account_entry.py 3273` with intercepted identity and session responses |

**Remaining** — Next warns about using next start with standalone output. No live Firebase, Supabase, deployment or external user validation in this phase. Phase A cloud blockers remain. Next is Phase C invoice review, evidence and guarded follow-ups.

## Hackathon Phase A · 31 Dec 2026 · e88ce8c working tree

A1–A4 · F001–F018, F142–F155 (entry, isolation and preservation only). This supersedes the local-only entry note below. Baseline `git status --short --branch` showed main ahead 24, behind 1, with 46 modified, 47 deleted and 52 untracked entries. Preserved existing work. No deployment, database write or traffic switch.

- **Entry and design.** Hosted visitors get Sign In and Try Demo. Credential-free local builds retain Open Dashboard, Try Demo and the /login redirect. Hid the unfinished Windows link. Added System, Light and Dark preferences, shared surface, type, control and focus styles, plus visible mode and browser/tab save status. Kept the original dashboard, financial logic and manual handoffs.
- **Sessions.** Only explicit email registration or login creates a server session. Restore checks the server cookie against Firebase identity. Recheck on focus, page restoration, visibility and every minute while visible. Clear the account view on mismatch or failed verification and abort superseded checks. Existing keyed workspaces keep records and approvals separate. Signed-in records remain browser-local by UID. Use trusted profiles and synthetic records until E.
- **Baseline and results.** Used a disposable copy without environment files on Node 24.12. Initial npm cache permissions prevented a complete install and OCR prebuild. Retried with cached dependencies using `npm.cmd ci --ignore-scripts --offline --no-audit --no-fund`. Baseline and final `npm.cmd test` passed 152 tests in 22 files with one existing accountant fixture skipped. `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run build` passed. Post-build lint initially scanned copied Tesseract code. Excluded only the two generated vendor scripts and verified lint again.
- **Browser reproduction.** Used `npm.cmd run start -- --hostname 127.0.0.1 --port PORT` and `uv run --offline --no-project --with playwright python tests/manual/SCRIPT ARG` in fresh Edge contexts. Next warns about running start with standalone output. Standalone packaging remains unverified.
  - Local 3263 — `local_entry.py 3263`, `local_drafts.py 3263`, `posting.py 3263` passed reload, stale tabs, local login redirect, failed-save blocking, retry and approval expiry. Scoped the posting test to the main form after the theme picker became the first select.
  - Demo — `judge_entry.py http://127.0.0.1:3263` passed synthetic reload, reset, sample review, exit and private API denial.
  - Hosted with RECLAIM_WEB=1 and no credentials — `hosted_entry.py 3261` reproduced the download link. `hosted_entry.py 3264` passed protected buyer redirect, unavailable sign-in, theme persistence, 360px layout and demo exit.
  - Synthetic Firebase build — set NEXT_PUBLIC_FIREBASE_ values API_KEY=synthetic-only, APP_ID=1:123:web:abc, PROJECT_ID=reclaim-test, AUTH_DOMAIN=reclaim.invalid, MESSAGING_SENDER_ID=123 before build. `account_entry.py 3262` reproduced silent session renewal. `account_entry.py 3265` passed registration, refresh, two accounts, two profiles, cross-tab sign-out, demo reset/exit, server UID mismatch and expiry. Firebase and session responses were intercepted. No live account verification.
- **A4 and remaining risk.** Reviewed standalone config, environment variable names, workspace API and both Supabase migrations. No separate active test target verified. Public OpenAPI GET returned 401. OPTIONS on the normal ledger endpoint returned 200, which cannot establish RPC availability or permissions. The historic isolated QA window expired. The ledger migration revokes legacy workspace access. Do not run against normal traffic. Phase E needs an authorised isolated database, live session and role checks, migration rehearsal and rollback. No deployed preview verified.
- **Next** — Phase B landing, navigation and Reclaim overview. Keep real customer access closed pending E.

## Local workspace and Try Demo · 31 Dec 2026

Working tree on `e88ce8c` · F001–F005, F155. The owner superseded account entry for this version. Sign-in and registration UI and middleware were removed. The old login link redirects to the dashboard and session creation returns 410. Cloud identity, roles and synchronisation are outside the active UI. No remote records were migrated or deleted.

The main workspace stores revisions in browser IndexedDB with stale-tab detection. Try Demo loads separate synthetic tab data. Reset and exit leave the main records intact. Image OCR and reviewed draft templates run locally. PDFs require manual entry. Offline use requires the installed local server. Hosted pages, live rate refresh and external communication need connectivity. Browser storage is profile and origin specific and can be cleared. No Vercel deployment was performed.

Isolated copy without environment files. `npm.cmd ci --ignore-scripts --prefer-offline --no-audit --no-fund`, `npm.cmd test` (149 passed, one existing accountant fixture skipped), `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run build` passed. Next warned about nested lockfiles. Served via `npm.cmd run start -- --hostname 127.0.0.1 --port 3215`. The new entry test failed on the previous UI. After correcting a hidden mobile selector the new build passed. Using `uv run --no-project --with playwright python tests/manual/local_entry.py 3215` and the same runner for local_drafts, posting, calculation_policy, financial_integrity, draft_review, document_preview and judge_entry (loopback URL or port adjusted), all eight browser checks passed. These covered local persistence, stale tabs, demo reset and exit, offline image reading, failed save retry and both draft approvals expiring after payment. Next verify storage and asset delivery on a separate authorised hosting preview. Earlier cloud checks below are historical.

## Live identity and isolated Supabase role verification · 31 Dec 2026 IST

Working tree on `e88ce8c` · F001–F005, F155 · roadmap §3. **Verified on the isolated live ledger only. Normal private workspace reads remain blocked.** The connected project already had records, the owner-only `public.reclaim_workspaces` table and its `own_workspace` RLS policy. It lacked `public.reclaim_ledger(text,jsonb)`. All four authenticated reads through the normal API returned HTTP 503 before the isolated deployment. The original migration revokes access to the old table and was not applied.

### Deployment boundaries and evidence

- With explicit approval for an isolated test ledger, applied Supabase migration `isolated_reclaim_qa_261231`. It creates the separate schema `reclaim_qa_261231` and RPC `public.reclaim_qa_261231(text,jsonb)`. It uses the repository ledger logic with a separate namespace, no legacy table access, no staging or activation routines, a Firebase issuer check, four allowlisted synthetic identities and a cutoff at **31 Dec 2026 02:30 IST**. The cutoff denies further RPC use. It does not remove database objects. The normal app code, credentials, feature flags and default RPC target were unchanged.
- Before and after SQL checks matched the original policy and table privileges. There was zero workspace ID overlap. Anonymous callers lacked RPC execution and authenticated callers lacked direct test schema access. No existing workspace data was imported, edited or migrated. This did not measure shared project load.
- Four newly generated Firebase email/password accounts passed sign-up, sign-out, login, authenticated claim refresh and server cookie checks. The Supabase API accepted their Firebase bearer tokens on self-filtered reads. A mismatched session and token returned 403. The test created no judge identity. Live account checks used the Firebase SDK and Next.js routes, not a full browser sign-in.
- On a disposable app copy with only the RPC target changed, each identity had a separate personal workspace. Two owners saved distinct synthetic profiles. Unassigned reads and writes were denied. The first owner granted staff and CA access. Staff edits persisted, a retried save did not advance the revision twice, and a stale update conflicted. The CA could read the assigned profile but could not write. Neither member could grant access, elevate privileges or see the second owner's workspace. Both lost access immediately on removal with their existing tokens, including retry attempts.
- The live harness exited with an error on its last membership count because the empty SQL aggregate returned null. The application already handles this case. Follow-up SQL confirmed all four owner lists were null, zero non-owner grants, only owner access and revisions 0, 0, 1, 2. The corrected assertion and full role sequence passed in memory. All four accounts were signed out and refresh tokens revoked. The synthetic accounts and isolated test objects remain. Temporary integration servers were stopped.
- The configured environment has `JUDGE_ENTRY_ENABLED=false` and this stayed unchanged. The enabled credential-free demo on port 3201 passed entry without sign-in, synthetic sample review, refresh, reset, exit and private API denial.

### Commands and next action

The disposable scripts ran inside ignored `.cache/judge-local` using fresh locked dependencies. They are test artifacts tied to this run, not reusable production configuration. `node live-check.mjs ../../.env.local` used the normal loopback build on 3211, then the isolated app copy on 3212 for the role checks. `node qa-preflight.mjs` passed before deployment. `node replay-qa.mjs` passed after the empty-list correction. `npm.cmd test -- tests/ledger.test.ts tests/workspace.test.ts tests/workspace-api.test.ts tests/judge-auth.test.ts` passed 21/21. From the repository root, `uv run --no-project --with playwright python tests/manual/judge_entry.py http://127.0.0.1:3201` passed with external rates blocked.

Keep the normal route off the test ledger. A separate authorised rollout needs a restore drill, reconciliation and parity checks on isolated copies of legacy records before switching the default database path. The test-only deployment does not authorise this cutover or deletion of the test accounts and objects.


## Runtime access and synthetic judge demo · 31 Dec 2026

Working tree on `e88ce8c` · F001–F005, F155. This access update precedes further roadmap work. The checks below used only synthetic data.

- Private accounts retain Firebase email/password authentication, verified sessions and the authenticated token claim. The existing Supabase ledger checks ownership and membership. Owners manage access, staff can edit assigned workspaces and CAs have read-only access to assigned clients. No migration, provider setting, key or remote record changed.
- The judge button starts an empty tab without Firebase login. It uses a new session storage key, ignores older browser data and supports sample packs or individual sample confirmation, simulated receipts, settings and guarded local previews. Exit clears this demo. File uploads, imports, arbitrary contacts and external handoffs remain private. The server rejects non-password sessions and requires authenticated workspace checks for extraction and drafting, including in a credential-free build. The demo flag allows the client shell only.
- In an isolated copy with no environment files, `npm.cmd ci --ignore-scripts --prefer-offline --no-audit --no-fund` passed. Before the fix, `npm.cmd test -- tests/judge-auth.test.ts` reproduced three unwanted session grants. Final `npm.cmd test` passed 152 tests across 22 files with one existing accountant fixture skipped. `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run build` passed. Next warned about multiple lockfiles due to the nested test copy.
- `npm.cmd run start -- --hostname 127.0.0.1 --port 3201` and `uv run --no-project --with playwright python tests/manual/judge_entry.py http://127.0.0.1:3201` passed. The same runner passed `calculation_policy.py 3201`, `financial_integrity.py 3201` and `draft_review.py` with loopback port adjusted to 3201. Judge entry also passed on 3204 with only a synthetic Firebase Admin project ID set. With `JUDGE_ENTRY_ENABLED=false` on 3203, `judge_disabled.py 3203` rejected a stale demo tab. Direct unauthenticated workspace, draft and extraction POSTs returned 401.
- Disposable fixtures used `node tests/manual/workspace_fixture.mjs` on 3198 and the same command with `--editor` on 3202, each served by `node node_modules/next/dist/bin/next dev <fixture> --hostname 127.0.0.1 --port <port>`. After cold compilation timeouts and fixture fixes, the same Python runner passed `private_workspace.py` (two tabs, conflicts, reversal, draft review, CA switch and denial), `posting.py 3202` and `document_preview.py` (port adjusted to 3202). The private fixture used in-memory PostgreSQL and a synthetic identity. The editor fixture simulated tab persistence and failed saves.
- Next verify real sign-up, login, claim refresh, membership revocation and two-account isolation in an authorised Firebase/Supabase test environment with both migrations reviewed. Live providers, production configuration and model calls remain unverified. The app no longer requests anonymous login. The Firebase console setting was untouched.


## Phase 4 · Calculation and ranking review · 31 Dec 2026

Working tree on `e88ce8c` · F027–F040, F056–F064, F133–F135, F144. [Roadmap Phase 4](DEVELOPMENT_ROADMAP.md#4-decide-calculation-and-ranking-policy-in-a-separate-review). **Verified in isolation with synthetic inputs. The estimates remain provisional.** No live workspaces, keys, external messages or filings were used. The earlier checkpoints below describe earlier code.

### Calculation decisions and evidence

- `engine/policy.ts` identifies the existing terms-based calendar method as `calendar-allocations-v2` and the read-only comparison as `reference-30-v1`. Both take the same input records and selected rate. The case, settings, CSV and case summary expose the applicable basis or metadata. Settings retain source, retrieval time when fetched, and an optional operator-entered effective date. Older snapshots with missing provenance are labelled unknown. A fallback is an application default. No historical rate series was inferred. Saving unrelated settings no longer pins an automatic India date.
- Under the current convention acceptance takes precedence, then delivery and invoice date as flagged assumptions. Written credit is capped at 45 days, missing written days block the current clock and no agreement uses 15 days. The reference uses acceptance or assumed invoice date plus 45 for recovery. Its warning uses terms with a 45-day assumption for omitted written days. The warning FY ends on the first 31 March on or after the warning date. Confirmed dispute facts block affected calculations for review. Future issues are excluded until their issue date. A rejected objection, message, draft or unconfirmed invoice contributes no demand. The tax review signal adds nothing to principal.
- Before the fix, posting ₹2,00,000 on 8 Dec against the synthetic 058 reduced that day's calendar estimate from ₹21,516.02 to ₹11,270.29. Both methods now count through a receipt date, group multiple receipts that day and restart the next day on the reduced principal. Earlier estimates remain separate across the restart. A fully paid invoice stops accruing, has zero open overdue days and retains a separately identified estimate for review. A settled buyer has no collection handoff. Neither method allocates money to interest. The old ₹937.50 test used a later payment for the entire period. Its replacement checks ₹513.70 for 1–10 Feb and ₹585.62 for 11 Feb–1 Mar independently under the provisional calendar convention.
- The default calendar method preserves the existing monthly anniversary boundary and rounds half-up in paise at each rest and final actual/365 tail. The comparison uses exact BigInt arithmetic, 30-day blocks, prorated remainders, a 1,800-day cap per uninterrupted segment and half-up invoice rounding. Differences of rounded cumulative interest reconcile displayed period rows to the comparison total. Neither convention is approved for statutory use.
- The engine returns raw invoice stages, the maximum raw stage, a suggested buyer response and reasons. A posted, positive receipt on a confirmed buyer invoice within 0–30 days reduces the suggestion by one, with a floor of zero. Only three or more open raw Stage 2+ invoices trigger consolidation. The operator flag requires overdue principal for escalation and never establishes filing rights. Dashboard, case, exports and draft requests consume the same result. Both channels still limit facts and amounts to overdue principal. At suggested Stage 0 the collection draft stays disabled.
- The worklist keeps its original 35/25/20/10/10 weights, fixed caps, combined-estimate and age tie breaks, then stable register order. The comparison uses 40/30/20/10 with largest open principal, 180 days, portfolio reference interest and the warning, rounded once to one decimal. Ties use open balance, name and ID. A separate view removes within-terms invoices from the default score. For synthetic 079, adding ₹30 lakh within terms increases the amount factor from 13 to 35 while overdue principal stays ₹1,80,000. The top 15 balance bars sort by open principal independently. Missing promise history is neutral. F062 remains open.

### Supplied example at 8 Dec 2026

The 6.50% input is a sample. The small PPW fixture uses 19 July as a **synthetic** 041 acceptance anchor derived from the stated 97 reference days. It does not claim to reconstruct the missing 18-row portfolio.

| Check | Result |
|---|---|
| 079, ₹1,80,000 accepted 25 Sep without written terms | Both warning dates are 10 Oct, active from 11 Oct for the qualifying fixture. Warning FY ends 31 Mar 2027. The calendar method starts 11 Oct and produces ₹2,925.00 plus ₹2,638.63 for a ₹5,563.63 estimate. Reference recovery is 9 Nov, with 29 days from 10 Nov through 8 Dec at 1.625% per block, or ₹2,827.50. |
| 041, 058 and 079 after the 058 receipt | ₹2,20,000 remains on 058, ₹13,80,000 principal across the buyer. The reference estimate remains ₹70,218.67 on the receipt date. Raw Stage 4, suggested Stage 3, verified principal-only wording. |
| Calendar boundary needing a decision | On ₹1,00,000 at the sample rate with a 1 Jan accrual start, 31 prorated days give ₹1,656.16 and the first monthly rest on 1 Feb gives ₹1,625.00. This discontinuity is explicitly disclosed and tested. The older seeded monotonicity check does not cover it. |

### Verification and release limits

- Isolated Node 24 build at `.cache/phase4-local`. `npm.cmd ci --ignore-scripts --prefer-offline --no-audit --no-fund` installed 597 packages. `npm.cmd test -- tests/policy.test.ts tests/engine.test.ts tests/engine-complete.test.ts tests/sample-seed.test.ts` initially failed 23 new checks with all 30 prior checks passing. Regression coverage now includes all stage boundaries, recent receipt edges, settlement, installments, dispute cutoffs, the warning FY, caps, rounding, ties, exports and rate metadata. A later test also caught ₹5,563.63 of apparent interest on an unconfirmed 079. Its calculations and exported estimates are now held.
- `npm.cmd test` passed 147 tests across 21 files with the original accountant fixture skipped. `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build`, `git diff --check -- src tests` and `node samples/v1/verify.mjs` passed. Verified 39 images, three CSVs, two seeded receipts, eight buyers and all five raw stages. Next reported nested lockfiles in the test copy and Vite reported its existing CommonJS deprecation warning.
- `npm.cmd run start -- --hostname 127.0.0.1 --port 3199` served the Phase 4 production build on loopback. Ran `uv run --no-project --with playwright python` on isolated copies of `tests/manual/{calculation_policy,financial_integrity,draft_review,judge_entry,posting,document_preview}.py` with the port or loopback URL adjusted to 3199 and live RBI calls blocked. All six passed. The initial 360 px check measured 385 px of header content. Keeping the brand mark with an accessible name at narrow widths fixed the overflow. Dashboard and case width assertions passed at 360, 768, 1024 and 1440 px. Also verified a simulated India midnight, pinned override, applied rate metadata, PPW comparison, Stage 3 email payload and body, full settlement and removal of review controls.
- In the isolated copy, `$ui = node tests/manual/workspace_fixture.mjs` and `node node_modules/next/dist/bin/next dev $ui --hostname 127.0.0.1 --port 3198` supplied the synthetic identity and PostgreSQL transport for `uv run --no-project --with playwright python tests/manual/private_workspace.py`. Passed two-tab retry, conflict, refresh, receipt reopen and reversal, pending draft reset, CA switch and expired session. The private fixture was stopped. The separate judge demos on 3197 (previous build) and 3199 (Phase 4) were left available at handoff.

### Decisions still open

- Owner and accountant review remains outstanding. Confirm acceptance and objection treatment, receipt allocation, rate changes, effective dates, inclusion of the end day, the first calendar anniversary, compounding, reference cap, rounding and residual interest. Keep the independent accountant fixture skipped pending supplied expectations. The sample rate and estimates do not establish the current RBI rate or legal entitlement.
- Owner to review worklist weights, the effect of within-terms principal, stage overrides and consolidation. No automatic change to the reference ranking or clock. Live Firebase, connected Supabase, production migrations, paid model calls, full accessibility, dark theme and print acceptance were outside these checks.
- Next roadmap implementation is Phase 5, theme, shell and entry. Keep private financial use on hold pending Phase 3 rollout checks and financial sign-off.

## Phase 3 · Workspace ownership and ledger · 31 Dec 2026

Working tree on `e88ce8c` · [Roadmap phase 3](DEVELOPMENT_ROADMAP.md#3-establish-workspace-ownership-and-an-auditable-ledger) · F001–F006, F041–F055, F133–F141, F155. **Isolated development only.** No connected database migration, live identity test, credential change, deployment or deletion took place. Historical findings below remain dated.

### Changes verified against code

- Private access requires a server session and a matching password identity. The Next workspace endpoint forwards the user's token to the database with no result caching. A partial configuration cannot enable private use through the judge fallback. Judge records remain session-scoped. No browser data is adopted on login.
- The new [SQL migration](../supabase/migrations/202612310001_auditable_ledger.sql) freezes the legacy table for application roles. A restricted schema holds supplier projections, membership, access changes, proposals, versions, register keys, receipts, allocations and reversals. Only the public ledger function is granted to authenticated clients. One founding owner per supplier, staff with write access and a read-only CA with separate grants per client are the implemented defaults. Owners can grant and revoke access by verified account ID.
- Buyer and invoice versions retain source, author, review state, business date, server timestamp and superseded ID. The typed fact path supports verified aliases, registrations, customer codes, sites, contacts, terms, acceptance, promises, disputes, preferences and evidence references. The draft screen records preparation, external handoff requests and manual sent confirmation separately. Opening an external app does not establish delivery or payment. The only payment source here is an explicitly posted receipt.
- One database transaction locks the workspace, checks membership and expected revision, reserves invoice keys, validates records and commits receipt plus allocation with the projection. A matching operation replay returns its recorded result. Stale proposals are retained alongside confirmed history. Similar receipts without distinguishing references require review. Removing an allocated invoice or silently omitting a receipt fails. Explicit reversal retains the original and its allocation.
- Save acknowledgment, retry, side-by-side comparison and refresh are wired through the provider. A client switch remounts the workspace and cancels pending work. Reports, draft generation and handoffs recheck authorization and revision. The private draft route compares submitted facts with the case recomputed on the server. Review dates, principal-only wording, payment timing and scoring policy from earlier phases are unchanged.

### Verification

- Node 24, synthetic fixtures, isolated copy at `.cache/phase3-local`. Installed dependencies with `npm.cmd ci --ignore-scripts --prefer-offline --no-audit --no-fund` using the original dependency resolution plus the PGlite test dependency. The initial lockfile-only npm rewrite omitted a transitive dependency. Preserving the existing dependency tree resolved it. The isolated copy triggered Next's multiple-lockfile warning.
- `npm.cmd test -- tests/ledger.test.ts`, `npm.cmd test -- tests/workspace.test.ts` and `npm.cmd test -- tests/ledger.test.ts tests/workspace-api.test.ts` covered the new transport, authorization and storage. Before fixes the old schema allowed direct snapshot reads, the new RPC was missing, and later regression checks exposed fractional terms and an implicit reversal. Final `npm.cmd test` passed 117 checks across 20 files. One existing accountant-value fixture remains skipped. `npm.cmd run typecheck`, `npm.cmd run lint` and `npm.cmd run build` passed. `node samples/v1/verify.mjs` verified 39 images, three CSVs, two seeded receipts, eight buyers and all five stages.
- PostgreSQL via PGlite used synthetic JWT claims and a simulated Supabase auth schema. Two owners, separately scoped CA access, staff, judge denial, expired credentials, revoked membership, transaction rollback, corrections and competing revisions were tested. Reopening 058 after one ₹2,00,000 receipt on 8 Dec 2026 left ₹2,20,000 on 058 and ₹13,80,000 across 041, 058 and 079. Replaying the operation or older CSV did not reduce principal again. An import with a paid-amount column, even zero, remains blocked.
- Staged a synthetic v1 owner at revision 7, denied premature reads, held a broken allocation and restored a database backup into a second instance. Compared the full projection including IDs and counts, normalized allocation and engine cases for 7 and 8 Dec 2026 before operator activation. Verified the frozen source afterwards.
- `npm.cmd run start -- --hostname 127.0.0.1 --port 3197` plus `uv run --no-project --with playwright python` on temporary copies of `tests/manual/{judge_entry,posting,financial_integrity,draft_review,document_preview}.py` with port 3197 and RBI blocked passed in fresh Edge profiles. No external handoff was opened.
- For two real tabs, in the credential-free copy run `$ui = node tests/manual/workspace_fixture.mjs`, then `node node_modules/next/dist/bin/next dev $ui --hostname 127.0.0.1 --port 3198`. Run `uv run --no-project --with playwright python tests/manual/private_workspace.py` from the working tree. The fixture substitutes identity and the transport to PostgreSQL. Its ledger and app screens use the actual migration and UI. Verified lost acknowledgment, retry, stale proposal comparison, refresh, receipt reopen and reversal, cleared draft and pending request on client change, read-only CA and simulated session denial.

### Remaining and next action

- Follow [ledger operations](../supabase/LEDGER_OPERATIONS.md) in an authorized disposable Supabase project with Firebase test identities before rollout. Confirm project binding, RLS/grants, role changes, cookie/token expiry, concurrent connections and a managed backup restore. The operator must independently approve parity and restoration before activation. The SQL equality check alone cannot certify a restore. An external open event indicates a launch request only. Full draft-text and recipient history requires retention review before any real use. Review larger registers, the 4 MiB projection limit, full proposal storage cost and operational recovery targets.
- The backend supports typed histories. Dedicated editors and timelines for every fact, accounting-policy history and complete V1 acceptance remain open. Original files stay with the supplier. Retention periods, object-storage policy and evidence obligations require owner review. Archive, complete owner export and confirmed deletion are documented operator procedures. There is no live purge or self-service account erasure.
- Keep using synthetic data. The next roadmap review is Phase 4 with the owner and accountant on allocation, interest, rounding, clocks and priority. No new statutory amounts were assumed.

## Phase 2 · Invoice and receipt integrity · 30 Dec 2026

Working tree on `e88ce8c` · F019–F026, F034–F036, F041–F055, F108–F115. Phases 1 and 2 cover the [first changes](DEVELOPMENT_ROADMAP.md#first-changes). The audit below describes the earlier behavior. **Continue using synthetic data.** Private financial use still needs ownership, transactional history and calculation review.

### Applied

- `engine/csv.ts` stages UTF-8 imports, validates column ambiguity, amounts, terms, date order and GSTIN format, and warns on ignored contacts and unknown columns. ISO and DD/MM/YYYY are accepted. Report, receipt and status columns block the entire import. This prevents losing ₹50,000 of receipts when the demo report is uploaded into an empty workspace. The report remains an export, not a ledger backup.
- `engine/posting.ts`, `ReclaimProvider.tsx` and invoice entry compare the workspace invoice register by financial year and original reference including series. Check IDs, buyer conflicts, dates, amounts and terms across batch and ledger. A scanned name no longer selects an existing buyer. File fingerprints help detect repeat uploads. Manual creation and invoice posting share one state update. CSV preview shows additions, skips, conflicting rows, rejections, contact warnings and principal impact. Only an explicit confirm posts the additions. Keep the original file for held rows.
- The buyer form shows allocatable principal after **all** recorded receipts, including those later than a historical view. It previews remaining balance, supports full settlement and optional receipt references, and validates date, buyer, invoice status, amount, retry IDs and similar payments before posting. The save gate keeps the pending snapshot for retry and prevents another posting while unsaved. The two review-expiry checks use different amounts so the second is a distinct receipt.
- Existing interest, clock, ranking and synthetic fixtures remain unchanged. Later interest estimates still use the remaining balance over the prior period. Do not quote them as confirmed claims.

### Checks

Repeated in the same credential-free copy used for Phase 1 with `$w = '.cache/phase-12-30'`.

| Command | Result |
|---|---|
| `npm.cmd --prefix $w test -- tests/import-integrity.test.ts tests/posting.test.ts` | Before implementation three CSV assertions failed and the new posting module was absent. |
| `npm.cmd --prefix $w test -- tests/posting.test.ts tests/import-integrity.test.ts tests/engine-complete.test.ts` | 17 passed after implementation. |
| `npm.cmd --prefix $w test` | 18 files, 105 passed, one CA fixture skipped. |
| `npm.cmd --prefix $w run typecheck`, `npm.cmd --prefix $w run lint`, `npm.cmd --prefix $w run build` | Passed. Same nested lockfile warning from the isolated copy. |
| `node samples/v1/verify.mjs`, `git diff --check -- src tests` | Fixture checks and whitespace checks passed. Node module-type and Git line-ending warnings only. |
| `npm.cmd run start -- --hostname 127.0.0.1 --port 3197` in the copy | Production server started and stopped after checks. Node FormData with reader set to local matched all 12 synthetic PNG references and principal amounts, HTTP 200. |
| `uv run --no-project --with playwright python .cache/phase-12-30/posting.py 3197` | Passed preview, identity holds, existing reference, overpayment, date, duplicate reference, simulated quota failure, locked exports and handoffs, one retry, settlement and reload. |
| Same command for `financial_integrity.py`, `draft_review.py`, `document_preview.py` and temporary `roundtrip.py` | Passed mixed scope and destinations, review expiry on both channels, file selection and replacement with mocked extraction, and an actual exported report blocked in an empty ledger with zero invoices posted. |
| `uv run --no-project --with playwright python .cache/phase-12-30/judge_entry.py http://127.0.0.1:3197` | Passed empty entry, load, reload and reset. Initial invocation passed only the port and the browser rejected that URL. |

Browser checks used fresh Edge contexts with RBI calls blocked. New permanent scripts live under `tests/manual/`. No connected service, external handoff or deployment was used.

**Limits and next phase.** Controls operate in the active snapshot. They do not repair existing duplicates or provide transactional cross-client guarantees. New names with the same proposed details can share a new account on explicit batch confirmation. Conflicts are held in the preview, with no durable amendment queue yet. Explicit site identity, independent registration verification, multi-invoice allocation, versioned reversals, concurrent database saves and private access remain open. Next follow [Phase 3](DEVELOPMENT_ROADMAP.md#durable-records-and-policy) in an isolated database. Require owner/CA decisions for the separate Phase 4 calculation changes.

## Phase 1 · Amounts and manual handoffs · 30 Dec 2026

Working tree on `e88ce8c` · F027–F040, F056–F064, F082–F107, F146–F150, F154. This entry updates the audit below. The original financial conventions remain provisional.

- Added checked open, overdue, within-terms, blocked and separate held principal in the engine. Dashboard, buyer page and Markdown distinguish the overdue request from the whole account. Blocked due dates are hidden and held invoices excluded from Markdown.
- Both requests use only eligible principal. Multiple receipts are acknowledged in aggregate without assigning them a single date. WhatsApp uses templates. Email limits optional AI to selecting a reviewed request and offers style choices in place of unchecked free text. The client compares the exact result to supported renderings. Review now includes the displayed destination. Unsaved changes block links and exports, with retry after save failure.
- Used a credential-free copy at `$w = '.cache/phase-12-30'` with Node 24.12.0. `npm.cmd --prefix $w ci --ignore-scripts --prefer-offline --no-audit --no-fund` succeeded. `npm.cmd --prefix $w test -- tests/principal.test.ts` initially failed five tests. Fixed a boolean comparison found by typecheck and added a sixth test. `npm.cmd --prefix $w test` passed 97 with one CA skip. `npm.cmd --prefix $w run typecheck`, `npm.cmd --prefix $w run lint` and `npm.cmd --prefix $w run build` passed. Next reported a nested lockfile warning.
- From the copy ran `npm.cmd run start -- --hostname 127.0.0.1 --port 3197`. From the repository ran `uv run --no-project --with playwright python .cache/phase-12-30/financial_integrity.py 3197` and the same command with `draft_review.py`. Both passed with local synthetic fixtures and RBI requests blocked. Confirmed ₹61,360 requested against ₹82,600 open, separate 012 in the statement, invalid destinations locked and review expiry after payment for both channels. No link opened.
- Remaining risk includes private concurrent saves, live integrations, server-side authoritative recomputation and accountant policy sign-off. Recipient confirmation is operator attestation. Next implement phase 2 import and receipt controls. Keep real-data use on hold.

## Working-tree audit

**30 December 2026** · [Observed results](#what-the-running-product-did) · [Calculation differences](#calculation-differences-that-change-the-decision) · [Implementation inventory](#implementation-inventory) · [Verification log](#verification-log)

**Decision — keep this build for synthetic demonstrations. Hold real collection requests and claim exports until the controls below pass.** The app already reads sample images, ranks buyers, recalculates principal and prepares reviewed links. It can also combine distinct buyers, count a duplicate invoice twice and label money due later as part of a claim. Start with [the first implementation changes](DEVELOPMENT_ROADMAP.md#first-changes).

| Owner question | Observed answer | What blocks real use |
|---|---|---|
| Can I use an invoice I already have? | Yes for the 12 tested sample images. Manual entry and CSV also work. | No document preview or shared reconciliation. A scan can duplicate a booked invoice. Live PDFs remain unverified. |
| Can I trust a returning buyer's balance? | A judge can reload a tab. A password account has code for saving one snapshot. | Name-only matching, no billing sites, no record history or reliable receipt replay. No live cross-client test. |
| Which amount should I ask for? | Both tested channels selected the right overdue principal in the mixed case. | The dashboard and case export combine other balances with estimates. A receipt can rewrite earlier interest. |
| Can I safely open the message? | The operator reviews a generated message and sends manually. Recording a payment revoked both approvals. | No verified destination gate. Unsupported statements can pass. Stage and suggested tone can disagree. |
| Is the new design applied? | The stack, scale mark, fonts, some responsive layouts and print rules exist. | Light-only interface, mobile overflow, no sidebar, global search, buyer drawer or requested appearance controls. |

### Evidence and boundaries

This audit covers the **local working tree on `main` at `e88ce8c`**, including uncommitted changes. Checking out that SHA alone will give different results. The tree contained modified application files and untracked implementation, SQL, tests and PNG fixtures. Compared 92 inputs in the isolated copy against the workspace by file hash, with no differences. They comprise 54 source files, 18 test scripts, 12 public images, one migration and seven package or configuration files. Checked the additional sample kit separately. The code paths below are relative to `src/` unless indicated. Line numbers refer to this snapshot.

Only these four owner-supplied files set the comparison criteria. Repository feature IDs are cross-references. Earlier status claims, archived instructions and the separate reference repository supply no pass results.

| Key | Supplied file | How it was used |
|---|---|---|
| B | `Reclaim_AI_Product_Brief.pdf`, pp. 1–8 | Supplier journey, example evidence, return visit, conflict rules, calculations, drafts and adviser handoff |
| M | `Reclaim_AI_Master_Prompt.txt`, §§1–9 | Detailed behavior, role boundaries, edge cases and reference calculations. §10 describes a different deliverable. |
| D | `Reclaim-AI-Design-Prompt.md`, §§1–7 | Screen requirements for this Next.js app, preservation constraints, responsive checks and sample-only comparisons |
| T | `Reclaim-theme.pdf`, pp. 1–4 | Theme variables, components, breakpoints and print styles |

**Verified** means a specific behavior passed a named check. **Partial** identifies working code with missing requirements. **Provider-dependent** means the path exists, with live behavior still unproved. **Missing** means no supporting implementation was found in the inspected tree. **Different** marks a measurable difference from the reference. Legal, tax, eligibility and professional judgments remain external. The figures here describe software behavior only.

### What the running product did

At **22 Dec 2026** with the repository's 625 bps setting, the eight-buyer seed had **12 invoices, two receipts, ₹8,36,180 open principal, ₹7,86,620 overdue, ₹49,560 still within terms, ₹23,152.78 estimated interest and seven flagged buyers**. The top result was `demo-b01` at 47/100. B1 and M9 describe a separate 18-invoice, six-buyer demonstration on 8 Dec at 650 bps. The different portfolios cannot establish formula parity. Keep the current regression seed.

| Check | Evidence from the run | Decision |
|---|---|---|
| Mixed balance · T13 | For `demo-b03`, ₹82,600 open consists of 006 at ₹61,360 overdue and 012 at ₹21,240 due 5 Jan. Captured both POSTs and fallback responses. Each requested 006 alone, with ₹61,360 principal and ₹61,864.33 including estimated interest. The tests also exclude 012's terms. | **Verified scope.** Preserve the selector. Default the request to principal pending explicit interest review. |
| Same buyer, downloaded case | The Markdown table included 012 and labelled **₹83,104.33** as “Total Claim Amount”. That is ₹21,240 more than the draft's combined estimate. | **Failed.** Distinguish the statement of account from the selected claim. |
| Receipt date · T08 | Invoice 001 showed ₹1,18,000 on 9 Dec and ₹98,000 on 10 Dec. Its receipt appeared in the draft only from 10 Dec. | **Verified principal cutoff.** This test does not cover historical interest. |
| Approval and identifier checks · T14, T21 | A ₹100 payment removed an approved link in each channel. Fourteen seed tests preserved known references and refused an unsupported amount, date and reference. | **Verified for those changes.** Retain context invalidation, abort and exact reference checks. |
| Unverified destination | Confirmed a held manual invoice with no buyer email or phone, supplied a sample supplier and checked review. Both a placeholder email link and a WhatsApp link with no number became available. No link was opened. | **Failed.** Require a valid, independently confirmed destination for the current account and channel. |
| Unsupported statement | Posted the Stage 2 email with an unverified custom note claiming an official complaint had already been filed. The no-key template echoed the claim and returned `guard.passed = true`. The Stage 2 WhatsApp template omitted that note. | **Failed.** Numeric checks do not verify facts or authority to escalate. |
| Identity and duplicate | Uploaded two different invoice numbers under the same name with different GSTIN strings. Both became confirmed under one buyer. Re-entering one number manually produced two rows with the same reference. | **Failed.** Hold ambiguous matches across every entry path. |
| CSV and payment loss | Downloaded the seed CSV, reset an isolated judge session and imported the file. All 12 rows were accepted with **zero receipts and ₹8,86,180 principal**, overstating the previous open amount by **₹50,000**. A separate CSV with `paid_amount` and `payment_date` also created no receipt. | **Failed as a round trip.** Reimport into the same populated ledger skips duplicate keys. The observed loss concerns a fresh import. |
| Receipt validity | The form saved ₹70,000 dated 1 Jan 2026 against 006 with ₹61,360 remaining, before issue. A separate engine probe passed the same ₹10,000 receipt ID twice and reduced ₹1,80,000 to ₹1,60,000. | **Failed.** Validate dates and available principal and enforce unique posting. |
| Local extraction | All 12 PNGs returned HTTP 200 via actual server-side OCR. Invoice references and principal matched all 12 seed rows. Mocked browser checks verified replacement and removal and explicitly asserted **no preview**. | **Verified on those two fields for these images only.** No accuracy estimate for other formats or documents. |
| Theme and viewport | In Edge with dark OS preference, all seven pages computed `color-scheme: light`. At 360, 768, 1024 and 1440 px the document widths were 385, 768, 1024 and 1440 px respectively. On the dashboard the nav and Add invoice link extended to about 385 px. | **Failed at 360 px and for dark preference.** Equal document width at larger sizes does not certify usability. |

### Calculation differences that change the decision

B5–6, M6 and M9, D5D and D7 · F027–F040, F056–F064, F133–F139, F144

| Rule | Current implementation | Supplied reference and disposition |
|---|---|---|
| Basis and dates | `engine/clock.ts:26–83` uses acceptance, then delivery, then issue. One deadline serves ageing, interest and tax. No agreement gives 15 days. Written terms cap at 45 and missing days block. FY end starts from the reporting date. | M6 uses acceptance or assumed issue, recovery at +45, a separate 15/contract-day warning, missing written days defaulted to 45 and FY end from that warning date. Keep explicit uncertainty. Have the owner and CA settle both clocks before adopting any change. |
| Tax flag | `engine/exposure.ts` requires open, overdue, unblocked, registered micro/small non-trader. Any qualifying invoice flags its buyer. No tax amount enters totals. | Filters align. The current flag cannot activate ahead of recovery as in B5. Missing separate warning date, flagged amount, year and per-invoice explanation in the UI. |
| Interest | `engine/interest.ts:54–158` sums effective receipts first, starts every period on the remaining principal and returns zero after settlement. BigInt, three times a single rate, clamped calendar months, half-up paise per rest and an actual/365 tail. No 60-block cap. | M6 specifies full 30-day blocks, partial days over 30, 60-block limit per segment, unrounded intermediate balances and accrual through the receipt date. Preserve dated receipts and exact arithmetic. Review rate history, boundaries, allocation, rounding, caps and settled interest separately. |
| Stage and action | `engine/index.ts:116–139`, `stage.ts`, `actions.ts:67–111` use maximum open age, 0/1–15/16–45/46–90/91+ bands, and an unresponsive override only once overdue. Any three overdue rows trigger consolidation. Recent payment softens guidance, while `lib/draft-context.ts:24` recomputes the raw stage. | M6 lowers the effective stage one level within 0–30 days, including 1→0, and consolidates three open Stage 2+ items. Keep the no-early-demand safeguard. Separate raw age from the effective action used by the writer. No ordinary UI for setting unresponsive was found. |
| Priority | `engine/constants.ts`, `priority.ts`, `index.ts:184–186` use 35 outstanding, 25 age, 20 interest, 10 flag, 10 risk/gaps. Caps are ₹5 lakh, 180 days and ₹50,000. Components round individually. Zero when no overdue balance. Ties use combined due then age. | M6 uses 40 relative to largest outstanding, 30 age, 20 share of portfolio interest, 10 flag, one decimal after summing, then balance and name. The current amount factor uses **all open** despite dashboard copy saying overdue. Keep the current engine during redesign. Compare both rankings in a separate decision. |

**Matched-input checks.** At 650 bps on 8 Dec 2026, ₹1,80,000 accepted on 25 Sep without written terms (079) produced 10 Oct due, **59 days, Stage 3, ₹5,563.63**. B5 gives 10 Oct as the warning date, 9 Nov recovery, **29 days, Stage 2, ₹2,827.50**. The difference includes both the clock and the interest method.

For a separate sensitivity check on 058, used issue 18 Aug, acceptance 20 Aug, ₹4,20,000 and **assumed no written terms for this probe only**. A ₹2,00,000 receipt on 8 Dec correctly left ₹2,20,000 but changed the same day's estimate from ₹21,516.02 to ₹11,270.29. Full payment returned zero interest. The partial receipt softened the recommendation to urgent but the draft still requested Stage 4. This isolates timing without inventing the missing terms or the rest of the reference ledger. The supplied three-invoice totals and score were not reproduced.

### Implementation inventory

**Trace one request.** The [workspace provider](../src/components/ReclaimProvider.tsx) loads judge state or uses the [private snapshot client](../src/lib/workspace.ts) and [database policy](../supabase/migrations/202612290001_private_workspaces.sql). The [case engine](../src/engine/index.ts) computes balances in the app. The [buyer screen](../src/app/buyer/%5Bid%5D/page.tsx) calls the [draft builder](../src/lib/draft-context.ts) and [shared route](../src/app/api/drafts/email/route.ts). The [Markdown generator](../src/engine/documents.ts) separately consumes the full case. That last branch explains the difference between request and claim totals.

#### Access, storage and memory

B1, B3–4, M2, M5, D4–5E · F001–F006, F041–F055, F075–F079, F108–F115, F141, F155

| Area | Applied and evidence | Remaining |
|---|---|---|
| Entry and session | **Provider-dependent.** `components/AuthCard.tsx`, `AuthProvider.tsx`, `lib/firebase/` and `app/api/auth/{session,signout}/route.ts` implement password registration/login, optional anonymous entry, token verification, a session cookie, claim refresh and sign-out. `middleware.ts` checks cookie presence for four workspace routes. `AuthGate.tsx` handles client navigation. | Enforce explicit demo versus private configuration. Admin missing allows the API helper to proceed without a user. With client config alone, a session 503 can leave workspace loading pending. Verify complete config, revoked/expired sessions and isolation before live use. |
| Persistence | **Partial.** `components/ReclaimProvider.tsx:53–107` remounts by identity. Local and anonymous judges use sessionStorage. Password users load and save via `lib/workspace.ts` directly to Supabase REST. The older localStorage helpers in `lib/store.ts` have no active provider caller. | `supabase/migrations/202612290001_private_workspaces.sql` defines one 4 MiB JSON snapshot per owner with password-subject row policies. No multi-supplier membership, client switch, staff permissions, evidence store or independently verified deployment. |
| Concurrent work | **Partial.** Client queues saves and compares revisions on PATCH. Mock tests cover wrong owner, stale write, retry and judge exclusion. UI shows saving and errors. | No database-enforced version transition, field comparison, reliable UI retry or save acknowledgment gate. Settings signals success before remote confirmation. Drafts and exports can use unsaved state. No fresh database read at each decision. |
| Event history | **Partial.** Buyer IDs, invoice IDs, dated single-invoice payment objects, filenames, quotes and provenance exist in `engine/types.ts`. | `ReclaimProvider.tsx:160–324` filters records on deletion and replaces on update. No version chains, authors, immutable evidence, reversible corrections, reference uniqueness, multi-invoice allocations or tested recovery/retention controls. Several forms use `asOf` for `createdAt`. |
| Memory and conflict review | **Missing.** Buyer ID grouping and displayed payment history provide a starting point. Sample replies and evidence files are fixtures. | No verified aliases, account mappings, billing sites, contact versions, merge/split preview, conflict queue, sourced summary, promises, disputes, due follow-ups or communication history. No CA workspace switch or history isolation test. A promise or an opened link cannot stand in for payment. |

#### Intake and reconciliation

B2, M3–5, D5C/E · F019–F026, F048, F050, F142–F145, F149

| Area | Applied and evidence | Remaining |
|---|---|---|
| Files and provider | **Partial.** `app/invoices/new/page.tsx:158–265`, `app/api/invoices/extract/route.ts`, `lib/schemas.ts:94–139` support one PDF, JPEG, PNG or WebP up to 4 MiB with content signatures, picker/drop, progress and stale-result checks. GET reports key presence. POST accepts automatic, selected model or server-local image OCR. | `lib/llm.ts` sends the whole file and sanitized filename to Gemini when selected. Local Tesseract reads images only. PDF fallback is manual. No embedded-text pass, multipage grouping, split review, region mapping or provider retention controls. Test live services separately with synthetic inputs. |
| Review | **Partial.** `lib/ocr.ts`, `lib/local-reader.ts`, `lib/prompts.ts` and `lib/schemas.ts:25–52` propose buyer, reference, dates, amount and terms. A quoted reference or quoted date plus amount can qualify. The form shows quotes and missing fields. Hold excludes amounts from buyer totals, then the buyer page can confirm. | No page or full preview, separate seller/GSTIN/site check, subtotal reconciliation, original-value comparison, field confirmation or independent agreement/acceptance proof. Unknown agreement maps to unchecked. Quoted fields are not verified against the file. No held-row edit/reject workflow. The engine still computes individual held rows. |
| Identity | **Failed.** `app/invoices/new/page.tsx:74–134,266–331` initially selects the first existing buyer for manual entry, matches scans by lowercased name and posts a fresh invoice ID. | An ambiguous identity needs a deliberate choice. Validate old versus proposed identifiers and contacts, check the supplier register and compare batch plus ledger before confirmation. No final reconciliation summary. |
| CSV contract | **Partial.** `engine/csv.ts:106–249` accepts `buyer_name,invoice_number,invoice_date,amount_rupees`. `invoice_no`, `amount` and integer `principal_paise` also work. Optional buyer email/phone/GSTIN, delivery, acceptance, written flag and agreed days. ISO dates, 2 MiB and 2,000 data rows. Positive safe amounts and in-file duplicates checked. Rejection and portfolio CSV cells have formula escaping. | DD/MM/YYYY rejected. No template download, row-level preview, contact warnings, GSTIN validation or payment import. `buyer_whatsapp`, `buyer_unresponsive`, paid columns and exported status do not drive the importer. Do not treat this CSV as a backup. |
| Posting | **Failed.** `app/invoices/new/page.tsx:334–350` calls `bulkImportCsv` immediately. `ReclaimProvider.tsx:231–300` appends confirmed rows grouped by lowercase name and silently skips existing buyer ID + number. | Neither reference replacement nor safe reconciliation. A held export can become confirmed on fresh import. Prioritize review, exact-match skips, amendments and receipt preservation over destructive replacement. |

#### Follow-up and adviser handoff

B7–8, M7–8, D5D/F/G · F082–F107, F116–F122, F146–F150, F154

| Area | Applied and evidence | Remaining |
|---|---|---|
| Request | **Partial.** `engine/eligibility.ts` selects confirmed, unblocked, overdue, open invoices. `lib/draft-context.ts` builds shared amounts, references, terms and dates. | All eligible invoices are automatic. No subset, purpose, dispute mode or locked per-invoice facts. The earliest due date and largest delay can sound common to all. Summed receipts are paired with the latest date as though one payment. No Stage 0 statement. |
| Server | **Partial.** `app/api/drafts/email/route.ts:21–144` validates client-supplied strings, sends placeholders, summary context and optional free text to the writer, renders and checks text, then falls back on failure. Both channels attempt AI. | No authoritative ledger lookup, version check or server recalculation. `lib/guards.ts:114–255` checks numeric and date tokens but cannot establish relationships or supported narrative. The route does not pass the selected rate option. `lib/templates.ts:32–156` includes combined totals even at Stage 1, deadlines and filing wording without independent approval. B7 and M7 require template-only WhatsApp. |
| Operator review | **Partial.** `app/buyer/[id]/page.tsx:75–94,151–199,676–829` binds output to context, cancels old requests, offers channel and custom note, regeneration, guard and checkbox. Only manual `mailto:` and `wa.me` handoffs. | Subject and body are read-only. No verified recipient edit, explicit template choice, tone rewrites, copy/text export, compact preview, WhatsApp counter or Gmail compose. Recheck every edit, address, scope and save revision. No delivery tracking or automatic send. |
| Payment controls | **Partial.** `app/buyer/[id]/page.tsx:114–149,554–656` parses positive paise and validates calendar format. Payments recalculate totals. | All confirmed invoices are offered, even settled ones. Missing balance/date bounds, full-payment shortcut, preview, reference input, retry protection and reversal. Remove deletes immediately. Future receipts are filtered from as-of computations but issue dates are not equivalently filtered in `engine/index.ts:46–52`. |
| Case file | **Partial.** `engine/documents.ts:14–97` supplies parties, snapshot, invoice table, confirmed calculations and payments, gaps and assumptions. `engine/gaps.ts` identifies terms, acceptance, delivery and unreadable fields. Browser downloaded Markdown. | Table includes held rows. Snapshot can include later and blocked amounts. Missing preview, distinct Udyam number, eligible selection, sourced chronology, evidence checklist, generation timestamp separate from as-of and supersession. Stage 4 emits eligibility wording without a registration or legal review gate. Portal names, tax references and legal language need specialist review. |

#### Screens and design system

D2–6, T1–4 · F007–F018, F037–F039, F056–F064, F133–F140

| Surface | Present | Remaining against the design |
|---|---|---|
| Shared shell | `app/layout.tsx`, `app/globals.css`, `components/AppShell.tsx`, `ProvenanceBadge.tsx` provide locally bundled Plex fonts, Tailwind 4, Lucide scale, top nav, badges, demo banner and basic print hiding. | No semantic palette, System/Light/Dark control, preference persistence, sidebar, scoped keyboard search, drawer or consistent status, typography, spacing and motion rules. Hard-coded colors and green unpaid interest conflict with T. |
| Home and login | `app/page.tsx` has the requested headline, auth and static walkthrough. `app/login/page.tsx` reuses the account card. Judge starts empty and loads examples through dashboard and `api/sample-invoices`. | Clear direct scan/manual/CSV choices, plain copy, derived counts, confirmation before replacing temporary work. Local judge re-entry and dashboard reset can clear work immediately. |
| Overview | `app/dashboard/page.tsx:60–100,358–535` has overdue totals, flags, estimated interest, ranked responsive rows, reasons, add buyer, export, checklist, empty and demo states. | No open-principal KPI, overdue percentage, chart, attention drilldowns, filters, user sort, reset confirmation or quick view. Dashboard duplicates the eligibility predicate. Both dashboard and buyer label principal plus interest “Total confirmed due”. |
| Buyer | `app/buyer/[id]/page.tsx:217–601` has direct route, back, score factors, recommendation, warnings, calculations, expandable schedule, receipt list, download and print. | No switcher, billing site, visible GSTIN, anchored sections, clear per-invoice raw stage, separate warning date or reliable receipt-driven action. The blocked clock can display a placeholder due date. |
| Settings and About | `app/settings/page.tsx` supports reader, supplier, class, trader, registration flag, as-of, rate, refresh and apply. `app/api/rates/rbi/route.ts` and `lib/rbi-rates.ts` bound the parsed rate, cache and fall back. `engine/dates.ts` defaults to India time. | No Udyam number, exposed supplier GSTIN field, appearance, access management or reset confirmation. Rate provenance and retrieval time are not saved with the applied value. Settings says UTC, dashboard says IST and the provider memoizes today at mount. `app/about/page.tsx:53` claims localStorage only. Shell says all scans go to Gemini even in local mode. Explain actual storage, transfers, retention and stage rules. |

### Verification log

Ran 30 Dec 2026 with Node 24.12.0. Used a separate build copy without environment files, service keys, previous build or installed dependencies. The initial PowerShell location change failed before npm ran, which cleared workspace dependencies. Reinstalled 596 packages there from the existing lockfile with scripts disabled. Repeated the install separately in the isolated copy. No application source, package manifest, lockfile, seed or schema changes were made for this audit.

| Command or check | Outcome |
|---|---|
| `git status --short --branch`, `git rev-parse --short HEAD` | Main ahead 24, behind 1 against its local tracking ref. Preserved working changes. |
| `npm.cmd ci --ignore-scripts --prefer-offline --no-audit --no-fund` | Passed after cache permissions were available. No dependency vulnerability audit in this run. |
| `npm.cmd test` | 15 files passed, 91 tests passed, one skipped in `tests/engine-properties.test.ts` pending CA fixtures. Workspace and provider tests use mocks. |
| `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build` | All passed after resolving sandbox path restrictions. Next 15.5.31 production build. |
| `node samples/v1/verify.mjs` | Passed 39 fixture images, three CSVs, two payments, eight buyers and stages 0–4. Fixture consistency is separate from OCR. |
| `npm.cmd run start -- --hostname 127.0.0.1 --port 3197` | Isolated server started and was stopped after verification. |
| `uv run --no-project --with playwright python tmp/judge_entry.py`, then the same command for `tmp/document_preview.py` and `tmp/draft_review.py` | Three passed in fresh Edge contexts. Temporary copies of `tests/manual/` used port 3197 and blocked RBI fetches. The preview script mocks extraction and tests **absence** of preview. |
| `node audit.mjs`, `node tmp/local.mjs`, `uv run --no-project --with playwright python tmp/review.py` and `uv run --no-project --with playwright python tmp/more.py` | Additional temporary probes in the isolated copy, with scenarios and results above. Browser-compatible Node FormData succeeded for all images after PowerShell multipart requests returned 500. Cause of the multipart difference remains open. These probes are separate from the 91 passing tests. |

**Still unverified** — connected Firebase, Supabase policies and concurrent real sessions, Gemini extraction and writing, live PDF processing, live rate source, restoration, long-term isolation, specialist-approved figures, full keyboard/contrast/zoom and print acceptance. No external handoff, deployment or filing was performed. The supplied materials do not establish current law or the applicable rate.

**Next action** — add failing automated cases for the observed amount, destination, import and receipt mismatches, then implement the [ordered roadmap](DEVELOPMENT_ROADMAP.md#first-changes). Keep earlier entries below as dated evidence only.

---

## Historical baseline and reruns

**Checkpoint · 29 Dec 2026, India · Evidence baseline e88ce8c**

The owner wants the complete 155-point scope. The current application is an earlier browser-local MVP. It has seven page routes, six API route files and nine test files. Firebase Auth is optional. Supabase persistence, verified ownership, immutable case history, reply capture, promise matching, linked complaints, performance proof and full deletion are outstanding.

## What to trust

| Evidence | Status |
|---|---|
| GitHub and archive | Development main e88ce8c matches the local main. Personal main 9dedc17 contains a separate README change. Their unique commit counts are 24 and 1. |
| Fixtures | 12 public PDF invoice numbers, filenames and principal amounts matched seed records. Fixed reference date is 2026-12-22. |
| Historical tests | Dec 27 report records 60 passes and one skipped CA fixture, typecheck clean, lint failed and nine dependency findings. Not rerun here. |
| Release | No current clean build, browser replay, live service verification, deployment, registration or submission receipt established. |
| Audit | 155 points mapped to 21 original capabilities. 26 issues and 25 test scenarios. No original artifacts edited. |

## First work queue

1. Owner handles key replacement, usage review, public asset containment and event clarification. Do not distribute the ZIP. Retain both Git tips.
2. Single implementation agent starts from a sanitised copy of development main and captures clean baseline results. Use README instructions. Reproduce T08 and T13 before editing.
3. Fix message scope and approval expiry. Test the exact outgoing body and both channels. Review financial policy separately with a CA before changing interest conventions.
4. Add private storage, account erasure and usage caps before public AI use. Introduce immutable record IDs before reply and complaint features.

## Unresolved decisions

- Confirm canonical repository, registered challenge, submission cutoff and authorised public material.
- Reconcile the original six delayed buyers with the eight-buyer regression set.
- Approve dated payment allocation, rate sources, month boundaries, accepted evidence and tax wording with reviewers.
- Define interest-share denominator, promise matching rules, neutral ranking when data is insufficient and retention limits.

At each handoff update this file with date, SHA, exact tests, failed checks and next task. Keep detailed records in the tracker. Preserve unresolved history in the decision log. No parallel handover file should override evidence silently.

## Phase 0 cleanup & local baseline rerun (29 Dec 2026)

- **Branch / Commit:** `main` @ `e88ce8c` (`main...origin/main [ahead 24, behind 1]`, `astra/main` @ `e88ce8c`).
- **Scope of Phase 0:** Workspace cleanup and documentation consolidation only. No product features added, no application bugs fixed, no source code modified, no commits pushed, no Git history rewritten.
- **Canonical docs active:** `README.md`, `AGENTS.md` (with minimal `GEMINI.md` compatibility stub), `docs/PROJECT_DOCUMENTATION.md`, `docs/V1_REQUIREMENTS.md` (F001–F155 across 15 modules, C01–C21), and `docs/PROJECT_STATE.md`.
- **Live baseline checks (Node `v24.12.0`, npm `11.6.2`):**
  - `npm test`: exit `0` — 9 test files passed, **60 passed | 1 skipped** (CA golden stub in `tests/engine-properties.test.ts`).
  - `npm run typecheck`: exit `0` — 0 errors.
  - `npm run lint`: exit `1` — failed (`eslint` is not installed).
  - `npm audit --json`: **9 vulnerabilities** (`moderate: 4`, `high: 2`, `critical: 3`).
- **Known recovery defects preserved (NOT fixed in Phase 0):**
  1. **T08 · Payment date timing** — Future receipts incorrectly reduce historical principal (`src/engine/interest.ts`).
  2. **T13 · Overdue scope in drafts** — Future invoices (e.g., `demo-b03` invoice `012`) can be included in overdue reminders (`src/app/buyer/[id]/page.tsx`, `src/app/api/drafts/email/route.ts`).
  3. **T21 · Grounding guard identifiers** — Guard can reject legitimate sample invoice identifiers (`src/lib/guards.ts`).
  4. **T14 · Stale draft approval** — Previously approved draft handoff links can remain enabled after a payment changes the balance (`src/app/buyer/[id]/page.tsx`).
- **Sensitive items requiring owner action (untouched in place / tracked in Git):**
  - `.env.local` and `reclame-ai-2204-firebase-adminsdk-fbsvc-a64fb3657c.json` exist locally (gitignored, not duplicated into archive).
  - `sample data/Fulminare.vcf` is tracked in Git (`e88ce8c`) and left untouched in place pending owner review.
  - Legacy `dump/local-01..07-*.pdf` were moved out of the active workspace to the private recovery archive, but remain in Git history pending owner review for synthetic vs real data.
- **External recovery archive:** `D:\MY space\hackathons\Reclaim-AI-Recovery-Archive` (contains verified backup, `git bundle`, archived docs/prompts/assets, and cleanup reports including historical issue catalog from archived `10-KNOWN_ISSUES.md`).
- **Immediate next task:** Review `SECURITY_REVIEW.md` in the recovery archive and handle credential/PII items; then begin T13 (message overdue scope across email and WhatsApp) as the first code recovery task on a feature branch.

## Synthetic demo kit · 29 Dec 2026 · working tree on e88ce8c

- F008, F012, F019–F026 and F127 fixture preparation. The [demo guide](../samples/v1/README.md) maps inputs to T01–T22. This does not establish V1 acceptance.
- Archived all 12 public PDFs and the original seed under `samples/archive/e88ce8c/`. Switched the picker and seed filenames to PNG. Kept the eight buyers, 12 invoice facts and two receipts unchanged. The six-buyer CSV is an alternative. Use a fresh synthetic workspace at 2026-12-22. Older saved records may reference archived PDFs.
- `node samples/v1/verify.mjs` passed on Node 24 with a module type warning. Verified 39 PNG fixtures, three CSV imports, stages 0–4 and Crestline's ₹82,600 open and ₹61,360 overdue. `git diff --check -- src` passed with a line-ending warning. Inline Python checks verified PNG decoding, guide links, 63 ZIP entries and byte equality against Git for all archived PDFs and the seed. A text comparison initially failed due to newline normalisation. Direct byte comparisons passed.
- The optional PDF tooling install stalled and was stopped. New documents are PNGs. Full Vitest, build, browser, live extraction and service checks were not run. The additional nine invoices, seven supporting records and eleven replies are separate fixtures. No payment, approval or drafting logic changed.
- Next verify the picker in a fresh isolated browser and reproduce T13 on both channels before implementing the roadmap repair. Keep T08 in a separate review.

## Overdue reminder scope · 29 Dec 2026 · working tree on e88ce8c

- T13, F082–F084 and F091. Added a pure overdue selector and shared draft context for both channels. Buyer-wide balances remain unchanged. T08 receipt timing, T14 approval expiry and T21 validation remain separate.
- In a credential-free copy under `.cache/live3100`, ran `npm ci --ignore-scripts --prefer-offline --no-audit --no-fund --fetch-retries=1` then `npm run dev -- --hostname 127.0.0.1 --port 3100`. Google Fonts timed out and Next used fallback fonts. Sync subsequent source edits into that copy before testing.
- `npm test` baseline 60 passed, one skipped. `npm test -- tests/draft-context.test.ts` failed three cases against extracted original logic and passed all three after repair. Fixed initial unchecked indexing errors. Final `npm run typecheck` passed and `npm test` passed 63 with one accountant fixture skipped. `npm run lint` failed because ESLint is missing.
- `python -u .cache/check3100.py` with fresh Edge profiles. Initial picker timeout cleared on retry. Verified 12 PNG choices and Crestline on 22 Dec. Both requests changed from ₹82,600 and two invoices to ₹61,360 for 006 only. Fallback bodies excluded 012. T21 still blocks handoff. No messages sent. Production build, model responses and live authentication unverified.
- Next check ranking semantics under F058 and address approval expiry and identifier validation separately.

## Connected development and offline OCR · 29 Dec 2026 · working tree on e88ce8c

- F001–F005, F019–F026, F034–F036, F082–F084, F092–F097, F146–F150, F154. Changes are partial V1 coverage. The local demo runs at 127.0.0.1 port 3100. The separate connected development process on port 3101 uses authorised development configuration and a process-only judge flag. Neither is deployed. Sync files into these isolated copies before further checks.
- Added local English OCR for supported images when model extraction fails, source quotes, stale upload protection and manual fallback. PDF extraction still depends on Gemini or manual entry. Added exact reference handling and expiry of drafts and approvals after context changes. Kept handoff manual. Separately fixed T08 receipt visibility without changing interest allocation or rounding.
- Added a Firebase-token Supabase REST adapter, revision checks and an unapplied RLS migration. Judge sessions use tab storage when authenticated. The private database hostname repeatedly failed DNS resolution. No migration, real storage isolation, erasure or remote persistence verified. Next restore the development URL, configure Firebase third-party authentication, review the migration and test separate synthetic owners.
- Regression evidence in clean copies. `npm test -- tests/draft-guard-seed.test.ts` went from 14 failures to 14 passes. `python tests/manual/draft_review.py` reproduced a stale link then passed for both channels. `npm test -- tests/receipt-date.test.ts` went from one failure to two passes. `npm test -- tests/llm.test.ts` reproduced repeated timeout budgets then passed four tests.
- `python -u .cache/verifyocr.py` compared eight fields on each of 12 synthetic PNGs against the local endpoint. All matched. `python -u .cache/cloudcheck.py` exercised Firebase anonymous sign-in, Gemini extraction and email with synthetic records. Initial judge denial was expected with the default flag. The owner approved the process-only override. A separate route probe used mocked session authorization and real Gemini for WhatsApp. Email model failures also exercised template fallback. No external messages sent.
- Release checks used `npm ci --ignore-scripts --offline --no-audit --no-fund` followed by installing local IBM Plex font packages and compatible ESLint tooling. `npm run typecheck` passed, `npm test` gave 85 passes and one skipped accountant fixture. `npm run lint` passed with two image warnings. ESLint 9 carries an upstream deprecation warning. `npm run build` and `npm run start -- --hostname 127.0.0.1 --port 3102` passed before the final timeout change. `python -u .cache/checkrelease.py` verified the production picker and both guarded templates. Port 3102 was stopped for the final rebuild.
- Final `npm run build` passed after shared deadlines. The repeat `python -u .cache/cloudcheck.py` verified authenticated Gemini extraction and a guarded email template after model timeout. Live drafting latency remains variable.
- Keep tests synthetic. Full V1 and public readiness remain open, including usage quotas, retention, private original files, case history, replies, complaint and evaluation flows. F058 ranking and historical interest policy still need owner review.

## Supabase connection follow-up · 29 Dec 2026 · working tree on e88ce8c

- The owner updated development credentials and authorised backend integration. Corrected the gitignored `.env.local` project URL to its origin because it contained an extra `/rest/v1/` path. The configured project now responds.
- Confirmed `public.reclaim_workspaces` is absent with both publishable and server keys. The migration in `supabase/migrations/202612290001_private_workspaces.sql` has not been applied. No database password, management token or SQL execution connection is configured. The browser dashboard interface was unavailable in this environment. Remote persistence and two-owner RLS verification remain blocked on migration access.
- Fixed the workspace adapter so a failed write can be retried. `npm test -- tests/workspace.test.ts` passed four tests and `npm run typecheck` passed in the isolated release copy. Root `npm run typecheck` remains blocked by the original checkout's stale dependency installation.
- Next apply the reviewed migration to the development database, verify Firebase Third-Party Auth and run the synthetic two-owner isolation and write/reload tests before calling private storage complete.

## Supabase workspace verification · 29 Dec 2026 · e88ce8c working tree

- F001–F005. Verified the configured MCP project and empty public schema. Applied `supabase/migrations/202612290001_private_workspaces.sql` via MCP. Transactional SQL checks verified owner insert, update and read, blocked cross-owner access and judge visibility, then rolled back.
- Ran `node --env-file=../../.env.local` from the isolated connected copy with a synthetic Firebase Admin and REST test. Owner POST returned 201. Second account GET and PATCH returned zero rows. Owner GET returned revision 1. One anonymous test account, two password test accounts and one synthetic workspace were retained. The test assigned the authenticated role using the Admin SDK. Next verify browser sign-up, automatic role sync, save and reload in the app.

## Judge and private entry · 30 Dec 2026 · e88ce8c working tree

F001–F005, F008–F009, F011, F016–F017. New judge sessions open empty. Sample loading is explicit, demo controls are judge-only, and temporary data stays in tab storage. New private accounts have blank supplier contact details. The payment form now follows the hydrated reporting date and buyer receipt changes invalidate approval.

- `python tests/manual/judge_entry.py` failed on the old automatic load, then passed locally and with `python tests/manual/judge_entry.py http://127.0.0.1:3101`. Refresh, reset and absence of private workspace requests verified.
- `python -u .cache/check-private.py` verified synthetic account creation, private buyer save (201), reload, sign-out and entry into an empty judge workspace. The development accounts and synthetic private buyer were retained.
- `python tests/manual/draft_review.py` passed through /login after a transient homepage timeout. Both homepages subsequently returned 200 and displayed the expected entry buttons. In the isolated release copy `npm run typecheck` passed, `npm test` returned 86 passes and one skipped accountant fixture. Lint reported two image warnings. No new production build. Next verify expiry across browser sessions.

## Invoice preview · 30 Dec 2026 · e88ce8c working tree

F019–F020. A failed second sample download left the first preview and review fields visible. Replacement and explicit removal now clear both and invalidate late extraction results. The local Edge regression `python tests/manual/document_preview.py` reproduced the stale image before the fix and passed after it on port 3100 using synthetic PNGs and mocked extraction. Full preview, Escape and removal checked. In the isolated copy, `npm.cmd --prefix .cache/release-check run typecheck` passed, `npm.cmd --prefix .cache/release-check test` gave 86 passes and one skip, and `npm.cmd --prefix .cache/release-check run lint` gave two image warnings. Next check PDF replacement, drag and drop and connected browser behavior. No new release build.

## Invoice drop and replacement · 30 Dec 2026 · e88ce8c working tree

F019–F020. The upload label promised drag and drop but ignored dropped files. Both picker and drop now check file count, size and header before replacing the current review. Ran `npm.cmd --prefix .cache/live3100 run dev -- --hostname 127.0.0.1 --port 3100` and `python tests/manual/document_preview.py`. Edge failed on PDF replacement before the fix and passed after it. The test checked both PDF frames, replacement with a dropped PNG, and rejection of a malformed PNG with the previous image retained. Extraction was mocked. The three isolated npm checks above returned the same results. Live OCR and connected account checks remain open.

## Preview removal · 30 Dec 2026 · e88ce8c working tree

F019–F020. At owner request, removed embedded previews, the modal and quote viewer links. Kept the filename, clear action and source quotes. The existing server on port 3100 returned 200. `python tests/manual/document_preview.py` passed for samples, PDF and image selection, removal, replacement and invalid files with mocked extraction. `npm.cmd --prefix .cache/release-check run typecheck` passed. Live OCR was not exercised.

## Configurable invoice extraction · 30 Dec 2026 · e88ce8c working tree

F019–F025, F142, F149. Settings saves the workspace reader, including local image OCR only. GET /api/invoices/extract reports key presence only. Automatic Gemini calls share time between models. An invoice reference with quote or quoted invoice date and total are required for prefill. This heuristic is not a full document classifier.

In the isolated release copy, `npm.cmd --prefix .cache/release-check test -- tests/invoice-api.test.ts` failed four checks before implementation and passed all four afterward. `npm.cmd --prefix .cache/release-check test` passed 91 with one accountant skip. `npm.cmd --prefix .cache/release-check run typecheck`, `npm.cmd --prefix .cache/release-check run lint` and `npm.cmd --prefix .cache/release-check run build` succeeded. The isolated copy retained an unused preview component with an image lint warning.

In-memory Python/Edge checks on 3100 verified key absence, local selection across reload and real OCR. Multipart POSTs against the local extraction route matched 168 expected values across 21 invoice images. All 11 reply images returned 422. Seven supporting images fell back to manual entry with 503. The earlier configured Gemini PNG and PDF probes timed out. Next start the connected server with the replacement key and verify model access, live PDFs and images. Port 3100 uses an isolated copy without the root environment.
