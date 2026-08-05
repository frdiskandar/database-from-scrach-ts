# AGENTS — repository guidance for AI coding agents

Purpose
- Short, actionable instructions for AI agents working on this repository. Link-first: prefer the project's README for detailed design and background.

Quick commands
- Install: `npm install`
- Run REPL: `npm start` (runs `npx tsx src/main.ts`)
- Typecheck: `npm run typecheck`

Key entry points
- REPL / CLI: [src/main.ts](src/main.ts)
- Database facade: [src/database.ts](src/database.ts)
- Executor: [src/executor/executor.ts](src/executor/executor.ts)
- SQL lexer/parser: [src/sql/lexer.ts](src/sql/lexer.ts), [src/sql/parser.ts](src/sql/parser.ts)
- Storage layer: [src/storage/page.ts](src/storage/page.ts), [src/storage/pager.ts](src/storage/pager.ts), [src/storage/row-format.ts](src/storage/row-format.ts)

Agent conventions & expectations
- Language: TypeScript (ES modules), strict mode enabled via `tsconfig.json`.
- No external runtime dependencies used; avoid adding heavy packages without justification.
- Data file: `db.bin` is created/used at runtime — be careful when running tests that modify it.
- Tests: none included. Prefer small, focused local runs (`npm start`) and `npm run typecheck`.
- When editing storage/serialization code, preserve on-disk layout compatibility unless explicitly changing format.

Behavior checklist for edits
1. Run `npm run typecheck` before proposing a patch.
2. Keep changes minimal and focused; prefer updating `AGENTS.md` instead of duplicating README content.
3. If adding scripts or dev tools, document them here and in the repository README.

Where to find design details
- See the full project overview and design notes in [README.md](README.md) (storage format, page layout, execution flow).

Suggested next customizations
- Create a small `agent-skill` for running local quick checks: typecheck + small example run.
- Add `AGENTS.md` sections per area if repository grows (storage vs sql vs executor).

If something here looks off, tell me what to change.
