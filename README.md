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

Sign in as `demo@modernfi.test` / `demo1234` (the Sign in screen shows it, with a **Use demo** button). The user is created on startup. Sessions last 8 hours; without a `JWT_SECRET` in `.env` the API generates one at startup, so restarting it signs everyone out.

Optional settings are listed in `.env.example`.

## Scripts

| Command             | What it does                                 |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | API (tsx watch) and web (Vite) together      |
| `npm test`          | Vitest, against an in-memory SQLite database |
| `npm run typecheck` | `tsc --noEmit` in every package              |
| `npm run lint`      | Biome (`useBlockStatements` only)            |
| `npm run format`    | Prettier                                     |

## Design

See [`docs/architecture.md`](docs/architecture.md) and [`docs/coding-style.md`](docs/coding-style.md).

## What I cut and why
