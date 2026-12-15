# Guest Viewer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** opening Net-Top without a session gives Viewer access (a guest); signing in, from the account circle, gives the account's role; every write still needs a signed-in account.

**Architecture:** the server's `guard` (backend/internal/httpapi/auth.go) lets a request with **no session cookie** through routes whose need is `viewer`, with no actor in the context, when `Options.GuestView` is on; every 401 refusal then carries `fields.guest: true`, which is how the app learns guests are allowed. The app's session store gains a `guest` state that renders the frame (not the sign-in page); the account circle opens the sign-in page on demand.

**Tech Stack:** Go (net/http), React + TS (TanStack Query, useSyncExternalStore store), Playwright (remote only).

**Spec:** `docs/superpowers/specs/2026-12-15-guest-viewer-design.md` (owner-approved 2026-12-15).

## Global Constraints

- `GUEST_VIEW=on|off` in `.env`; anything other than `on` (including unset) is **off**, which is exactly today's M7 behaviour. Documented in `.env.example`, passed through `infra/compose/compose.yaml`'s `x-api-env`, and `on` in the deploy README's test-server instructions.
- A guest never writes: no route above `viewer` and no `session`-need route admits a request without a session. Nothing is written with an empty actor (the existing actor checks stay).
- A request **with** a cookie is handled exactly as today (expired → 401 `session_expired`, must-change → 403, role → 403); the guest path applies only when there is no token.
- CSRF rules unchanged for everyone (guest `POST /api/traces` and `POST /api/plans/{id}/check` still need `X-Net-Top: 1` and same Origin).
- Words only from `features/account/strings.ts`; new words marked *proposed* for the owner in the report: `Sign in…` (menu item), `Guest` (circle label / accessible name "Guest, not signed in"), `Back` (sign-in page, guest only), and the guest reason `Sign in to change this.`
- Feature CSS only through `src/shared/theme.css` tokens. Roles are explicit, never inferred.
- Rules: no e2e by implementers; no Docker; Go DB tests only via `scripts/go-test-remote.sh`.

## Review Focus

1. **Expired cookie on a guest server:** the person sees "your session ended" once and continues as a guest (not a silent downgrade, not a sign-in wall). Test in Task 2's store test.
2. **A guest tries a write** (e.g. `POST /api/plans`): 401 `signed_out` with `fields.guest: true`, the app shows the guest reason, nothing written. Go test in Task 1.
3. **Must-change-password account:** still forced to the new-password page; the guest path never applies with a token. Go test in Task 1.
4. **`GUEST_VIEW` unset or `ON`/`yes`:** off (only the exact `on` turns it on). Go test in Task 1.
5. **Sign out on a guest server:** lands in the guest frame, not the sign-in page, and the last user's status lines and tab title are cleared as today. Store test in Task 2.

---

### Task 1: the server's guest

