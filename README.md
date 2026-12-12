# Treasury Chest

A tool for a bank's liquidity desk. It shows today's US Treasury yield curve,
lets you place an order for a term and amount priced off that curve, and lists
your past orders. Orders are recorded, not executed.

Demo video: <link>

## Quick start

Needs Node 22.12+ (see `.nvmrc`). No accounts, keys, `.env` or Docker.

```sh
nvm use        # or: fnm use
npm install
npm run dev
```

Open http://localhost:5173 and click **Use demo** on the Sign in screen (it
fills `demo@modernfi.test` / `demo1234`), then **Sign in**. Or use **Create an
account** to make your own.

- **The first run needs internet.** After it starts, the API fetches the
  Treasury's daily par yield curve in the background: two years for an empty
  database, then only the months since the latest stored day. On a fresh clone
  the curve shows a loading state until that finishes. There is no offline fallback: if Treasury
  can't be reached, the curve card says so and offers Retry.
- API: http://localhost:3000 (`/health`, tRPC at `/trpc`). The web dev server
  proxies `/trpc` to it.
- Database: `data/app.db` at the repo root, created on first run. Stop the app
  and delete it to reset. The demo user is recreated on startup.
- Sessions last 8 hours. Without a `JWT_SECRET` in `.env`, the API generates
  one at startup, so restarting it signs everyone out. Other optional settings
  (`PORT`, `DATABASE_PATH`) are in `.env.example`.

| Command                | What it does                            |
| ---------------------- | --------------------------------------- |
| `npm run dev`          | API (tsx watch) and web (Vite) together |
| `npm test`             | Vitest in every package                 |
| `npm run ingest`       | One ingestion run against `data/app.db` |
| `npm run typecheck`    | `tsc --noEmit` in every package         |
| `npm run lint`         | Biome (`useBlockStatements` only)       |
| `npm run format:check` | Prettier, check only (`format` writes)  |

## Using it

Everything is on one screen: the curve, a **New order** ticket and **Order
history**.

1. Pick a term by clicking its column on the curve or choosing it in the
   ticket's Term list. Each option shows that term's yield.
2. Enter an amount, or use a shortcut ($1M, $5M, $10M, $25M). The ticket shows
   the indicative yield and the estimated interest.
3. Click **Place order**. The order appears at the top of history with the
   yield and the curve date that priced it, marked **Submitted**.

If the curve changed after your page loaded (Treasury published a new close or
revised the one you saw), the order isn't placed. The ticket shows "Rates
updated: 3M is now 4.41%. Confirm?" with the new curve already on screen. **Confirm** places it at the new yield; **Cancel**
keeps the form on the new curve without placing anything.

## Assumptions

- **An order is the bank buying Treasuries** of one term and amount at the
  displayed yield.
- **Orders are recorded, not executed.** No broker, no settlement. In
  production an order would route to a broker and settle T+1.
- **Yields are the Treasury's end-of-day par curve, treated as indicative,** like
  a bank's daily rate sheet, not a live quote. There's no free official
  real-time source. Production would use a market-data vendor and take a live
  quote at execution.
- **Each order stores the curve and the yield that priced it,** so history
  shows what the user agreed to even after Treasury revises a day.
- **Estimated interest is simple interest**:
  `amount × yield × years(term)`. Bills are really sold at a discount and
  notes and bonds pay coupons; the label says "estimated".
- **Rates are stale after 3 New York business days.** A business day is a
  weekday; there's no holiday calendar, and 3 days absorbs a holiday next to a
  weekend. Orders against stale rates are refused.
- In a deposit-network setting, the same curve would serve as the benchmark for
  term placements between banks. That's not built.

## Design notes

The full reasoning is in [`docs/architecture.md`](docs/architecture.md); screens
and states are in [`docs/ux.md`](docs/ux.md) and the [clickable
prototype](https://claude.ai/artifact/VLYYd7CBBEi1JmGw1sQSCR).

- **The server prices every order.** The client sends a term, an amount, the id
  of the curve it showed and an idempotency key, never a yield or a user id. The
  input schema is strict, so a request that sends either is a 400.
- **Curves never change.** A Treasury revision is stored as a new curve, so an
  order always points at the numbers that priced it. If the curve moved since
  the page loaded, the order is refused with a 409 and the user confirms the
  new yield.
- **Integer cents and basis points.** No floats are stored.
- **SQLite on one synchronous connection.** No request can interleave inside a
  transaction, so check-then-insert is race-free without retries. Postgres
  would change that.
- **Ingestion is a plain job** run on startup, by `npm run ingest`, or from the
  UI's Retry. There's no scheduler.

`npm test` runs against a real in-memory SQLite database and saved Treasury XML,
with no network.

## What I'd do next

- Postgres
- A daily ingestion scheduler with alerting
- A live quote at execution, and real fills
- Async scrypt or Argon2
- CSRF and refresh tokens
- A holiday calendar for the staleness rule
- Deployment

## How it was built

TODO: in your own words.
