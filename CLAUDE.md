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
- When a scope cut is made, add it to the README's "What I cut and why" section
  in the same PR.
- Secrets live in `.env` files, which are gitignored; `.env.example` lists the
  keys. The app must still start with no `.env` at all.