**Files:**
- Modify: `backend/internal/httpapi/auth.go` (`Options.GuestView bool`; `guard`; `refuse` call sites for 401 add `guest: true` when on)
- Modify: `backend/internal/httpapi/approval_api.go` / `backend/internal/governance` only as needed so a plan's `allowed.reasons` for **no actor** carry code `guest` and the message `Sign in to change this.`
- Modify: `backend/cmd/api/environment.go` (+ test): `guestView(os.Getenv("GUEST_VIEW")) bool`; `backend/cmd/api/main.go` passes it.
- Modify: `backend/cmd/testserver/main.go`: `GuestView: true` (the e2e runs as the test server will).
- Modify: `.env.example`, `infra/compose/compose.yaml` (`GUEST_VIEW: ${GUEST_VIEW:-off}` in `x-api-env`), `api/openapi.yaml` (the 401 body's `fields.guest`; viewer routes callable without the cookie when the server allows guests).
- Test: `backend/internal/httpapi/auth_test.go` (or the existing guard test file).

**Interfaces — Produces:** 401 JSON `{"code": "...", "message": "...", "fields": {"guest": true}}` when `GuestView`; viewer routes answer 200 without a cookie when `GuestView`; plans' `allowed` all false with `reasons.*.code == "guest"` for a guest.

- [ ] **Step 1: failing tests** (table over `New(..., Options{GuestView: on})`):
  - `TestGuestReadsViewerRoutes`: on, no cookie, `GET /api/topology` → 200; off → 401 without `fields.guest`.
  - `TestGuestNeverWrites`: on, no cookie, `POST /api/plans` (with CSRF header) → 401 `signed_out`, `fields.guest == true`; every route in `s.routes()` with need > viewer or == session → 401 without a cookie (loop the table).
  - `TestGuestCSRFUnchanged`: on, no cookie, `POST /api/traces` without `X-Net-Top` → 403 `csrf`.
  - `TestCookieBeatsGuest`: on, an expired cookie on `GET /api/topology` → 401 `session_expired` (+ `guest: true`); a must-change account's cookie → 403 `password_change_required`.
  - `TestGuestPlanAllowedClosed`: on, no cookie, `GET /api/plans` → every `allowed` flag false, reasons code `guest`.
  - `TestGuestViewFromEnv` (cmd/api): `"on"` → true; `""`, `"off"`, `"ON"`, `"yes"` → false.
- [ ] **Step 2:** run `cd backend && go test ./internal/httpapi ./cmd/api` — expect FAIL (no `GuestView`).
- [ ] **Step 3:** implement. In `guard`, after the public check: `if token == "" && s.options.GuestView && rt.need == viewer { h(w, r); return }` (no actor, no session in context); every 401 `refuse` adds `guest: true` when on (one helper `s.refuse401(w, code, msg)`).
- [ ] **Step 4:** `go vet ./...`, `go test ./internal/httpapi ./cmd/api ./internal/governance`, then `scripts/go-test-remote.sh` — all PASS. Lint openapi from `frontend/`: `npx --yes @redocly/cli lint ../api/openapi.yaml --extends minimal`.
- [ ] **Step 5:** report; the coordinator commits.

### Task 2: the app's guest, the circle, the docs

**Files:**
- Modify: `frontend/src/shared/api.ts` (`APIError.fields.guest` read; a 401 with `guest` → `session.guest(note)` instead of signed-out).
- Modify: `frontend/src/features/account/session.ts` (+ `session.test.ts`): `SessionState` gains `{ state: 'guest'; note?: SignedOutNote; signingIn: boolean }`; store methods `openSignIn(): void`, `closeSignIn(): void`; `can(ability)` for a guest = the Viewer abilities only (the same list a Viewer session's `can` has: take it from one constant, not a copy); sign-out on a guest server → `guest`.
- Modify: `frontend/src/features/account/why.ts` (+ test): `whyNot(undefined, need)` while guest → `en.guest.why` ("Sign in to change this.").
- Modify: `frontend/src/features/account/AccountMenu.tsx`, `strings.ts`, `account.css`: guest circle (a person icon, accessible name "Guest, not signed in"); its menu: **Sign in…** and the settings rows that don't need an account; no Users / Audit / Change password / Sign out.
- Modify: `frontend/src/features/account/SignInPage.tsx`: a **Back** button when opened from guest (`closeSignIn`).
- Modify: `frontend/src/app/App.tsx`: `guest` and not `signingIn` → `<Frame />`; `guest` and `signingIn` → `<SignInPage … onBack>`.
- Modify: account-setting writers (`shared/themeMode.ts`, `features/physical/hdfNumbering.ts`, `features/settings/SettingsPanel.tsx`): for a guest, `localStorage` only, no account write.
- Modify: specs that assert the sign-in gate (grep `frontend/e2e` for `SignInPage`, `signin`, `signed-out`): `e2e/signin.spec.ts` reaches the page from the circle. New `e2e/guest.spec.ts`: GV-01 open `/` with no session → the map, the circle says Guest, Add is off with "Sign in to change this."; GV-02 circle → Sign in… → sign in as planner → circle shows initials, Add on; Sign out → Guest again, map still shown; GV-03 Back from the sign-in page returns to the map.
- Docs: `docs/decisions.md` (a new D-number: the owner's 2026-12-15 guest Viewer, amending D60), `docs/status.md` (what runs, known limits: a guest sees the whole network; off on any server without `GUEST_VIEW=on`), `infra/compose/README.md` (`GUEST_VIEW=on` for the test server), `docs/code-map/frontend-frame.md` / backend code map lines for what changed, `docs/acceptance-tests.md` (GV-01..03).

**Interfaces — Consumes:** Task 1's 401 `fields.guest`; viewer routes 200 without a cookie.

- [ ] **Step 1: failing unit tests:** store: first read 401 `{guest:true}` → `guest`; 401 without guest → `signed-out` (today); `openSignIn` / `closeSignIn` toggle `signingIn`; sign-in from guest → `signed-in`; sign-out with guest → `guest` and `signedOutPage()` called; expired cookie (401 `session_expired`, guest) → `guest` with note `expired`; `can('plan')` false and `can` of a Viewer ability true for a guest. why: guest → "Sign in to change this.". AccountMenu: guest renders "Guest, not signed in" and only Sign in… plus settings.
- [ ] **Step 2:** `npx vitest run src/features/account` — FAIL.
- [ ] **Step 3:** implement as listed.
- [ ] **Step 4:** `npm test`, `npm run typecheck`, `npm run build`, `npm run format:check` — PASS.
- [ ] **Step 5:** report; the coordinator runs the full remote e2e and commits.
