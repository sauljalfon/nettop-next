# Guest Viewer — short design (2026-12-15)

**Intent (the owner):** opening Net-Top lets you straight in as a Viewer, no sign-in page; you sign in only to become Planner, Editor or Admin. Accepted by the owner: a guest sees everything a Viewer sees (the whole network; on the test server Traefik's password still stands in front, on production anyone who can reach the address). Amends D60 (everyone signs in).

**Goals:** read without an account; sign in from the account circle in the header; sign out returns to Viewer.
**Non-goals:** no new role; no change to what Planner/Editor/Admin may do; Viewer accounts still exist.
**Anti-goals:** no change without a real signed-in account (History and Audit always name a person); no shared or built-in guest password.

**Approaches:** A (chosen, owner 2026-12-15): a request without a session is a Viewer for read-only routes; every write still needs a session. B (rejected): a hidden shared guest account the page signs into — a readable password, Audit full of "guest", shared settings.

**Design:**
- Server: `GUEST_VIEW=on|off` in `.env` (documented in `.env.example`; on for the test server; off = today's M7: no session, no access). With it on, the guard lets a session-less request through routes whose need is Viewer, as a guest (no user); every other need still answers 401. The session endpoint answers "guest" instead of 401 so the app knows. CSRF unchanged (writes need a session anyway).
- App: no sign-in gate when the server allows guests. The account circle in the header shows a plain person icon for a guest; its menu has **Sign in…** (opens the existing sign-in page; Back returns to the app) and the theme/settings rows that don't need an account. Signed in, the circle is as today; **Sign out** returns to guest Viewer instead of the sign-in page. Guest settings stay in the browser (as before M7). Viewer-off controls show their reason with "Sign in to …" where a sign-in would help.
- Docs: D60 amendment in decisions.md, status.md known limits, the deploy README (GUEST_VIEW), openapi (session answer for a guest).

**Left to the builder:** the exact words (into strings.ts, marked proposed for the owner), the icon, the tests' names.
**Size:** small — two tasks (server guest case + tests; app circle, sign-in/out flow, docs + e2e).
