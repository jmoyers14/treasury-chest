# UX

How Treasury Chest looks and behaves. The clickable prototype is the reference
for layout, copy and color:

- **Prototype:** https://claude.ai/artifact/VLYYd7CBBEi1JmGw1sQSCR. Every state
  can be reached from the Desk artboard's Tweaks panel: start state, what the
  next Place order returns, and a day with 1.5M missing.
- **Source:** [`ux-prototype.dc.html`](ux-prototype.dc.html) (Desk) and
  [`ux-prototype-login.dc.html`](ux-prototype-login.dc.html) (Sign in). They run
  only inside the design canvas, so read them for copy, colors and chart
  geometry, not as code to copy. Their yields are made-up sample data.

The app has one main idea: **see the curve, place an order, watch it appear in
history.** The reviewers' ~30-second recording is that loop, so all three parts
sit on one screen with no navigation and no scrolling at 1280px wide.

## Flow

```
Sign in ◄──► Create account
   │               │
   └───────┬───────┘
           ▼
         Desk: curve · new order · order history
           │
           └── Sign out ──► Sign in
```

The app opens on Sign in; a signed-in reload goes straight to the Desk.

## Sign in

```
                    [🏛] Treasury Chest
           ┌──────────────────────────────────┐
           │ Sign in                          │
           │ Liquidity desk: indicative       │
           │ Treasury yields and orders.      │
           │ Email     [                    ] │
           │ Password  [                    ] │
           │ ⓘ Invalid email or password      │  ← only after a failed try
           │ [            Sign in           ] │
           └──────────────────────────────────┘
           ┌──────────────────────────────────┐
           │ Demo account                     │
           │ demo@modernfi.test · demo1234    │  [Use demo]
           └──────────────────────────────────┘
```

- Centered column, 380px max, on `bg-app`.
- **Use demo** fills both fields; it doesn't submit. The demo credentials are
  always shown: the reviewer needs them, and they skip creating an account.
- **Sign in** calls `auth.login`; while pending it reads "Signing in…" and is
  disabled. A rejected login shows one red line, "Invalid email or password",
  above the button. Any other failure (the API is down, a network error) shows
  "Couldn't sign in. Try again." in the same place, so a server problem never
  reads as a wrong password. Editing either field clears the line.
- Enter in either field submits.
- A **Create an account** link (`text-link`, 13px, centered) under the Sign in
  button switches the same card to Create account. Switching back to Sign in
  focuses its email field; the first load doesn't steal focus.

## Create account

```
                    [🏛] Treasury Chest
           ┌──────────────────────────────────┐
           │ Create account                   │
           │ Sign up with your email to place │
           │ indicative orders.               │
           │ Email     [                    ] │
           │ ⓘ Enter a valid email address.   │  ← only after a failed try
           │ Password  [                    ] │
           │ At least 8 characters.           │  ← muted hint, or the error
           │ ⓘ Couldn't create account. …     │  ← only for a server/network failure
           │ [         Create account       ] │
           │ Already have an account? Sign in │
           └──────────────────────────────────┘
```

- The same column, card, fields, `focus-ring` and button as Sign in. The demo
  account card isn't shown here; it belongs to Sign in.
- The email field takes focus when the card switches here.
- **Create account** first validates both fields with `registerInput` from
  `common` (the schema `auth.register` runs). Each failure is a red 13px line
  with the alert icon **under its field**:
  - email: "Enter a valid email address."
  - password (replacing the muted "At least 8 characters." hint): "Use at
    least 8 characters."
- If both are valid it calls `auth.register`; while pending the button reads
  "Creating account…" and is disabled. Enter in either field submits.
- A `CONFLICT` (`reason: EmailTakenError`) shows "An account with that email
  already exists." under the email field. Any other failure shows "Couldn't
  create account. Try again." above the button, as Sign in does.
- Editing a field clears its own error and the server's answer.
- On success the API has set the session cookie, so the app goes straight to
  the Desk, signed in, with an empty order history.
- **Already have an account? Sign in** (muted text, `text-link` button)
  switches back to Sign in.

**Auth states** (no router: the app picks Sign in or the Desk from `auth.me`):

- On load, while `auth.me` is pending, the page is blank `bg-app`: no spinner
  and no flash of Sign in. No user → Sign in; a user → the Desk.
- `UNAUTHORIZED` from any call (the 8h session expired) goes to Sign in.
- **Sign out** calls `auth.logout`, clears the TanStack Query cache, and goes to
  Sign in.

## Desk

