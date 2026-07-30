# Subnote — Notion for Agents

Subnote is a knowledge base, structured database, and code execution layer designed for AI agents and the humans who direct them. It mirrors Notion's core concepts — **Pages**, **Databases**, and **Workers** (automation scripts) — and exposes them over clean, agent-parseable APIs, a web dashboard, a terminal CLI, and an MCP server.

## Surfaces

| Surface | Path | Description |
|---|---|---|
| Web dashboard | `web/` | React 19 + Vite + Novel (Tiptap) editor, database grid, worker IDE, embedded console |
| Local server | `server/` | Express + SQLite (better-sqlite3), serves the API and the built dashboard on `:4000` |
| Edge deployment | `edge/` | Hono + Cloudflare D1, serves the dashboard via Workers Assets |
| CLI | `cli/` | `subnote` / `sn` — ntn-style HTTP syntax, markdown rendering, worker deploy/run |
| MCP server | `mcp/` | 6 tools for agent clients (pages, databases, workers) over stdio |
| Sample workers | `workers/` | Example deployable worker scripts |

## Quickstart

```bash
npm run install:all   # install all package dependencies
npm run dev           # local server (:4000) + Vite dev server (:5173, proxied)
```

Or run the production-style local build:

```bash
npm run build:all
npm start             # http://localhost:4000
```

The server seeds a welcome page, an "Agent Tasks" database, and a `summarizer` worker on first run.

## CLI

```bash
npm run build --prefix cli
npm link --prefix cli   # optional: puts `subnote` and `sn` on PATH

subnote login http://localhost:4000
subnote api ls                 # discover endpoints
subnote page ls                # list pages
subnote page view welcome-page # render markdown in the terminal
subnote db ls
subnote workers list
subnote workers new scraper && subnote workers deploy scraper scraper.js
subnote workers run summarizer --payload '{"text": "hello world"}'
```

## MCP server

Point your agent client at the MCP server. Set `SUBNOTE_API_URL` to target a remote deployment (defaults to `http://localhost:4000/api`).

```json
{
  "mcpServers": {
    "subnote": {
      "command": "node",
      "args": ["/path/to/subnote/mcp/dist/index.js"],
      "env": { "SUBNOTE_API_URL": "http://localhost:4000/api" }
    }
  }
}
```

Tools: `subnote_list_pages`, `subnote_get_page`, `subnote_create_page`, `subnote_update_page`, `subnote_query_database`, `subnote_run_worker`.

## Edge deployment (Cloudflare)

```bash
# One-time: create the D1 tables (database is bound in edge/wrangler.toml)
npx wrangler d1 execute subnote-db --remote --file=edge/schema.sql

# Build the dashboard and deploy the Worker
npm run deploy:edge
```

Notes:

- The edge worker executes user worker scripts with `new Function` inside the V8 isolate; this requires the `unsafe_eval` compatibility flag (already set in `edge/wrangler.toml`). Worker code runs in an async context, so top-level `await` works on both the edge and local runtimes.
- Worker code locally runs as a Node ESM child process (10s timeout), so the same script behaves consistently across surfaces. Payloads arrive via `process.env.SUBNOTE_PAYLOAD`.

## API overview

All endpoints are mounted at both `/api` and `/api/v1`.

```
GET    /pages                 POST /pages
GET    /pages/:id             PATCH /pages/:id        DELETE /pages/:id
GET    /databases             POST /databases
GET    /databases/:id         POST /databases/:id/query
GET    /workers               POST /workers
GET    /workers/:name         DELETE /workers/:name   POST /workers/:name/run
```

Creates return `201`. The API is self-describing at `GET /api/`.

## Repository layout

```
subnote/
├── server/    Express + better-sqlite3 backend
├── edge/      Hono + D1 Cloudflare deployment (wrangler)
├── web/       React dashboard (Vite, Tailwind v4, Novel editor)
├── cli/       Commander-based terminal client
├── mcp/       Model Context Protocol server
└── workers/   Sample Subnote worker scripts
```
