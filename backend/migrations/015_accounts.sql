-- M7 (D60, D63): accounts, sessions, the sign-in lockout, the audit trail, and
-- who made each change.
-- Two-version safe: this migration only adds tables, nullable columns and
-- checks on the new columns. The previous app version never reads or writes
-- them: its change_log rows simply have no user, its drafts no owner, and its
-- Record still writes the typed recorded_by that plans_record_state (007)
-- keeps requiring. Nothing existing is rewritten.

-- Accounts, created by an Admin or cmd/db. Usernames are stored lower-case and
-- never change; users are never deleted (nothing references them ON DELETE),
-- so every History and Audit entry keeps its name. settings are the account's
-- own settings (theme, language, numbering).
CREATE TABLE users (
    id text PRIMARY KEY,
    username text NOT NULL CHECK (username ~ '^[a-z0-9._-]{3,64}$'),
    display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 100),
    role text NOT NULL CHECK (role IN ('viewer','planner','editor','admin')),
    password_hash text NOT NULL,
    must_change_password boolean NOT NULL DEFAULT false,
    active boolean NOT NULL DEFAULT true,
    settings jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(settings) = 'object'),
    created_at timestamptz NOT NULL DEFAULT now(),
    last_sign_in_at timestamptz NULL,
    UNIQUE (username)
);

-- Signed-in sessions. Only the SHA-256 of the cookie's token is kept, never
-- the token. A session is valid while it was seen within the idle timeout.
CREATE TABLE sessions (
    token_hash bytea PRIMARY KEY,
    user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions (user_id);

-- Wrong passwords per username (known or not), for the lockout; kept in the
-- database so several API replicas count together.
CREATE TABLE sign_in_failures (
    username text NOT NULL,
    at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sign_in_failures_username_at ON sign_in_failures (username, at);

-- The audit trail of every change: who (actor_id NULL is the server command),
-- when, what. Names are kept in object_label and details as they were then, so
-- an entry still reads after a rename or a removal.
CREATE TABLE audit_log (
    id bigserial PRIMARY KEY,
    at timestamptz NOT NULL DEFAULT now(),
    actor_id text NULL REFERENCES users(id),
    kind text NOT NULL CHECK (kind IN ('fix','approval','record','network','model','user')),
    action text NOT NULL,
    object_kind text NOT NULL,
    object_id text NOT NULL,
    object_label text NOT NULL,
    details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object')
);
CREATE INDEX audit_log_at ON audit_log (at DESC, id DESC);
CREATE INDEX audit_log_actor ON audit_log (actor_id, at DESC);
CREATE INDEX audit_log_kind ON audit_log (kind, at DESC);
CREATE INDEX audit_log_object ON audit_log (object_id);

-- Who made each direct fix; NULL is a fix from before accounts.
ALTER TABLE change_log ADD COLUMN user_id text NULL REFERENCES users(id);

-- Who owns each draft, its approval state, and the account that recorded it.
-- All NULL on plans from before accounts (no owner; recorded plans keep their
-- typed recorded_by). requested_by stays after recording: the requester is
-- kept. No check ties approval to status, so the previous version may record a
-- requested draft during a rollback without failing.
ALTER TABLE plans
    ADD COLUMN created_by text NULL REFERENCES users(id),
    ADD COLUMN approval text NULL CHECK (approval IN ('requested','sent_back')),
    ADD COLUMN requested_by text NULL REFERENCES users(id),
    ADD COLUMN requested_at timestamptz NULL,
    ADD COLUMN request_note text NULL CHECK (request_note IS NULL OR length(request_note) <= 500),
    ADD COLUMN sent_back_by text NULL REFERENCES users(id),
    ADD COLUMN sent_back_at timestamptz NULL,
    ADD COLUMN send_back_note text NULL CHECK (send_back_note IS NULL OR length(btrim(send_back_note)) BETWEEN 1 AND 500),
    ADD COLUMN recorded_by_user text NULL REFERENCES users(id),
    ADD CONSTRAINT plans_approval_state CHECK (
        (approval IS DISTINCT FROM 'requested' OR (requested_by IS NOT NULL AND requested_at IS NOT NULL))
        AND (approval IS DISTINCT FROM 'sent_back' OR (sent_back_by IS NOT NULL AND sent_back_at IS NOT NULL AND send_back_note IS NOT NULL))
    );
