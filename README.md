# Reclaim AI

**Know what to ask for today.** Reclaim helps Indian micro and small suppliers check overdue invoices, compare them with receipts and review a follow-up before sending it themselves.

[Walkthrough](submission/PRODUCT.md) · [Research and launch notes](submission/EVIDENCE.md) · [MIT license](LICENSE)

![Reclaim recovery dashboard with synthetic records](submission/media/02-dashboard.png)

## Try it locally

Use Node.js 22 or newer and npm. Start with a clean source copy and no environment files or credentials. Run these commands in the project root.

```sh
npm ci --ignore-scripts
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Open [Reclaim on this PC](http://127.0.0.1:3001) and choose **Try Demo**. If shown, select **View 22 Dec 2026**, then **Check Crestline evidence**. The buyer has ₹82,600 open. Only ₹61,360 is overdue. Inspect invoice 006 and compare it with 012. Review a promise, generate a draft and record ₹10,000 against 006. The earlier draft expires. The new amount is ₹51,360.

The demo uses fixed synthetic replies and tab storage. Exit clears the demo. The local dashboard uses IndexedDB in the current browser profile. Clearing site data removes local records. Keep all testing synthetic.

## How it works

```mermaid
flowchart TD
  A[Next.js workspace] --> B{Storage mode}
  B --> C[Synthetic tab]
  B --> D[Local IndexedDB]
  B --> E[Personal account]
  E --> F[Firebase session and token checks]
  F --> G[Supabase owner-only storage]
  A --> H[Review invoices, receipts and replies]
  H --> I[TypeScript engine in integer paise]
  I --> J[Overdue breakdown and evidence]
  J --> K[Reviewed draft and manual handoff]
```

Browser OCR suggests image fields. Enter PDF details manually. A deterministic engine calculates balances and local templates prepare drafts. A promise never records payment. Signed-in users can request optional server analysis of one reply. Online analysis and live cloud access require separate configuration and have no role in this demo. Every Firebase email and password account opens its own dashboard. Buyers, invoices, receipts and settings stay with that account. There are no invitations or shared workspaces.

For cloud storage, configure Firebase and Supabase as in `.env.example` and enable Firebase third-party authentication in Supabase. The default `RECLAIM_STORAGE=personal` uses the owner-only table from `202612290001_private_workspaces.sql`. For a fresh personal database use only this migration. The later ledger migration revokes direct table access. See [storage operations](supabase/LEDGER_OPERATIONS.md) before changing an existing installation.

## Verify

For hosted AI set server-only `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for a Redis database supporting EVAL. Each accepted online request reserves one user and global slot for the UTC day. Production and Vercel disable online calls if the shared store is unavailable. Local development without Redis uses process counters. Local OCR and verified templates remain available.

Run `node scripts/export-source.mjs` to prepare a fresh source directory under .cache. Review the contents and media before publication. The original Git history contains private files and must stay private.

```sh
npm test
npm run typecheck
npm run lint
npm run build
npm run start -- --hostname 127.0.0.1 --port 3216
```

For optional standalone packaging set `RECLAIM_STANDALONE=1` at build time and use the generated server with its static and public assets. The default start command serves the successful build locally. Set `RECLAIM_WEB=1` before starting to exercise website mode. With Python Playwright and Edge installed, run `python tests/manual/phase_f.py 3216` in another terminal. See [release evidence](submission/EVIDENCE.md) for tested boundaries.

## Scope and contributions

Built for Irys Prove & Build, Challenge 02. [Stateful Swarms](https://github.com/dl1683/irys-stateful-swarms) inspired the shared case history. No Irys integration is claimed. Interest estimates and legal assumptions await independent accountant review. Reclaim never sends automatically or files a complaint.

Use a focused pull request with a synthetic reproduction, expected result, regression test and known limitations. Keep the engine independent of React, databases, network calls and models. Preserve original evidence and keep future receipts out of past balances. Share sensitive reports privately with the maintainer. Exclude credentials and real records from code, logs and issues. Preserve the MIT notice.
