# Coding style

Conventions for Treasury Chest, carried over from the developer's other
projects (deep-bench, Zenvend). Where this file is silent, match the code
around you.

## Formatting and lint

- **Prettier formats; Biome only lints** (`formatter.enabled: false`). Biome
  runs one rule, `style/useBlockStatements`: every `if` / `else` / `for` /
  `while` body is braced, even a single statement.
- Imports use explicit `.ts` / `.tsx` extensions (`allowImportingTsExtensions`
  with `noEmit`). We never emit JS: tsx runs the API and Vite builds the web.
- Root scripts: `npm run dev`, `npm run typecheck`, `npm run lint`, `npm test`,
  `npm run format`, `npm run ingest`.

## Naming

Adapted from the [Swift API Design
Guidelines](https://www.swift.org/documentation/api-design-guidelines/).

**Optimize for clarity at the call site.** Write the call site and read it
aloud before settling on a name. If you can't say what a function does in one
sentence, fix the design before naming it.

- **Every word needed, none repeated.** Include the words that remove ambiguity
  and drop the ones the receiver already says: `orderService.place(userId,
  input)`, not `orderService.placeOrder(...)`; `curveService.latest()`, not
  `curveService.getLatestCurve()`.
- **Grammar follows side effects.**
  - No side effects → a noun phrase: `latest()`, `estimatedInterest(order)`,
    `yearsFor(term)`. A free function links the noun to its argument with a
    preposition, or uses `build*` when no preposition fits.
  - Side effects → an imperative verb: `place`, `run`, `insert`.
  - Booleans are assertions (`isStale`, `hasPoint`), never `flag` or a bare
    adjective.
- **`build` constructs, `insert`/`place` persists.** `buildCurve(rows)` makes a
  value in memory; `orderRepository.insert(...)` writes a row.
- **`require*` returns or throws.** `requireCurrentSnapshot(...)` returns the
  snapshot or throws a domain error. It never returns `null`.
- **Name by role, and let the name carry the unit a weak type can't:**
  `amountCents`, `yieldBps`, `asOf`, `fetchedAt`, `timeoutMs`. No type
  suffixes (`ordersArray`). A number without a unit in its name is a bug
  waiting to happen.
- **Acronyms are words:** `treasuryXmlSource`, `trpcClient`, `bps`.
- **Options objects over positional booleans or same-typed pairs.**
- **`fetch*` means the network.** Only calls that leave the process are named
  `fetch` (`curveSource.fetchYear`, `fetchMonth`). They are always async, can
  fail, and are never called in a loop.
- **Reads from our database are named for what they return:** `latest()`,
  `list(userId)`, `onOrBefore(date)`, `byId(id)`. They're synchronous because
  better-sqlite3 is, and the name doesn't need to say so.
- **No `get` prefix and no `Async` suffix.** Write `latest()`, not
  `getLatest()`, and `fetchYear()`, not `fetchYearAsync()`. The return type
  already says whether it's a Promise.
- **One term per concept, everywhere:**

  | Use | Not |
  |---|---|
  | *term* (`3M`) | "tenor", "maturity", "duration" in code |
  | *yield* (in bps) | "rate" or "price" |
  | *snapshot* (a stored curve) | |
  | *curve* (the points of one snapshot) | |
  | *order* | "trade" or "position" |
  | *as of* (the market date) | |
  | *user* (the signed-in person) | "account" or "customer" |

- **tRPC:** queries are nouns (`curves.latest`, `orders.list`); mutations are
  verbs (`orders.place`, `curves.refresh`).

## Readability

- **Early returns** over nesting; at most three levels deep.
- **Name the awaited value** on its own line before spreading, indexing or
  destructuring it.
- **A service method reads as one path:** load, check, compute, write, return. A
  step too big to inline becomes a private method.
- Comments say **why**, never what. A non-obvious decision (a default, an
  ordering rule, a trade-off made for the timebox) gets a one-line why.
- **Comments describe the code as it is, not how the build is going.**
  Don't mention chunks, build steps, PRs or future work:
  - "arrives in the polish chunk"
  - "nothing calls it yet"
  - "the login chunk replaces this"
  - "for now"

  The code outlives the build plan, and such comments go stale the day the
  next chunk merges. Work still to do belongs in the PR description or the
  README's "What I cut and why".

## Numbers, money and time

- **Money is integer cents, yields are integer basis points.** Convert at the
  edges only: dollars typed in the form → cents in `common`, and the Treasury's
  percent → bps in the source adapter. Never do arithmetic on floats of money
  or yields. Round once, at the end.
- Formatting (`formatCents`, `formatBps` → `"4.32%"`) lives in `common`, so the
  web never invents its own.
- Dates are `YYYY-MM-DD` strings and timestamps are UTC ISO strings. "Today"
  comes from the injected `Clock`, never from `new Date()` inside a service.
- **Date helpers live in `common/src/dates.ts`** (for example `yearMonthOf`,
  `monthsBetween` and `marketDateOf`), with their own tests. That includes
  calendar math, month ranges and New York market dates. Don't write them as
  private functions inside a service or component. The web and the API share
  one tested implementation.

## Dependency injection

- Each injectable is an interface plus an `Impl` (`OrderService` /
  `OrderServiceImpl`), marked `@injectable()`.
- Every injectable lives in its own folder, one file for the interface and one
  for the implementation: `services/OrderService/{OrderService,OrderServiceImpl}.ts`,
  `data-access/repositories/OrderRepository/{OrderRepository,OrderRepositoryImpl}.ts`,
  `data-access/Transaction/{Transaction,TransactionImpl}.ts`,
  `integrations/Clock/{Clock,SystemClock}.ts`. A port's adapter is named for
  what it talks to (`SystemClock`, `TreasuryXmlSource`), not `Impl`.
- Tokens are UPPER_SNAKE string constants in the layer's `tokens.ts`.
- **Every constructor parameter takes `@inject(TOKEN)`.** esbuild (tsx, Vitest)
  doesn't emit the metadata that type-based injection needs.
- Parameters are `private readonly`.
- Only `container.ts` imports an `Impl`. Everything else depends on the
  interface.

## Types and errors

- No `any`. Use `unknown` and narrow it, or use a Zod schema at the boundary.
- **Validate at every boundary with Zod:** tRPC inputs, and every Treasury day
  before it's stored. Inside the boundary, trust the types.
- Services throw **domain errors** (`StaleQuoteError`, `StaleRatesError`,
  `TermUnavailableError`, `IdempotencyMismatchError`, all extending
  `DomainError`). The router maps them to `TRPCError`. Services never import
  tRPC.
- Catch only where you can add context or recover. Otherwise log with the
  logger and rethrow. A failed Treasury fetch is the recoverable case: log it,
  keep serving what's stored, and let Retry try again.

## Tests

- Vitest. Arrange / Act / Assert, with names that state the scenario
  (`"an order against a revised snapshot is a stale quote"`).
- Test the rules, not the plumbing: pricing, staleness, idempotency, revision
  handling, missing terms and user scoping, all through each service's public
  methods (`docs/architecture.md` § Testing).
- Use a real in-memory SQLite DB and the real `Transaction`. Fake only the ports:
  `FixedClock` and `FixtureCurveSource`. Never call Treasury in a test.
