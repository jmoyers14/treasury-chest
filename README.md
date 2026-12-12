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

If Treasury published a new curve after your page loaded, the order isn't
placed. The ticket shows "Rates updated: 3M is now 4.41%. Confirm?" with the
new curve already on screen. **Confirm** places it at the new yield; **Cancel**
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

Depth is in [`docs/architecture.md`](docs/architecture.md) (domain model,
layers, data model, order flow), [`docs/ux.md`](docs/ux.md) (screens, states,
copy) and the [clickable
prototype](https://claude.ai/artifact/VLYYd7CBBEi1JmGw1sQSCR).

**The server prices every order.** The client sends the term, the amount, the
id of the curve it showed, and an idempotency key. It never sends a yield or a
user id: the yield is read from the database and the user comes from the
session. A client can't name its own price or place an order for someone else.

**Curves never change; a revision is a new curve.** Each stored curve
(snapshot) records the market date and when we fetched it. If Treasury revises
a day, ingestion stores a new snapshot rather than editing the old one, so an
order always points at the exact numbers that priced it. When the curve the
client showed is no longer the latest, `orders.place` returns 409 with the
latest curve, and the ticket asks inline (not in a modal, so the order stays in
view) before resubmitting.

**Idempotency keys make submits safe to retry.** The client makes a key when
the user submits, reuses it for retries, makes a new one when the term or
amount changes or after a 409 confirm, and clears it on success. The server
checks for `(user, key)` first, so a retry returns the original order even if
rates moved since; the same key with a different term or amount is a 400. A
`UNIQUE (user_id, idempotency_key)` constraint backs it up.

**Transactions run on one synchronous SQLite connection.** better-sqlite3 is
synchronous and Node runs one piece of JavaScript at a time, so between `BEGIN`
and `COMMIT` no other request can run. That makes check-then-insert (an
existing order for this key, the email already taken at signup) race-free with
no retry-on-conflict path. Services open transactions through a small
`Transaction` port, `run(work)`; nested runs become savepoints, so a
repository can make its own multi-row write atomic and still join a service's
transaction. It isn't a Unit of Work: it tracks no changes, it just runs a
function between `BEGIN` and `COMMIT`. On Postgres with a connection pool,
`run` would have to hand the callback repositories bound to its connection,
`run((repos) => …)`.

**Ingestion is a plain job.** `IngestionService.run()` fetches (two years on an
empty database, otherwise from the latest stored month through the current
one, which re-fetches the current month so revisions are seen), validates each
day, and stores new and revised days in one transaction. The network call
happens before the transaction, never inside it. It runs on server start, from
`npm run ingest`, and from `curves.refresh` (the curve card's first-run load
and its Retry); overlapping runs share one in-flight promise. There's no timer,
because Treasury publishes once a day, and no offline fallback.

**Money is integer cents and yields are integer basis points.** Floats are never
stored. Treasury's percent values become bps once,
in the feed adapter (`Math.round(pct * 100)`), and become `4.37%` or
`$5,000,000` only in the formatters.

**Layers and dependency injection.** The API is routers (validate input,
resolve the user, call one service method, map domain errors to tRPC codes),
services (business rules and transaction boundaries), data access
(repositories), and integrations (ports for Treasury, the clock and logging,
each with one adapter). Dependencies point down only. Each piece is an
interface plus an implementation, wired with tsyringe in one composition root,
`packages/api/src/container.ts`. Tokens are explicit strings and every
constructor parameter has an `@inject(TOKEN)`, because tsx and Vitest compile
with esbuild, which doesn't emit the decorator metadata tsyringe would need to
infer types. Tests build their own container and swap only the ports.

**Auth.** Passwords are hashed with scrypt from `node:crypto`. A session is an
HS256 JWT (8 hours) in an `httpOnly`, `SameSite=Lax` cookie, `Secure` in
production. There's no CSRF token: with `SameSite=Lax` the browser doesn't send
the cookie on cross-site POSTs, and every tRPC mutation is a POST (queries are
GETs with no side effects). A failed login says "Invalid email or password"
for both an unknown email and a wrong password, and an unknown email is still
checked against a dummy hash so response time doesn't reveal which emails
exist.

**`common` is the only code `web` and `api` share.** It holds `TERMS`, the Zod
inputs (order placement, signup) that both the form and the router validate
with, estimated interest, the money/yield/date formatters, and the date helpers.
`web` takes nothing from `api` but the `AppRouter` type, so no server code can
reach the browser bundle.

## Project layout

```
packages/
  common/   TERMS, Zod inputs, estimated interest, formatters, date helpers
  api/      Fastify + tRPC + SQLite (better-sqlite3), run from source with tsx
    src/routers/       tRPC edges
    src/services/      business rules and domain errors
    src/data-access/   schema.sql, repositories, Transaction
    src/integrations/  ports and adapters (Treasury XML, Clock, Logger)
    src/container.ts   composition root
  web/      React + Vite + Tailwind + TanStack Query + Recharts
docs/
  architecture.md   domain model, layers, data model, flows
  ux.md             screens, states, copy; links the prototype
  coding-style.md   naming and code conventions
  review-prompt.md  the brief the PR reviewer works from
```

## Testing

`npm test` runs Vitest in every package. API tests build a child container
with a real in-memory SQLite database, real repositories and a real
`Transaction`; only the ports are swapped: a fixed clock, a recording logger, and a
curve source that feeds saved Treasury XML through the production parser. Nothing touches
the network, and nothing mocks a repository. Router tests drive the real
Fastify server with `inject()` and check the actual `Set-Cookie` headers.

Covered, through public service methods and procedures:

- **Orders:** a stale quote is a 409; the same idempotency key twice gives one
  row and the same order; the same key with a different amount is refused; a
  term missing from the curve is refused; rates older than 3 business days are
  refused, but Monday with Friday's rates is fine; one user can't see another's
  orders.
- **Ingestion:** the same feed twice stores one snapshot per day; a revised day
  becomes a new snapshot, and an order against the old one is a stale quote; a
  missing term stores no point (never a zero); invalid days are dropped; which
  months get fetched (including New Year's Eve in New York vs UTC); overlapping
  runs share one fetch; an unreachable Treasury is a 502.
- **Auth:** login sets the cookie with the right flags; a wrong password and an
  unknown email look identical; missing, tampered and expired tokens are
  rejected; signup rejects a taken email in any case.
- **Shared:** the SQL `CHECK` list of terms matches `TERMS`, the formatters,
  and the chart's y-axis domain.

`npm run typecheck`, `npm run lint` and `npm run format:check` run the other
checks.

## What I cut and why

- **Signup says when an email is already registered.** Create account answers a
  taken email with "An account with that email already exists.", so anyone can
  check which emails have users (Sign in, by contrast, gives one message for an
  unknown email and a wrong password). That's fine for a demo with made-up
  users. The safer flow answers every signup the same way ("Check your email to
  finish") and emails the address owner instead, which needs email delivery
  and verification, both cut here.
- **Real execution, fills and settlement.** Orders are recorded with status
  `submitted`; `filled` and `cancelled` exist in the schema for when execution
  does.
- **Live or intraday quotes.** There's no free official real-time source.
- **An offline fallback.** A curve bundled with the code would be stale by the
  time anyone ran it, and the 3-business-day rule would refuse orders against
  it. The Quick start says the first run needs internet instead.
- **A scheduler.** Treasury publishes once a day, so startup, `npm run ingest`
  and Retry are enough locally.
- **Rate limiting.** A local demo has no traffic to throttle. Production would
  limit login and signup at the gateway.
- **CSRF and refresh tokens.** `SameSite=Lax` covers CSRF here (see Design
  notes), and an 8-hour session that ends in a re-login suits a desk shift.
- **Multiple banks and roles.** Every user is a desk user of one bank.
- **Postgres.** One SQLite file means no Docker and no setup.
- **Deploying.** Reviewers run it locally from this README.

## What I'd do next

- **Postgres**, with `Transaction.run` handing the callback repositories bound
  to its connection, and unique-constraint handling where one process no longer
  serializes requests.
- **A daily scheduler** for ingestion, with alerting when a fetch fails or the
  curve goes stale.
- **A live quote at execution and real fills**, moving orders from `submitted`
  to `filled` or `cancelled`.
- **Async scrypt or Argon2**, so hashing doesn't block the event loop.
- **CSRF tokens and refresh tokens.**
- **A holiday calendar** for the staleness rule.
- **Deployment.**

## How it was built

The docs came first: the architecture, the coding style, the UX spec and
prototype, and the reviewer's prompt. Then each chunk of work was built on its
own branch by an agent and reviewed against those docs by another agent before
merge. The history uses merge commits, so each PR reads as a unit.
