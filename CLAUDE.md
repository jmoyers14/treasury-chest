# Treasury Chest

A liquidity desk tool for a bank: it pulls the daily US Treasury par yield
curve, plots it, lets the user submit an order for a term and amount priced off
that curve, and lists the user's past orders. Built as a 4–6 hour take-home;
every decision trades polish for a working, end-to-end slice that a reviewer
can run with `npm install && npm run dev` and no accounts, keys or Docker.

## Read before working

- **`docs/architecture.md`**: read it before adding a feature, a table, an
  endpoint, or anything that touches rates or orders. It defines what an order
  is, how a snapshot prices it, and which layer owns which rule. Keep those
  boundaries.
- **`docs/coding-style.md`**: read it before writing or changing code.

## Design

Tokens live in `packages/web/src/styles/theme.css` (Tailwind v4 `@theme`). It
resets Tailwind's default palette, so classes like `slate-500` don't exist.
Screen-level detail (layouts, copy, states) is in `docs/ux.md`.

- Use the semantic tokens (`bg-app`, `bg-card`, `text-heading`, `text-body`,
  `text-muted`, `bg-action`, `border-line`, `border-field`, etc.) in
  components, not raw scale colors, where one fits.
- Meaning colors only: green = up/filled, red = down, errors and destructive
  actions, amber = pending. Order status chips: `submitted` = `pending-*`
  (amber), `filled` = `filled-*` (green), `cancelled` = `divider`/`muted`
  (gray; cancelling isn't a failure). Never use them for decoration, and never
  use the primary blue to mean up or down.
- Every financial number (yields, amounts, bps, dates, times, terms like `10Y`)
  uses `font-mono tabular-nums` where it stands alone: table cells, figures
  (chart axes and labels, the ticket's yield and interest) and form values.
  Inside a sentence (a title, a note, a message) it stays in the body font,
  IBM Plex Sans (`tabular-nums` is fine), because mono dates and figures look
  gappy in prose. In tables, amounts, yields and bps right-align so their
  digits line up; dates, times, terms and statuses left-align. Yields to 2
  decimals with `%` (`4.15%`), changes signed (`+3 bps`), amounts USD with
  separators (`$5,000,000`); the formatters live in `common`, never the web.
- IBM Plex Sans: headings 600, UI text 400/500. No display or decorative fonts.
- `rounded-control` (6px) on buttons and inputs, `rounded-card` (8px) on cards.
  1px borders, no shadows, no pill buttons. Focusable controls use the
  `focus-ring` utility (`packages/web/src/index.css`).
- Charts take colors from the series tokens: current curve `series-current`
  (solid), comparisons `series-compare` (dashed `6 4` and dotted `2 4`, one
  pattern per overlay), grid `series-grid`, axes `series-axis`.
- Icons come from `lucide-react` only, sized 16-20px inline. Don't mix in other
  icon sets.
- Light mode only for now.

## Roles

- **Captain:** the session the developer starts directly. We decide on the work
  together; then the captain dispatches a worker for each chunk and a reviewer
  for each PR, using the `dispatch` skill. The captain writes no app code.
- **Worker / reviewer:** a session the captain started with a brief. Follow the
  brief; it overrides the captain role.

## Workflow

- One branch per chunk of work (`feat/ingestion`), opened as a PR with
  `gh pr create`. A reviewer agent reviews each PR. Merge only after the
  developer says so, and always with a **merge commit** (never squash), so the
  commit history tells the story.
- **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`,
  `chore:`). Commit each working step; small commits beat one big one.
- When a scope cut is made, say so in the PR description.
- Secrets live in `.env` files, which are gitignored; `.env.example` lists the
  keys. The app must still start with no `.env` at all.
