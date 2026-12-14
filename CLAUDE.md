# CLAUDE.md

Guidance for Claude Code in this repository. A short index: details live in the docs it links.

## Read first

`AGENTS.md` holds the binding rules. Start at `docs/README.md`. **Where the project is and what to work on is only in `docs/status.md`** (its Now / Next box); `docs/roadmap.md` holds the current item's approved design; `docs/decisions.md` the locked and later decisions (never reopen them without the owner); `docs/way-of-work.md` the process and the docs each finished item updates. `docs/history/` is reference only. Work one step at a time and stop for review after each.

## Rules of this machine (always)

- Never run the browser tests (e2e) on this Mac: never `npm run test:e2e`, never `npx playwright test`. The only e2e command is `npm run test:e2e:remote` (the test machine), never two at once, and an implementer subagent never runs e2e at all: the coordinator does.
- Never start Docker or a local Postgres (`open -a Docker`, `docker compose up`): the owner keeps Docker closed. Go tests that need the database run on the test machine: `scripts/go-test-remote.sh` (go vet ./... and go test ./...) or `scripts/go-test-remote.sh ./internal/persistence -run TestX`. It has no -race; that is accepted.
- npm test, typecheck, build and format:check run locally as usual.

## Commands

Settings live in a gitignored `.env` at the repo root: create it once with `cp .env.example .env`. The Go commands (`cmd/api`, `cmd/db`, `cmd/testserver`), the Go database tests (through `internal/dotenv`), and Playwright load it automatically; a variable already set in the environment wins. Don't `export` the variables; put new settings in `.env` and document them in `.env.example`.

Backend (`backend/`): `go run ./cmd/db migrate` (repeatable), `go run ./cmd/db init` (empty installed root, safe to repeat; production start: migrate, then init), `go run ./cmd/db seed` (only on an empty DB; `-fixture acceptance|campus|empty`), `go run ./cmd/api` (:8080, `HTTP_ADDR`; needs `APP_ENV=dev|test|prod` in `.env`), `go vet ./...`, `go test ./internal/pathfinding -run TestName`, and `../scripts/go-test-remote.sh` (vet + test with the database on the test machine, `E2E_REMOTE` in `.env`; args go to go test, e.g. `./internal/persistence -run TestX -count=1`). Without `TEST_DATABASE_URL`, PostgreSQL tests skip: a green local run does not verify migrations or round trips. DB tests use unique schemas and drop them afterward.

Frontend (`frontend/`): `npm ci`, `npm run dev` (http://127.0.0.1:5174, proxies /api to :8080, `API_PROXY_TARGET`), `npm test` (vitest; one test: `npx vitest run <file> -t "name"`), `npm run typecheck`, `npm run build`, `npm run format:check` (`npm run format` fixes), `npm run test:e2e:remote` (8 lanes, ~3.5 min; `-- e2e/x.spec.ts` for one file).

E2E specs import `test`/`expect` from `e2e/fixtures.ts`, never from `@playwright/test`; lanes, `*.recording.spec.ts`, `freeUnit`/`staleDraft` and the campus fixture are in `docs/testing.md`. Before handoff, run Go tests, frontend tests, typecheck, and build. When `api/openapi.yaml` changes, lint it from `frontend/` with `npx --yes @redocly/cli lint ../api/openapi.yaml --extends minimal`.

## Architecture

Data flow: PostgreSQL → `persistence` loads a `topology.Snapshot` (installed, or installed + plan overlay) → pure domain packages → `httpapi` serializes; the frontend fetches via `src/shared/api.ts` (TanStack Query) and projects onto React Flow. Rules everywhere:

- Roles are explicit fields; never infer roles from names.
- Pathfinding is pure and follows physical continuity only (cables and front/rear bridges); map lines are drawing aids and never feed traversal.
- Installed topology, proposed topology (a plan overlay) and visual layout are separate models.
- Migrations are append-only: never edit an applied one. Startup never migrates or seeds.
- Names are shown as pieces (`TextPiece[]`, `Name`), never joined into one string.
- Feature CSS uses only the tokens of `src/shared/theme.css` (`var(--…)`).
- New UI goes in `src/features/<area>/`, not in `App.tsx`; pure, unit-tested modules plus thin components.

Read only the code map for the folder you touch: [backend](docs/code-map/backend.md) · [look and `src/shared/`](docs/code-map/frontend-look.md) · [App and frame, find](docs/code-map/frontend-frame.md) · [map, trace, inspector](docs/code-map/frontend-map.md) · [physical, paths, details, networks](docs/code-map/frontend-physical.md) · [planning, models, patching](docs/code-map/frontend-planning.md) · [inventory](docs/code-map/frontend-inventory.md).

## Keeping things in sync

With each finished item, update `api/openapi.yaml` (current executable API only, not future features), `frontend/src/shared/types.ts`, `docs/status.md` and the other docs listed in `docs/way-of-work.md` ("Keeping the docs true"). A new module gets its line in its `docs/code-map/` file. Don't claim behavior that isn't runnable, and never write the same fact in two docs.

## Saving tokens

- Agents read only the plan's Task section, the decision lines and the code-map file they need; never re-read CLAUDE.md.
- Pipe test output through `tail`.
- Report in about 15 lines.
- Update the e2e specs that assert what a task changes (grep `frontend/e2e`) in the same task.
