# Architecture

## The product in one paragraph

A bank's liquidity desk opens the app and sees today's **yield curve**, the
US Treasury's published yields for every **term**, plotted by term. The user
picks a term and an amount and submits an **order**, which is priced at that
term's yield on the curve the user was looking at. The order is recorded, not
executed. Below the form, the user's **order history** shows every order they
have submitted, newest first, with the yield and the curve date that priced
it.

## Domain model (the core design rule)

- **Yield:** the annual return for lending to the US government for a given
  term. Treasuries are the risk-free benchmark that other rates are priced
  against.
- **Term** (also called the **tenor**): time to maturity. We use every term the
  Treasury feed publishes, in this order: `1M`, `1.5M`, `2M`, `3M`, `4M`, `6M`,
  `1Y`, `2Y`, `3Y`, `5Y`, `7Y`, `10Y`, `20Y`, `30Y` (14 terms). This list,
  `TERMS`, lives in `common` and is the single source of truth.
- **Yield curve:** **one day's** yields, with term on the x-axis and yield on the
  y-axis. The x-axis is never calendar dates. To compare days, overlay one curve
  per day.
- **Snapshot:** one stored curve. It records `asOf`, the market date the rates
  are for (the close), and `fetchedAt`, when we captured it. **A snapshot never
  changes once written.** If Treasury revises a day, ingestion writes a new
  snapshot with the same `asOf` and a later `fetchedAt`.
- **Latest snapshot:** the one with the highest `asOf`, ties broken by the
  highest `fetchedAt`.
- **Order:** the bank buying Treasuries of one term and amount at the yield on
  the latest snapshot. Orders are **recorded, not executed**: there is no
  broker and no settlement. Each order stores the snapshot that priced it and a
  copy of the yield it got.
- **Rate model:** Treasury publishes the par yield curve once per business day,
  after the close. The app treats the latest close as an **indicative rate**,
  like a bank's daily rate sheet, not as a live quote.

**The server prices every order.** The client sends the term, the amount, the
id of the snapshot it showed the user, and an idempotency key. It never sends a
yield or a user id. The server reads the yield from the database, and refuses
the order if the snapshot the client showed is no longer the latest
(`StaleQuoteError`).

## System diagram

```mermaid
flowchart LR
  subgraph web["web: React + Vite"]
    direction TB
    login["Sign in"]
    chart["Curve chart"]
    form["Order form"]
    history["Order history"]
  end

  subgraph api["api: Fastify + tRPC (Node 22)"]
    direction TB
    subgraph routers["Routers"]
      direction LR
      authR["auth"]
      curvesR["curves"]
      ordersR["orders"]
    end
    subgraph services["Services"]
      direction LR
      authS["AuthService"]
      curveS["CurveService"]
      orderS["OrderService"]
      ingestS["IngestionService"]
    end
    subgraph dataAccess["Data access"]
      direction LR
      repos["Repositories<br/>users · curves · orders"]
      tx["Transaction"]
    end
    source["TreasuryXmlSource<br/>(CurveSource port)"]
    triggers(["startup · npm run ingest"])
  end

  common[["common<br/>TERMS · estimated interest<br/>formatting · Zod inputs"]]
  db[("SQLite<br/>data/app.db<br/>users · orders<br/>curve snapshots + points")]
  feed["Treasury feed<br/>daily par yield XML"]

  web <-->|"tRPC over HTTP<br/>(AppRouter type only)"| routers
  authR --> authS
  curvesR --> curveS
  curvesR -->|"refresh"| ingestS
  ordersR --> orderS
  triggers --> ingestS
  services --> dataAccess
  dataAccess <--> db
  ingestS -->|"fetch, before any transaction"| source
  source -->|"GET, keyless"| feed
  web -.->|imports| common
  api -.->|imports| common
```

- **Requests flow down:** web → routers → services → data access → SQLite.
  Nothing calls upward.
- **Treasury is reached only through the `CurveSource` port, only by
  ingestion, and never inside a transaction.**
- **`web` and `api` share values only through `common`.** From `api`, `web`
  takes nothing but the `AppRouter` type.

## Packages

npm workspaces on Node 22 (`.nvmrc`), TypeScript everywhere.

```
packages/
  common/  TERMS, term → years, estimated interest, money/yield formatting, shared Zod inputs
  api/     Fastify + tRPC + SQLite (better-sqlite3); runs from source with tsx
  web/     React + Vite + Tailwind + TanStack Query (tRPC client) + Recharts
```