```
┌ [🏛] Treasury Chest │ Liquidity desk               demo@modernfi.test  Sign out ┐
│ ┌ Indicative yields: as of Dec 11, 2026 close ──────┐ ┌ New order ───────────┐ │
│ │ US Treasury par yield curve, published once  [☐ 1 month ago]│ Term   [3M  4.24%   ▾]│ │
│ │ per business day after the close.            [☐ 1 year ago] │ Amount [$  5,000,000] │ │
│ │ 4.50% ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄  │ [$1M][$5M][$10M][$25M]│ │
│ │        ●──●──●  [4.24%]                     ●──●  │ ───────────────────── │ │
│ │ 4.25%          ◉──●                       ╱       │ Indicative yield 4.24%│ │
│ │                    ╲──●            ●──●──╱        │ Estimated int. $53,000│ │
│ │ 4.00%                  ╲──●──●──●─╱               │ Simple interest over  │ │
│ │ 3.75% ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄  │ 3M, on the Dec 11     │ │
│ │  1M 1.5M 2M [3M] 4M 6M 1Y 2Y 3Y 5Y 7Y 10Y 20Y 30Y │ close. Indicative,    │ │
│ │ Click a term on the curve to use it in your order. │ not a quote.          │ │
│ └────────────────────────────────────────────────────┘ │ [    Place order    ] │ │
│                                                        └───────────────────────┘ │
│ ┌ Order history ─────────────────────────── Recorded, not executed. Newest first. ┐│
│ │ Submitted        Term       Amount   Yield  Est. interest  Curve date  Status     ││
│ │ Dec 12, 9:14 AM  6M    $10,000,000   4.12%     $206,000      Dec 11  [Submitted] View curve ││
│ │ Dec 11, 2:31 PM  2Y    $25,000,000   3.80%   $1,900,000      Dec 10  [Submitted] View curve ││
│ └─────────────────────────────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────────────────────┘
```

- **Header:** white bar, 56px, `border-line` underneath. Landmark icon, "Treasury
  Chest" (600), a divider, "Liquidity desk" (muted). Right: the user's email
  (muted) and **Sign out** (link).
- **Body:** max width 1200px, 24px padding and gaps. Top row is a wrapping flex
  row: the curve card (`flex: 999 1 560px`) and the order ticket
  (`flex: 1 1 300px`). Below ~900px the ticket wraps under the chart. Order
  history is full width underneath.
- **Equal heights:** side by side, the curve card and the ticket stretch to
  the row's height (`items-stretch`, both cards `h-full`), so their bottom
  edges always match, whatever the ticket holds (a message line, the 409
  panel) and whichever overlays are on. The chart's 760:300 box is its natural
  height (and its minimum, 200px at the least); in a taller row it grows into
  the curve card's spare height. Stacked, each card keeps its own height.

### Curve card

