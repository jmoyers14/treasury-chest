# Treasury Chest

A liquidity desk tool: it plots the daily US Treasury par yield curve and records orders for a term and amount priced off that curve.

## Quick start

Needs Node 22 (see `.nvmrc`). No accounts, keys, `.env` or Docker.

```sh
nvm use        # or: fnm use
npm install
npm run dev
```

- Web: http://localhost:5173
- API: http://localhost:3000 (`/health`, tRPC at `/trpc`; the web dev server proxies `/trpc` to it)
- Database: `data/app.db` at the repo root, created on first run. Delete it to reset.
- **The first run needs internet.** On start, the API fetches the US Treasury's daily par yield curve (two years for an empty database, then just the months since the latest stored day) in the background. There is no offline fallback: until a fetch succeeds, `curves.latest` returns `null`.

Sign in as `demo@modernfi.test` / `demo1234` (the Sign in screen shows it, with a **Use demo** button). The user is created on startup. Sessions last 8 hours; without a `JWT_SECRET` in `.env` the API generates one at startup, so restarting it signs everyone out.

Optional settings are listed in `.env.example`.

## Scripts

| Command             | What it does                                 |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | API (tsx watch) and web (Vite) together      |
| `npm test`          | Vitest, against an in-memory SQLite database |
| `npm run ingest`    | One ingestion run against `data/app.db`      |
| `npm run typecheck` | `tsc --noEmit` in every package              |
| `npm run lint`      | Biome (`useBlockStatements` only)            |
| `npm run format`    | Prettier                                     |

## Design

See [`docs/architecture.md`](docs/architecture.md) and [`docs/coding-style.md`](docs/coding-style.md).

## What I cut and why

- **Signup says when an email is already registered.** Create account answers a
  taken email with "An account with that email already exists.", so anyone can
  check which emails have users (Sign in, by contrast, gives one message for an
  unknown email and a wrong password). That's fine for a demo with made-up
  users. The safer flow answers every signup the same way ("Check your email to
  finish") and emails the address owner instead, which needs email delivery
  and verification, both cut here.