- `web` imports `AppRouter` from `api` **as a type only**. It imports values
  only from `common`, so no server code (and no `better-sqlite3`) can reach the
  Vite bundle.
- `common` earns its place: the web shows estimated interest and validates the
  order form with the same rules the API runs.

`api` is layered. Dependencies point down only:

- **edges**: tRPC routers. They validate input with Zod, resolve the user, call
  one service method, and map domain errors to `TRPCError`. No SQL and no
  transactions.
- **services**: business rules. Each owns its transaction boundaries through
  the `Transaction` port and throws **domain errors**, never `TRPCError`. Services never
  import tRPC or Fastify.
- **data-access**: `Database` (opens SQLite, applies `schema.sql`),
  repositories, and `Transaction`. A repository runs queries and returns plain
  DTOs. It opens a transaction (through `Transaction`) only to make its own
  multi-row write atomic (snapshot + points); transactions spanning more than one repository belong to
  services.
- **integrations**: ports for the outside world, each with one adapter:
  `CurveSource` / `TreasuryXmlSource`, and `Clock` / `SystemClock`. The adapter
  is the only file that knows the vendor's format.

**Dependency injection: tsyringe with string tokens, as in deep-bench.**

- Each service, repository and port is an **interface plus an `Impl`**, so
  callers depend on the interface and the `Impl` is free to change behind it.
  Each one puts the two in separate files in its own folder (rule 4 under
  Services): `data-access/Transaction/{Transaction,TransactionImpl}.ts`,
  `integrations/Clock/{Clock,SystemClock}.ts`. A port's adapter is named for
  what it talks to (`SystemClock`, `TreasuryXmlSource`), not `Impl`.
- Tokens live in a `tokens.ts` next to each layer, separate from registration.
- Registration lives in the composition root, `packages/api/src/container.ts`,
  in a child container.
- tsx and Vitest both compile with esbuild, which doesn't emit decorator
  metadata (`emitDecoratorMetadata`). So **every constructor parameter takes an
  explicit `@inject(TOKEN)`**; tsyringe can never infer a parameter from its
  type. This was checked in a scratch project under both tsx and Vitest. A
  missing `@inject` throws when that class is resolved, so it shows up at
  startup.
- `import "reflect-metadata"` is the first line of `container.ts`.
- tsconfig sets `experimentalDecorators: true`.

The tRPC context resolves services from the container. Tests build their own
child container: a real in-memory `Database` and real repositories, with `Clock` and
`CurveSource` swapped for `FixedClock` and `FixtureCurveSource`.

## Transactions

better-sqlite3 has **one connection**, and every call on it is
**synchronous**. Node runs one piece of JavaScript at a time. So once
`BEGIN` runs, every statement on that connection is inside the transaction until
`COMMIT`, whichever repository issues it, and no other request can run in
between.

**The `Transaction` port:**

```ts
export interface Transaction {
  run<T>(work: () => T): T;
}

@injectable()
export class TransactionImpl implements Transaction {
  constructor(@inject(DATABASE_TOKEN) private readonly db: Database) {}

  run<T>(work: () => T): T {
    return this.db.transaction(work)();
  }
}
```

**Usage:** the repositories injected into the service are already inside the
transaction, so the callback takes nothing.

```ts
this.transaction.run(() => {
  const snapshot = this.curveRepository.latest();
  // …
  return this.orderRepository.insert(…);
});
```

**Who opens a transaction:**

| Where | Why |
|---|---|
| `curveRepository.insert(snapshot)` wraps its snapshot row and point rows in `transaction.run` itself | Atomicity: never a half-written curve. This is data-access detail, so no service has to remember it. |
| `IngestionService.run()` wraps the whole store step in `transaction.run` | The run is all-or-nothing, and ~500 days of inserts take one commit, not thousands. The nested repository transactions become savepoints automatically. |
| `OrderService.place()` wraps check-then-insert in `transaction.run` | It makes "these checks and this insert are one step" explicit. The synchronous code already can't interleave, so this is documentation and future-proofing. |

**Rules:**

- **The callback is synchronous.** Do network calls (fetching Treasury) before
  the transaction, never inside it. If the callback returns a Promise,
  better-sqlite3 throws.
- **Throwing inside the callback rolls everything back.** That's how domain
  errors (`StaleQuoteError`, …) undo a half-done operation.