- **Title** (h1, 18px/600): "Indicative yields: as of Dec 11, 2026 close". The
  date is `asOf` of `curves.latest`, formatted `MMM D, YYYY`, in the title's
  own font (a date inside a sentence isn't mono). Under it,
  muted 13px: "US Treasury par yield curve, published once per business day
  after the close."
- **Overlay checkboxes**, top right, both off by default: **1 month ago** and
  **1 year ago**, each with a legend swatch of its dash pattern. Checking one
  fetches `curves.onOrBefore({ date })` for `asOf` minus one month or one year.
  While it loads, the box stays checked and the line appears when it arrives.
  If it returns `null` (nothing stored that far back), no line is drawn and a
  muted 12px note under the checkboxes reads "No stored curve for 1 year ago."
  (or 1 month ago). If the request fails, no line is drawn and the note reads
  "Couldn't load the curve for 1 year ago." Unchecking the box clears either
  note. The dates come from `dateMonthsBefore` in `common`: one month before
  Mar 31 is Feb 28.
- **Chart** (Recharts), aspect 760:300, full card width:
  - Categorical x-axis of the 14 `TERMS`, in order, evenly spaced, mono 11px
    `series-axis`. The selected term's label is `selected-ink`, 600.
  - Y-axis in percent, mono 11px, gridlines every 25 bps (`series-grid`). The
    domain is the min and max of every curve on screen, padded 8 bps, rounded
    out to 25 bps. It changes when an overlay is toggled.
  - Today's curve: `series-current`, solid 2.5px, 3px dots.
  - 1 month ago: `series-compare`, dashed `6 4`. 1 year ago: `series-compare`,
    dotted `2 4`. No dots on overlays.
  - A **missing term** is a gap in the line (no point, no dot), never a zero.
  - **Selected term:** a thin vertical line (`primary-200`), a larger dot (5.5px,
    white fill, `series-current` ring), and a dark label above it with the yield
    (`selected-ink` box, white mono text). The label flips below the dot if it
    would clip the top.
- **Click to pre-fill:** each term owns a full-height column over the plot area.
  Clicking anywhere in it sets the ticket's term. Columns are real buttons with
  `aria-label="3M 4.24%"` and a faint hover tint, so a whole column is the
  target, not a 6px dot.
- Under the chart, muted 12px: "Click a term on the curve to use it in your
  order."
- No polling. Refetch on window focus (`architecture.md` § Web).

### Order ticket

Title "New order" (h2, 16px/600). Top to bottom:

1. **Term:** a select of all 14 terms; each option reads `3M   4.24%`, or
   `1.5M   no yield`. Default `3M`. The chart and the select drive the same value.
2. **Amount:** a text input with a `$` prefix, mono, right-aligned,
   `inputmode="numeric"`. It accepts digits only and shows thousands separators
   as you type (`5,000,000`). Whole dollars; it's sent as `amountCents`. Empty or
   `0` counts as no amount. Default `5,000,000`. Under it, shortcut buttons **$1M · $5M · $10M · $25M** set the
   amount.
3. A divider, then:
   - **Indicative yield**: 22px mono, the selected term's yield on the curve
     shown, or "—".
   - **Estimated interest**: 15px mono, `estimatedInterest` from `common`, in
     whole dollars, or "—" while there's no amount or no yield.
   - Muted 12px note: "Simple interest over 3M, on the Dec 11 close. Indicative,
     not a quote."
4. **Place order**, full width, 44px. Disabled while: no curve, no amount, the
   amount is over $10B, the term has no yield, or a submit is pending. While
   pending it reads "Placing order…".
5. One message line under the button (see States). Changing the term or amount
   clears it.

The ticket sends the `snapshotId` of the curve on screen and an idempotency key
per `architecture.md` § Order flow.

### Order history

Card titled "Order history" (h2) with muted "Recorded, not executed. Newest
first." on the right. A plain `<table>`, scrolling sideways inside the card on
narrow screens (min width 760px).

| Column | Content | Align |
|---|---|---|
| Submitted | `createdAt` in the user's local time, `MMM D, h:mm A` | left, mono, muted |
| Term | `3M` | left, mono, 500 |
| Amount | `$5,000,000` | right, mono |
| Yield | `4.24%` | right, mono |
| Est. interest | `$53,000` (from `orders.list`) | right, mono |
| Curve date | `asOf` of the snapshot that priced it, `MMM D` | left, mono |
| Status | chip (below) | left |
| (no header text; screen-reader label "Compare") | **View curve** / **Hide curve** link button | right |

- Headers align with their cells: amounts and yields right-align so their
  digits line up; dates, times, terms and the status left-align.
- Rows are keyed by the order's `id`. A newly placed order appears at the top
  when `orders.list` refetches; the row whose `id` matches the order
  `orders.place` returned is tinted `selected` for ~2.5 s.
- 1px `divider` lines between rows, none under the last.

**View curve** (stretch, build-order step 7): overlays the curve that priced
that order on today's as a dashed `series-compare` line, hides the 1 month/1
year overlays and their checkboxes, and shows a strip above the chart:

```
┄┄ Curve that priced your 3M order, Dec 9 close: 4.28% then, 4.24% now, −4 bps   Back to overlays
```

The delta is signed bps (`+3 bps`, `−4 bps`, `±0 bps`) in `up` or `down` color
(it describes the curve's move, not a gain or loss); `±0 bps` is `muted`. If today has no yield for
that term it reads "no yield today". Its row (tracked by `id`) is tinted
`primary-50` while shown. **Hide curve** or **Back to overlays** returns to normal. The order's
curve comes from `curves.bySnapshotId({ snapshotId })`, a query the stretch
chunk adds (`curves.onOrBefore` can't stand in for it: a revised day has more
than one snapshot with the same `asOf`). `orders.list` rows therefore carry
`snapshotId`.

## States

| Where | State | What the user sees |
|---|---|---|
| Curve | loading (`curves.latest` pending, or the first-run refresh below still running) | Gray `skel` block at the chart's size: "Loading the latest curve…". Title reads "Indicative yields" with no date. Overlay checkboxes hidden. |
| Ticket | loading or no curve | Fields and shortcut buttons disabled, yield and interest "—", Place order disabled, muted line "Order entry opens once rates load." |
| History | loading | Three skeleton bars. |
| Curve | first run (`curves.latest` returns `null`) | Not an error yet: on a fresh clone the startup ingestion is probably still fetching. The client calls `curves.refresh` once on its own (overlapping runs share one in-flight promise, so this just waits for the startup run), keeps the loading state until it settles, then refetches `curves.latest`. |
| Curve | Treasury unreachable (`curves.latest` still `null` after that refresh, or the refresh fails with `data.reason` `TreasuryUnavailableError`) | Dashed box at the chart's size: red alert icon, **"Couldn't reach the US Treasury feed"**, "There are no rates stored yet, and the first load needs an internet connection. Check your connection and try again." and a **Retry** button (`curves.refresh`, then refetch `curves.latest`). While running it reads "Retrying…" and is disabled. If it fails again, the box stays. |
| Curve | API down (`curves.latest` errors, or the refresh fails for any other reason, such as the API not running) | The same dashed box, icon and **Retry**, reading **"Couldn't load the latest curve"** and "The server didn't answer. Check that it's running and try again." Without it, an API that isn't running would read as a Treasury outage. |
| History | `orders.list` fails | Red line in the card: "Couldn't load your orders." with a **Retry** link button that refetches. |
| History | no orders | Dashed box: "No orders yet. Pick a term on the curve and place your first order." |
| Chart + ticket | term missing on this day | Gap in the line. Option reads "1.5M   no yield". Selecting it: yield "—", red line "No published yield for 1.5M on this date.", Place order disabled. |
| Ticket | amount over $10B | Red line "The most one order can be is $10,000,000,000.", Place order disabled. |
| Ticket | submitting | "Placing order…", button disabled. Fields stay editable; editing makes a new idempotency key. |
| Ticket | success | `text-selected-ink` line with a check: "Order placed: 3M · $5,000,000 at 4.24%.", filled from the order `orders.place` returns, not from the form (the fields stay editable while it's pending). Form keeps its values for a quick repeat. The row appears at the top of history. |
| Ticket | **409** `StaleQuoteError` | See below. |
| Ticket | **412** `StaleRatesError` | Red line "Rates are more than 3 business days old." |
| Ticket | **422** `TermUnavailableError` | Red line "No published yield for 1.5M on this date." (same as the client-side case; normally caught before submitting). |
| Ticket | 400 `IdempotencyMismatchError` or a network error | Red line "Couldn't place the order. Try again." (not in the prototype). |

### The 409 confirm

When `orders.place` returns `CONFLICT`, the latest curve comes back in `data.curve`:

1. The client writes `data.curve` into the `curves.latest` query cache, so the
   chart, title ("as of Dec 12, 2026 close"), y-axis domain and the ticket's
   yield and interest all recompute from one source at once.
2. If the new curve has no yield for the selected term (a revision dropped
   it), there is no panel: the ticket shows the 422 line, "No published yield
   for 1.5M on this date.", and Place order is disabled, as for any missing
   term.
3. Otherwise, the ticket shows a panel (`pending-soft` background,
   `pending-ink` text, 6px radius) in place of the **Indicative yield**,
   **Estimated interest** and note block and the **Place order** button. The
   panel already states the new yield. It sits in the same space: the block
   it covers stays laid out underneath, invisible and inert, so the ticket
   never gets shorter (it grows only if the panel is the taller of the two)
   and order history doesn't move:

```
┌──────────────────────────────────────────────┐
│ Rates updated: 3M is now 4.41%. Confirm?     │   ← 600
│ You saw 4.24% on the Dec 11 curve. The       │
│ Dec 12, 2026 close just published.           │
│ [Confirm at 4.41%]  [Cancel]                 │
└──────────────────────────────────────────────┘
```

4. **Confirm at 4.41%** resubmits against the new `snapshotId` with a new
   idempotency key, through the normal pending and success states.
   **Cancel** closes the panel and brings the quote back, on the new curve.
5. Editing the term or amount while the panel is open closes it and brings
   the quote and **Place order** back, priced on the new curve. The next submit gets a new
   key.

Inline, not a modal: the user keeps the order's term and amount in view while
deciding, and it's one less component.

## Copy

Exact strings, matching `architecture.md`:

| Key | Text |
|---|---|
| Chart title | Indicative yields: as of {Dec 11, 2026} close |
| Chart subtitle | US Treasury par yield curve, published once per business day after the close. |
| Chart hint | Click a term on the curve to use it in your order. |
| Overlays | 1 month ago · 1 year ago |
| Ticket title | New order |
| Ticket note | Simple interest over {3M}, on the {Dec 11} close. Indicative, not a quote. |
| Submit | Place order / Placing order… |
| Success | Order placed: {3M} · {$5,000,000} at {4.24%}. |
| 409 | Rates updated: {3M} is now {4.41%}. Confirm? |
| 409 detail, new close | You saw {4.24%} on the {Dec 11} curve. The {Dec 12, 2026} close just published. |
| 409 detail, revised close | You saw {4.24%} on the {Dec 11} curve. The {Dec 11, 2026} close was revised. |
| 412 | Rates are more than 3 business days old. |
| 422 | No published yield for {1.5M} on this date. |
| Over max | The most one order can be is $10,000,000,000. |
| Other failure | Couldn't place the order. Try again. |
| No curve, ticket | Order entry opens once rates load. |
| Treasury down | Couldn't reach the US Treasury feed / There are no rates stored yet, and the first load needs an internet connection. Check your connection and try again. / Retry / Retrying… |
| Curve API down | Couldn't load the latest curve / The server didn't answer. Check that it's running and try again. / Retry / Retrying… |
| History subtitle | Recorded, not executed. Newest first. |
| History empty | No orders yet. Pick a term on the curve and place your first order. |
| History failed | Couldn't load your orders. / Retry |
| Overlay missing | No stored curve for {1 year ago}. |
| Overlay failed | Couldn't load the curve for {1 year ago}. |
| Login error | Invalid email or password |
| Login other failure | Couldn't sign in. Try again. |

## Order status

`orders.status` is `submitted | filled | cancelled`; v1 only writes `submitted`.
The theme's status tokens map like this:

| Status | Chip label | Tokens |
|---|---|---|
| `submitted` | Submitted | `pending-soft` / `pending-ink` (amber): it's waiting on an execution step v1 doesn't have |
| `filled` | Filled | `filled-soft` / `filled-ink` (green) |
| `cancelled` | Cancelled | `divider` / `muted` (gray): cancelling isn't a failure |

`rejected-*` isn't an order status. Its ink is used for error text. Chips are
`radius-control`, 12px/500, `2px 8px` padding.

## Look

The theme is decided and lives in the theme chunk's `theme.css` (Tailwind v4
`@theme`); its rules go in CLAUDE.md's Design section. In short:

- **Color:** ink-blue primary (`action` = primary-500 `#2B63AB`), slate grays,
  light mode only. Use the semantic tokens: `bg-app`, `bg-card`,
  `border-line`, `border-field`, `text-heading`, `text-body`, `text-muted`,
  `bg-action`, `bg-selected`, `text-selected-ink`, `focus`.
- **Meaning colors only:** green = up/filled, red = down/errors, amber =
  pending (including the 409 panel). Never decoration, and blue never means up
  or down.
- **Type:** IBM Plex Sans (headings 600, UI 400/500). **Every financial
  number** (yields, amounts, bps, dates, times, terms) is IBM Plex Mono with
  `tabular-nums` where it stands alone: table cells, figures and form values.
  Inside a sentence it stays in IBM Plex Sans. In tables, amounts, yields and
  bps right-align; dates, times, terms and statuses left-align.
- **Format:** yields to 2 decimals with `%` (`4.24%`), changes signed in bps
  (`+3 bps`), amounts USD with separators (`$5,000,000`).
- **Shape:** `radius-control` 6px on buttons and inputs, `radius-card` 8px on
  cards, 1px borders, no shadows, no pill buttons.
- **Chart:** `series-current` solid, `series-compare` dashed, `series-grid`,
  `series-axis`.
- **Icons:** `lucide-react`, 16–20px (`Landmark` in the header, `CircleAlert`
  on errors, `Check` on success).
- **Focus:** 2px `focus` outline, 2px offset, on every control.

The prototype uses two scale colors the theme has no semantic name for: the
chart's selected-term guide line (`primary-200`) and the "View curve" row tint
(`primary-50`). Use the scale classes for these; they aren't worth a token.

## Builder's calls

Decided while prototyping; change freely if the build suggests better:

- The 409 confirm is inline in the ticket, not a modal.
- A term with no yield is blocked in the form; the server's 422 is the backstop.
- Shortcut amount buttons ($1M–$25M), to keep the recording short.
- Default term `3M`, default amount `$5,000,000`, so a first click on Place
  order works.
- The form keeps its values after a success.
- Whole-dollar amounts and whole-dollar estimated interest on screen; cents
  stay in the data.
- The term select shows each term's yield, so the ticket is usable without the
  chart (keyboard, screen reader).

## Later

- Order detail beyond "View curve" (a drawer with the snapshot's `fetchedAt`
  and the idempotency key).
- Cancel an order.
- A date picker for overlays beyond 1 month and 1 year.
- Dark mode.