- **Check-then-insert inside `run` is race-free.** A synchronous transaction in
  one process can't interleave with another request, so there's no
  retry-on-unique-violation path to write.
- **Services use `Transaction`, never the `Database` handle**, so they can
  open a transaction but can't run SQL.
- **A repository may use `Transaction` to make its own multi-row write
  atomic, never the `Database` handle's `transaction` directly.** That keeps
  one way to open a transaction in the codebase: `TransactionImpl` is the only
  caller of `db.transaction`.
- **Nested `transaction.run` calls become savepoints:** an inner run commits
  only when the outermost one does, and a throw that escapes rolls back
  everything. Don't catch an error inside `transaction.run` and carry on unless
  you mean to commit without that step: the outer transaction commits with only
  the failed inner part undone.

**Why not "UnitOfWork":**

- A Unit of Work (Fowler) tracks changes and writes them at the end. This port
  only runs a function between `BEGIN` and `COMMIT`.
- With a connection pool (Postgres), the callback would have to receive
  repositories bound to the transaction's connection: `run((repos) => …)`. One
  SQLite connection makes that unnecessary. Moving to Postgres would bring that
  shape back.

## Services

Services are **feature-based**, not one per table. A new service earns its
place with rules of its own.

| Service | Public methods | Called by |
|---|---|---|
| `CurveService` | `latest()`, `onOrBefore(date)` (the latest snapshot on or before a date, for overlays), `bySnapshotId(snapshotId)` (the exact curve that priced an order; stretch) | `curves` router |
| `IngestionService` | `run()`: fetch, validate, store new or revised snapshots; returns a summary | startup, `npm run ingest`, `curves.refresh` |
| `OrderService` | `place(userId, input)`, `list(userId)` | `orders` router |
| `AuthService` | `ensureDemoUser()`, `register({ email, password })` (creates the user, returns `{ user, token }`; called by the `auth` router), `login({ email, password })` (checks the password, returns `{ user, token }`), `userIdFor(token)` (the session's user id, or `null`), `byId(userId)` | startup, the `auth` router, `resolveUserId` |

### Rules (carried over from deep-bench)

1. **The public methods are the minimum the callers need.** A method is public
   only when an edge or another service calls it; everything else is
   `private`. Adding a public method means naming its caller.
2. **Tests go through the public methods.** Never widen a class or export a
   helper so a test can reach it. Ingestion rules are tested through
   `ingestionService.run()`; order rules are tested through
   `orderService.place()`.
3. **Classes read top-down.** Constructor first, then public methods, then
   private methods at the bottom. A public method reads as a summary of its
   steps:

   ```ts
   @injectable()
   export class OrderServiceImpl implements OrderService {
     constructor(
       @inject(TRANSACTION_TOKEN) private readonly transaction: Transaction,
       @inject(ORDER_REPOSITORY_TOKEN) private readonly orderRepository: OrderRepository,
       @inject(CURVE_REPOSITORY_TOKEN) private readonly curveRepository: CurveRepository,
       @inject(CLOCK_TOKEN) private readonly clock: Clock,
     ) {}

     place(userId: string, input: PlaceOrderInput): Order {
       return this.transaction.run(() => {
         const existing = this.findRetry(userId, input);
         if (existing) {
           return existing;
         }
         const snapshot = this.requireCurrentSnapshot(input.snapshotId);
         const yieldBps = this.requireYield(snapshot, input.term);
         return this.orderRepository.insert({ userId, snapshotId: snapshot.id, yieldBps, ... });
       });
     }

     private findRetry(...) { … }
     private requireCurrentSnapshot(...) { … }
     private requireYield(...) { … }
   }
   ```

4. **Each service and repository gets its own folder, with the interface and
   the `Impl` in separate files:** `services/OrderService/OrderService.ts` and
   `OrderServiceImpl.ts`; `data-access/repositories/OrderRepository/OrderRepository.ts`
   and `OrderRepositoryImpl.ts`. The interface file also holds the DTOs and
   input types the interface names. Tests sit next to the `Impl`
   (`OrderServiceImpl.test.ts`). Callers and the edges import the interface
   file. Only `container.ts` imports an `Impl`.

## Data model (SQLite)

`packages/api/src/data-access/schema.sql` is applied on every open with
`CREATE … IF NOT EXISTS`. There is no migration tool: the database is a local
file (`data/app.db`, gitignored, created on first run), and deleting it is a
full reset. On open: `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`.

**The file's location:**

- `data/app.db` is resolved from the **repo root**, which the config works out
  from its own file location, never from the current working directory.
  `npm run dev` starts the API in `packages/api` while `npm run ingest` starts
  from the root. A cwd-relative path would quietly create two databases, and
  ingestion would fill one while the server read the other.
- `DATABASE_PATH` overrides the location. It's optional, and the app needs no
  `.env`.
- Tests always use `:memory:`.
- In WAL mode, `app.db-wal` and `app.db-shm` sit next to the file while the
  server runs. They're part of the database; viewers such as DBeaver read them
  automatically.

```sql
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS curve_snapshots (
  id         TEXT PRIMARY KEY,
  as_of      TEXT NOT NULL,   -- market date the rates are for, 'YYYY-MM-DD'
  fetched_at TEXT NOT NULL,   -- when we captured it, ISO timestamp
  source     TEXT NOT NULL    -- 'treasury_par_daily'
);
CREATE INDEX IF NOT EXISTS idx_snapshots_latest ON curve_snapshots (as_of, fetched_at);

CREATE TABLE IF NOT EXISTS curve_points (
  snapshot_id TEXT NOT NULL REFERENCES curve_snapshots(id),
  term        TEXT NOT NULL,
  yield_bps   INTEGER NOT NULL,   -- 4.37% → 437
  PRIMARY KEY (snapshot_id, term)
);

CREATE TABLE IF NOT EXISTS orders (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id),
  snapshot_id     TEXT NOT NULL REFERENCES curve_snapshots(id),
  term            TEXT NOT NULL CHECK (term IN ('1M','1.5M','2M','3M','4M','6M','1Y','2Y','3Y','5Y','7Y','10Y','20Y','30Y')),
  amount_cents    INTEGER NOT NULL CHECK (amount_cents > 0),
  yield_bps       INTEGER NOT NULL,   -- copied from curve_points at submission
  status          TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','filled','cancelled')),
  idempotency_key TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders (user_id, created_at DESC);
```

**Conventions:**

- Money is integer **cents** and yields are integer **basis points**, never
  floats.
- Dates are `YYYY-MM-DD` strings. Timestamps are ISO strings in UTC.
- Ids are UUIDs (`crypto.randomUUID()`).
- A blank Treasury value is **missing**: it gets no `curve_points` row, never a
  zero.
- A test asserts that the `CHECK` list matches `TERMS` in `common`.
- **Status:** v1 only ever writes `submitted`. `filled` and `cancelled` are
  reserved for execution, which is out of scope.

## Ingestion

**Source:** Treasury's daily par yield curve XML feed. It's keyless and uses
plain GETs:

```
https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml
  ?data=daily_treasury_yield_curve&field_tdr_date_value=YYYY          (whole year, one response)
  ?data=daily_treasury_yield_curve&field_tdr_date_value_month=YYYYMM  (one month)
```

These facts were checked against the live feed (December 2026):

- A year request returns every business day in one response, with no paging
  (2025: 249 entries).
- Each entry is `<m:properties>`, holding `d:NEW_DATE` (`2026-12-01T00:00:00`)
  and one `d:BC_*` element per term, valued in percent (`4.32`).
- A term with no value is an **absent element**, not an empty one. For example,
  `BC_1_5MONTH` is missing from 31 of 2025's 249 days because the 6-week bill
  started that year.
- `BC_30YEARDISPLAY` duplicates `BC_30YEAR` and is skipped.

The field map lives in `TreasuryXmlSource` and is the only place feed names
appear:

| Feed field | Term |
|---|---|
| `BC_1MONTH` | `1M` |
| `BC_1_5MONTH` | `1.5M` |
| `BC_2MONTH` | `2M` |
| `BC_3MONTH` | `3M` |
| `BC_4MONTH` | `4M` |
| `BC_6MONTH` | `6M` |
| `BC_1YEAR` | `1Y` |
| `BC_2YEAR` | `2Y` |
| `BC_3YEAR` | `3Y` |
| `BC_5YEAR` | `5Y` |
| `BC_7YEAR` | `7Y` |
| `BC_10YEAR` | `10Y` |
| `BC_20YEAR` | `20Y` |
| `BC_30YEAR` | `30Y` |

**`CurveSource` port:** `fetchYear(year)` and `fetchMonth(year, month)`, each
returning `{ asOf, points: { term, yieldBps }[] }[]`. The adapter parses with
`fast-xml-parser` and converts percent to basis points with
`Math.round(pct * 100)`. `fetch` uses `AbortSignal.timeout(10_000)`.

**`IngestionService.run()`** is a plain job. It knows nothing about scheduling.

1. **Decide what to fetch.**
   - Empty DB: the current and previous year. That gives a year of history
     for the "1 year ago" overlay, including in early January.
   - Otherwise: every month from the latest stored `asOf`'s month through the
     current month. That's usually one request, and it **re-fetches the
     current month**, so a revision to a day already stored is seen.
2. **Fetch** before any transaction.
3. **Validate each day.** It must have a date and at least one point, and each
   yield must be 0–25%. Treasury floors its par curve at zero. Drop an invalid
   day, log it, and continue.
4. **Store, in one `transaction.run`.** For each day, compare its points with the
   newest stored snapshot for that `asOf`:
   - none stored: insert a snapshot
   - identical: skip (re-running ingestion is a no-op)
   - different: insert a **new** snapshot and log `Treasury revised <asOf>`
5. Return `{ fetchedDays, inserted, revised }`.

**Triggers:**

- On server start, in the background, after the server is listening.
- `npm run ingest`.
- The `curves.refresh` mutation, behind the Retry button.

Overlapping runs share one in-flight promise. There is no timer: Treasury
publishes once a day, and production would run the same function from a daily
scheduler.

**No offline fallback.** If Treasury can't be reached and the DB is empty,
`curves.latest` returns `null` and the UI shows the error with Retry. The README
says first run needs internet. Tests never touch the network; they use a saved
XML fixture.

## Order flow (`orders.place`)

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant W as Order form (web)
  participant R as orders router
  participant S as OrderService
  participant DB as SQLite (repositories)

  U->>W: Pick term + amount, submit
  W->>W: idempotencyKey ??= randomUUID()
  W->>R: orders.place {term, amountCents, snapshotId, idempotencyKey}
  R->>R: Zod-validate input, ctx.userId from resolveUserId
  R->>S: place(userId, input)
  S->>DB: BEGIN (transaction.run)
  S->>DB: order for (userId, idempotencyKey)?
  alt Retry of an earlier submit
    DB-->>S: existing order
    S->>DB: COMMIT
    S-->>R: existing order (IdempotencyMismatchError if term/amount differ)
    R-->>W: same order, no duplicate row
  else New order
    S->>DB: latest snapshot
    alt Latest snapshot is not snapshotId
      S->>DB: ROLLBACK
      S-->>R: StaleQuoteError + latest curve
      R-->>W: 409 CONFLICT (reason, latest curve)
      W->>U: "Rates updated: 3M is now 4.41%. Confirm?"
      Note over U,W: Confirm resubmits with the new snapshotId and a new key
    else asOf older than 3 business days, or no yield for the term
      S->>DB: ROLLBACK
      S-->>R: StaleRatesError / TermUnavailableError
      R-->>W: 412 / 422
      W->>U: One-line error under the form
    else Quote is current
      S->>DB: yield_bps for (snapshot, term)
      S->>DB: INSERT order (yield_bps from DB, status submitted)
      S->>DB: COMMIT
      S-->>R: order
      R-->>W: order
      W->>W: Clear key, invalidate orders.list
      W->>U: Order appears at the top of history
    end
  end
```

**Input** (Zod schema in `common`):

```
{ term: Term, amountCents: int, snapshotId: uuid, idempotencyKey: uuid }
```

`amountCents` is a positive integer of at most $10B. The user comes from
`ctx.userId`, never from the input.

Inside one `transaction.run`, in this order:

1. **Retry?** If an order exists for `(userId, idempotencyKey)`, return it if
   its term and amount match the input, or throw `IdempotencyMismatchError` if
   they don't. This comes first so a retried request returns its original
   order, even if rates have moved since.
2. **Stale quote?** If the latest snapshot isn't `snapshotId`, throw
   `StaleQuoteError`, carrying the latest curve.
3. **Stale rates?** If the latest snapshot's `asOf` is more than **3 business
   days** before today (in America/New_York, per the injected `Clock`), throw
   `StaleRatesError`. A business day is a weekday; there's no holiday calendar,
   and 3 days absorbs a holiday next to a weekend.
4. **Term available?** If the snapshot has no point for the term, throw
   `TermUnavailableError`.
5. **Insert** with `yield_bps` read from `curve_points` and `status='submitted'`,
   and return the order.

**Errors mapped by the router:**

| Domain error | tRPC code | Client behavior |
|---|---|---|
| `StaleQuoteError` | `CONFLICT` (409), with the latest curve in `data.curve` | "Rates updated: 3M is now 4.41%. Confirm?" Confirming resubmits against the new snapshot with a new key. |
| `StaleRatesError` | `PRECONDITION_FAILED` (412) | "Rates are more than 3 business days old." |
| `TermUnavailableError` | `UNPROCESSABLE_CONTENT` (422) | "No published yield for 1.5M on this date." |
| `IdempotencyMismatchError` | `BAD_REQUEST` (400) | Shouldn't happen from our client; it indicates a bug. |
| `TreasuryUnavailableError` (`curves.refresh`) | `BAD_GATEWAY` (502) | Curve card's "Couldn't reach the US Treasury feed" box with Retry. Any other refresh failure shows "Couldn't load the latest curve" (`docs/ux.md` § States). |

An error formatter puts the domain error's name in `data.reason`, so the client
switches on a name, not a status code.

**Client idempotency key:**

- Generate one with `crypto.randomUUID()` when the user submits, if there isn't
  one already.
- Reuse it for automatic retries.
- Use a new one when the term or amount changes, or after confirming a 409.
- Clear it after a success.

**`orders.list`:** the current user's orders, newest first. Each carries `id`,
`term`, `amountCents`, `yieldBps`, `status`, `snapshotId`, `asOf` (from its
snapshot), `createdAt`, and `estimatedInterestCents`. That last one is computed on read by `common`'s
`estimatedInterest`, never stored.

**Estimated interest** is simple interest:
`round(amountCents × yieldBps / 10_000 × years(term))`, with
`years('1.5M') = 1.5 / 12`. It's labeled "estimated" in the UI. Bills are
actually sold at a discount and notes and bonds pay coupons; the README says so
under Assumptions.

## Auth and the user seam

On startup, `authService.ensureDemoUser()` looks up `demo@modernfi.test` by
email and creates it (password `demo1234`) if it's missing, so the demo
account can always sign in. The tRPC context resolves `ctx.userId` in **one
function**, `resolveUserId(req)`, which reads the session cookie and calls
`authService.userIdFor(token)`. That returns the user id, or `null` for an
expired or tampered token or a user that no longer exists (deleting
`data/app.db` recreates the demo user under a new id). `protectedProcedure`
turns `null` into `UNAUTHORIZED`. Every order query is filtered by that user
id in the repository.

**One service owns every auth rule.** `AuthService` holds registration, the
password check, the token's signing and expiry, and the user-exists check, so
neither the router nor `resolveUserId` composes rules: `auth.register` and
`auth.login` call `authService.register` and `authService.login` and set the
cookie, and `resolveUserId` calls `authService.userIdFor`. JWT signing and scrypt hashing are private methods
of `AuthServiceImpl`.

**Details:**

- `auth.register`, `auth.login`, `auth.logout` and `auth.me`.
- Passwords hashed with `scrypt` from `node:crypto`, stored as
  `scrypt$<saltB64>$<hashB64>`, and compared with `timingSafeEqual`.
- A JWT (HS256, via `jose`, 8h expiry) in an **httpOnly** cookie:
  `SameSite=Lax`, and `Secure` in production.
- The cookie is named `session` in production and `session-<port>` (the API
  port) in development, because browsers don't scope cookies by port: two
  copies of the app on localhost would otherwise sign each other out.
- `JWT_SECRET` from env. If it's missing, the server generates one at startup
  and logs a warning, so sessions reset on restart.
- A failed login always returns "Invalid email or password"
  (`InvalidCredentialsError` → `UNAUTHORIZED`), the same for an unknown email
  and a wrong password. An unknown email is still checked against a dummy
  hash, so response time doesn't reveal which emails exist.
- `auth.logout` is public, so an expired session can still sign out.
- Routers never touch Fastify: the context carries a `sessionCookie` with
  `set(token)` and `clear()`.
- `auth.register` is public and validates with `registerInput` from `common`
  (a well-formed email, a password of at least 8 characters), the same schema
  the Create account form checks before it submits. `authService.register`
  hashes the password and issues the token with the same private methods
  `login` uses, then the router sets the cookie exactly as `auth.login` does,
  so a new user lands signed in. An email that already has a user, in any
  case (the column is `COLLATE NOCASE`), throws `EmailTakenError` →
  `CONFLICT` "An account with that email already exists." This tells a caller
  which emails are registered, which `auth.login` is careful not to. It's
  accepted for the demo, whose users are made up. The safer flow answers every
  signup the same way ("Check your email to finish") and emails the address
  owner instead, which needs email delivery and verification, both out of
  scope.
- `server.ts` builds the Fastify server without listening, so the router
  tests drive it with `inject()` and check the real `Set-Cookie` headers.
  Expiry and the deleted-user case are tested through
  `authService.userIdFor`, moving the injected `Clock` (which jose's
  `currentDate` reads) and swapping in a fresh database.

## API surface (tRPC)

| Procedure | Kind | Notes |
|---|---|---|
| `curves.latest` | query | `Curve \| null` |
| `curves.onOrBefore({ date })` | query | for overlays (1 month ago, 1 year ago) |
| `curves.bySnapshotId({ snapshotId })` | query | `Curve`, or `NOT_FOUND` for an unknown id; stretch (step 7): the curve that priced an order |
| `curves.refresh` | mutation | runs ingestion, returns its summary; `TreasuryUnavailableError` (502) when the feed can't be fetched |
| `orders.place` | mutation | protected |
| `orders.list` | query | protected |
| `auth.register({ email, password })` | mutation | public; creates the user and sets the session cookie; `BAD_REQUEST` for a malformed email or a password under 8 characters; `CONFLICT` "An account with that email already exists." (`EmailTakenError`) |
| `auth.login({ email, password })` | mutation | sets the session cookie; `UNAUTHORIZED` "Invalid email or password" on failure |
| `auth.logout` | mutation | clears the session cookie |
| `auth.me` | query | protected; `{ email }` |

`Curve` is `{ snapshotId, asOf, fetchedAt, source, points: { term, yieldBps }[] }`,
with points in `TERMS` order and missing terms omitted.

`curves.bySnapshotId` isn't `onOrBefore(asOf)`: a revised day has several
snapshots with the same `asOf`, so only the id returns the exact curve that
priced the order.

## Web

One screen after sign-in:

- the **curve chart**, labeled "Indicative yields: as of <date> close"
- the **order form**
- **order history**

Details are in `docs/ux.md`. Clicking a point on the chart pre-fills the form's
term. There's no polling: the curve changes once a day, so refetching on window
focus is enough.

## Testing

- Vitest. Each test builds a child container with a real in-memory SQLite DB,
  real repositories and a real `Transaction`. Only the ports are swapped: a
  `FixedClock`, and a `FixtureCurveSource` that reads saved XML. There are no
  repository mocks, and the network is never touched.
- **Must-have tests**, each through a public service method:
  - Stale quote → `StaleQuoteError`.
  - The same idempotency key twice → one row, and the same order returned.
  - The same key with a different amount → `IdempotencyMismatchError`.
  - A term missing from the snapshot → `TermUnavailableError`.
  - Rates older than 3 business days → `StaleRatesError`, and a Monday with
    Friday's rates is fine.
  - Ingesting the same fixture twice → one snapshot per day.
  - A revised day → a new snapshot, and an order placed against the old one
    gets `StaleQuoteError`.
  - A blank term → no point stored, not a zero.
  - One user can't see another's orders.
  - The SQL `CHECK` list matches `TERMS`.

## Build order (cut from the bottom)

1. Workspace scaffold: `common`/`api`/`web`, schema, container, and
   `npm run dev` working end to end.
2. Ingestion (Treasury XML), `curves.latest`, and the curve chart.
3. Orders: service, router, form, and history, with the must-have tests.
4. README: quick start, assumptions, design notes.
5. Login chunk.
6. Polish: overlays, click-to-prefill, the 409 confirm, empty and error
   states.
7. Stretch: click an order to see its snapshot's curve overlaid on today's,
   with the delta in bps.

**Never cut:**

- orders priced from a snapshot
- integer money and yields
- the README's assumptions

## Out of scope

Not built, on purpose:

- real execution, fills and settlement
- live or intraday quotes (no free official source exists)
- multiple banks or roles
- refresh tokens and CSRF tokens
- rate limiting
- a scheduler
- an offline fallback
- Postgres
- deploying
