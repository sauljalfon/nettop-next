package persistence

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"nettop.local/backend/internal/identity"
)

// Accounts (M7, D60/D63): sign-in, sessions, users and the audit reader.
// The password hash never leaves this file.

// IdleTimeout ends a session not seen for this long.
const IdleTimeout = 12 * time.Hour

// touchEvery: a session's last_seen_at is written at most this often.
const touchEvery = time.Minute

var (
	ErrBadCredentials = errors.New("the username or the password is wrong")
	ErrDeactivated    = errors.New("this account is deactivated")
	ErrSignedOut      = errors.New("signed out")
	ErrSessionExpired = errors.New("the session expired after 12 hours without activity")
	ErrLastAdmin      = errors.New("there must always be at least one active Admin")
	ErrSelfDeactivate = errors.New("you cannot deactivate yourself")
	ErrUserNotFound   = errors.New("user not found")
	ErrPasswordWrong  = errors.New("the current password is wrong")
	ErrPasswordSame   = errors.New("the new password is the current one")
	ErrRoleInvalid    = errors.New("unknown role")
	ErrNotAdmin       = errors.New("only an active Admin manages users")
)

// LockedError: too many wrong passwords for this username; refused until Until.
type LockedError struct{ Until time.Time }

func (e *LockedError) Error() string {
	return "too many wrong passwords until " + e.Until.UTC().Format(time.RFC3339)
}

// UsernameTakenError: another account has this username.
type UsernameTakenError struct{ Username string }

func (e *UsernameTakenError) Error() string {
	return fmt.Sprintf("the username %s is taken: choose another", e.Username)
}

// UserInfo is an account as the API may show it (never the hash).
type UserInfo struct {
	ID                 string
	Username           string
	DisplayName        string
	Role               identity.Role
	Active             bool
	MustChangePassword bool
	LastSignInAt       *time.Time
	CreatedAt          time.Time
}

func (u UserInfo) actor() identity.Actor {
	return identity.Actor{ID: u.ID, Username: u.Username, DisplayName: u.DisplayName, Role: u.Role}
}

// SignInResult: the new session's token (for the cookie only), the user, their
// settings and when they signed in before this time.
type SignInResult struct {
	Token            string
	User             UserInfo
	Settings         identity.Settings
	PreviousSignInAt *time.Time
}

type NewUser struct {
	Username    string
	DisplayName string
	Role        identity.Role
	Password    string
}

// UserChange: a nil field is not changed.
type UserChange struct {
	DisplayName *string
	Role        *identity.Role
	Active      *bool
}

const userColumns = `id, username, display_name, role, active, must_change_password, last_sign_in_at, created_at`

func scanUser(row pgx.Row, extra ...any) (UserInfo, error) {
	var u UserInfo
	var role string
	err := row.Scan(append([]any{&u.ID, &u.Username, &u.DisplayName, &role, &u.Active, &u.MustChangePassword, &u.LastSignInAt, &u.CreatedAt}, extra...)...)
	u.Role = identity.Role(role)
	return u, err
}

// SignIn checks the lockout, then the password, then that the account is
// active, and on success opens a session.
//
// Each attempt is recorded as a failure before its password is checked, under
// a lock on the username, so a burst of parallel attempts is answered at most
// Failures times; the right password deletes the failures again.
func (s *Store) SignIn(ctx context.Context, username, password string) (SignInResult, error) {
	name, err := identity.NormalizeUsername(username)
	if err != nil {
		// No account can have this name: compare anyway, so it takes the same time.
		identity.DummyVerify(password)
		return SignInResult{}, ErrBadCredentials
	}
	var user UserInfo
	var hash string
	known := false
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		// Housekeeping: idle sessions.
		if _, err := tx.Exec(ctx, `DELETE FROM sessions WHERE last_seen_at <= now() - make_interval(secs => $1)`, IdleTimeout.Seconds()); err != nil {
			return err
		}
		if err := reserveAttempt(ctx, tx, name); err != nil {
			return err
		}
		u, err := scanUser(tx.QueryRow(ctx, `SELECT `+userColumns+`, password_hash FROM users WHERE username=$1`, name), &hash)
		if err == nil {
			user, known = u, true
		} else if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
		return nil
	})
	if err != nil {
		return SignInResult{}, err
	}
	if !known {
		identity.DummyVerify(password)
	}
	if !known || !identity.VerifyPassword(hash, password) {
		return SignInResult{}, ErrBadCredentials
	}
	if hook, ok := ctx.Value(afterPasswordCheckKey{}).(func()); ok {
		hook()
	}
	if _, err := s.pool.Exec(ctx, `DELETE FROM sign_in_failures WHERE username=$1`, name); err != nil {
		return SignInResult{}, err
	}
	if !user.Active {
		return SignInResult{}, ErrDeactivated
	}
	token, tokenHash := identity.NewToken()
	result := SignInResult{Token: token, PreviousSignInAt: user.LastSignInAt}
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		// Only if the password checked is still the account's and it is still
		// active: a reset or a deactivation during the check wins.
		var settings []byte
		u, err := scanUser(tx.QueryRow(ctx, `UPDATE users SET last_sign_in_at=now() WHERE id=$1 AND password_hash=$2 AND active RETURNING `+userColumns+`, settings`, user.ID, hash), &settings)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrBadCredentials
		}
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO sessions(token_hash, user_id) VALUES ($1,$2)`, tokenHash, user.ID); err != nil {
			return err
		}
		result.User = u
		return json.Unmarshal(settings, &result.Settings)
	})
	if err != nil {
		return SignInResult{}, err
	}
	return result, nil
}

// reserveAttempt is the lockout shared by sign-in and Change password. Under
// a lock on the (lower-cased) username it drops failures too old to matter,
// answers *LockedError when the username is locked, and otherwise records this
// attempt as a failure before its password is checked; the caller deletes the
// failures when the password turns out right.
func reserveAttempt(ctx context.Context, tx pgx.Tx, name string) error {
	lock := identity.DefaultLockout
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended('sign-in:' || $1, 0))`, name); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM sign_in_failures WHERE at <= now() - make_interval(secs => $1)`, (lock.Window + lock.Wait).Seconds()); err != nil {
		return err
	}
	var now time.Time
	var failures []time.Time
	if err := tx.QueryRow(ctx, `SELECT now(), coalesce(array_agg(at) FILTER (WHERE at IS NOT NULL), '{}') FROM (SELECT at FROM sign_in_failures WHERE username=$1) f`, name).Scan(&now, &failures); err != nil {
		return err
	}
	if locked, until := lock.Locked(failures, now); locked {
		return &LockedError{Until: until}
	}
	// Reserve the attempt: it counts unless the password turns out right.
	_, err := tx.Exec(ctx, `INSERT INTO sign_in_failures(username) VALUES ($1)`, name)
	return err
}

// afterPasswordCheckKey carries a test's hook, run by SignIn right after a
// right password, to stage a change made during the comparison.
type afterPasswordCheckKey struct{}

// SessionUser reads the session's user: ErrSignedOut without one (or for a
// deactivated account), ErrSessionExpired (and deletes it) after 12 hours
// idle. touch refreshes last_seen_at when older than a minute.
func (s *Store) SessionUser(ctx context.Context, token string, touch bool) (identity.Actor, UserInfo, error) {
	hash := identity.HashToken(token)
	var seconds float64
	u, err := scanUser(s.pool.QueryRow(ctx, `SELECT u.id, u.username, u.display_name, u.role, u.active, u.must_change_password, u.last_sign_in_at, u.created_at,
			extract(epoch FROM now() - s.last_seen_at)::float8
		FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash=$1`, hash), &seconds)
	if errors.Is(err, pgx.ErrNoRows) {
		return identity.Actor{}, UserInfo{}, ErrSignedOut
	}
	if err != nil {
		return identity.Actor{}, UserInfo{}, err
	}
	idle := time.Duration(seconds * float64(time.Second))
	if idle >= IdleTimeout {
		if _, err := s.pool.Exec(ctx, `DELETE FROM sessions WHERE token_hash=$1`, hash); err != nil {
			return identity.Actor{}, UserInfo{}, err
		}
		return identity.Actor{}, UserInfo{}, ErrSessionExpired
	}
	if !u.Active {
		return identity.Actor{}, UserInfo{}, ErrSignedOut
	}
	if touch && idle > touchEvery {
		if _, err := s.pool.Exec(ctx, `UPDATE sessions SET last_seen_at=now() WHERE token_hash=$1`, hash); err != nil {
			return identity.Actor{}, UserInfo{}, err
		}
	}
	return u.actor(), u, nil
}

// SignOut ends the session (none is fine).
func (s *Store) SignOut(ctx context.Context, token string) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM sessions WHERE token_hash=$1`, identity.HashToken(token))
	return err
}

// ChangeOwnPassword changes the session user's password. The current one may
// be omitted only while a new password is required. A current password given
// goes through the sign-in lockout (*LockedError when locked; a wrong one
// counts as a failure, a right one clears them). The user's other sessions
// end; the current one stays.
func (s *Store) ChangeOwnPassword(ctx context.Context, token string, current *string, next string) error {
	tokenHash := identity.HashToken(token)
	var hash string
	u, err := scanUser(s.pool.QueryRow(ctx, `SELECT u.id, u.username, u.display_name, u.role, u.active, u.must_change_password, u.last_sign_in_at, u.created_at, u.password_hash
		FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash=$1`, tokenHash), &hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrSignedOut
	}
	if err != nil {
		return err
	}
	if current == nil && !u.MustChangePassword {
		return ErrPasswordWrong
	}
	if current != nil {
		if err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error { return reserveAttempt(ctx, tx, u.Username) }); err != nil {
			return err
		}
		if !identity.VerifyPassword(hash, *current) {
			return ErrPasswordWrong
		}
		if _, err := s.pool.Exec(ctx, `DELETE FROM sign_in_failures WHERE username=$1`, u.Username); err != nil {
			return err
		}
	}
	if err := identity.CheckPassword(next); err != nil {
		return err
	}
	if identity.VerifyPassword(hash, next) {
		return ErrPasswordSame
	}
	nextHash, err := identity.HashPassword(next)
	if err != nil {
		return err
	}
	ctx = identity.WithActor(ctx, u.actor())
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `UPDATE users SET password_hash=$2, must_change_password=false WHERE id=$1 AND password_hash=$3`, u.ID, nextHash, hash)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 { // changed meanwhile: check again
			return ErrPasswordWrong
		}
		if _, err := tx.Exec(ctx, `DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2`, u.ID, tokenHash); err != nil {
			return err
		}
		return writeAudit(ctx, tx, AuditEntry{Kind: "user", Action: "change_password", ObjectKind: "user", ObjectID: u.ID, ObjectLabel: u.DisplayName})
	})
}

// Settings reads the actor's own settings.
func (s *Store) Settings(ctx context.Context) (identity.Settings, error) {
	actor, ok := identity.ActorFrom(ctx)
	if !ok || actor.ID == "" {
		return identity.Settings{}, identity.ErrNoActor
	}
	var raw []byte
	if err := s.pool.QueryRow(ctx, `SELECT settings FROM users WHERE id=$1`, actor.ID).Scan(&raw); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return identity.Settings{}, ErrUserNotFound
		}
		return identity.Settings{}, err
	}
	var out identity.Settings
	return out, json.Unmarshal(raw, &out)
}

// SaveSettings merges the given settings into the actor's own. A preference,
// not a change of the network: not audited.
func (s *Store) SaveSettings(ctx context.Context, next identity.Settings) (identity.Settings, error) {
	actor, ok := identity.ActorFrom(ctx)
	if !ok || actor.ID == "" {
		return identity.Settings{}, identity.ErrNoActor
	}
	if err := next.Validate(); err != nil {
		return identity.Settings{}, err
	}
	var merged identity.Settings
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		var raw []byte
		if err := tx.QueryRow(ctx, `SELECT settings FROM users WHERE id=$1 FOR UPDATE`, actor.ID).Scan(&raw); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return ErrUserNotFound
			}
			return err
		}
		var stored identity.Settings
		if err := json.Unmarshal(raw, &stored); err != nil {
			return err
		}
		merged = stored.Merge(next)
		body, err := json.Marshal(merged)
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `UPDATE users SET settings=$2::jsonb WHERE id=$1`, actor.ID, body)
		return err
	})
	return merged, err
}

// Users lists every account, by display name.
func (s *Store) Users(ctx context.Context) ([]UserInfo, error) {
	rows, err := s.pool.Query(ctx, `SELECT `+userColumns+` FROM users ORDER BY lower(display_name), username`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []UserInfo{}
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, u)
	}
	return out, rows.Err()
}

// checkNewUser normalizes and checks a new account and hashes its password.
func checkNewUser(u NewUser) (NewUser, string, error) {
	var err error
	if u.Username, err = identity.NormalizeUsername(u.Username); err != nil {
		return u, "", err
	}
	if u.DisplayName, err = identity.CheckDisplayName(u.DisplayName); err != nil {
		return u, "", err
	}
	if _, err = identity.ParseRole(string(u.Role)); err != nil {
		return u, "", fmt.Errorf("%w %q", ErrRoleInvalid, u.Role)
	}
	hash, err := identity.HashPassword(u.Password)
	return u, hash, err
}

func insertUser(ctx context.Context, tx pgx.Tx, u NewUser, hash string, mustChange bool) (UserInfo, error) {
	created, err := scanUser(tx.QueryRow(ctx, `INSERT INTO users(id, username, display_name, role, password_hash, must_change_password)
		VALUES ($1,$2,$3,$4,$5,$6) RETURNING `+userColumns, "user-"+rand.Text(), u.Username, u.DisplayName, string(u.Role), hash, mustChange))
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23505" && pg.ConstraintName == "users_username_key" {
		return UserInfo{}, &UsernameTakenError{Username: u.Username}
	}
	return created, err
}

// accountWriter is the actor of a user change: a user with an ID, or exactly
// the server command; any other actor without an ID is refused.
func accountWriter(ctx context.Context) (identity.Actor, error) {
	actor, ok := identity.ActorFrom(ctx)
	if !ok || (actor.ID == "" && actor != identity.ServerCommand) {
		return identity.Actor{}, identity.ErrNoActor
	}
	return actor, nil
}

// lockUsers locks every user (a small table) in one order, so concurrent
// user changes serialize, and returns them; a change that committed first is
// seen here (READ COMMITTED re-reads locked rows).
func lockUsers(ctx context.Context, tx pgx.Tx) ([]UserInfo, error) {
	rows, err := tx.Query(ctx, `SELECT `+userColumns+` FROM users ORDER BY id FOR UPDATE`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (UserInfo, error) { return scanUser(r) })
}

// checkActingAdmin refuses an actor who is no longer an active Admin in the
// locked users (demoted or deactivated since the request began). The server
// command passes.
func checkActingAdmin(actor identity.Actor, all []UserInfo) error {
	if actor.ID == "" {
		return nil
	}
	for _, u := range all {
		if u.ID == actor.ID {
			if u.Role == identity.Admin && u.Active {
				return nil
			}
			break
		}
	}
	return ErrNotAdmin
}

// CreateUser adds an account by the Admin in ctx; they choose their own
// password at the first sign-in (answer 2).
func (s *Store) CreateUser(ctx context.Context, n NewUser) (UserInfo, error) {
	actor, err := accountWriter(ctx)
	if err != nil {
		return UserInfo{}, err
	}
	n, hash, err := checkNewUser(n)
	if err != nil {
		return UserInfo{}, err
	}
	var created UserInfo
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		all, err := lockUsers(ctx, tx)
		if err != nil {
			return err
		}
		if err := checkActingAdmin(actor, all); err != nil {
			return err
		}
		if created, err = insertUser(ctx, tx, n, hash, true); err != nil {
			return err
		}
		return writeAudit(ctx, tx, AuditEntry{Kind: "user", Action: "create", ObjectKind: "user", ObjectID: created.ID, ObjectLabel: created.DisplayName, Details: map[string]any{"role": string(created.Role)}})
	})
	return created, err
}

// CreateAdmin is cmd/db create-admin: an active Admin who chose their own
// password, written by the server command (first: no active Admin existed).
func (s *Store) CreateAdmin(ctx context.Context, username, displayName, password string) (UserInfo, error) {
	ctx = identity.WithActor(ctx, identity.ServerCommand)
	n, hash, err := checkNewUser(NewUser{Username: username, DisplayName: displayName, Role: identity.Admin, Password: password})
	if err != nil {
		return UserInfo{}, err
	}
	var created UserInfo
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		var first bool
		if err := tx.QueryRow(ctx, `SELECT NOT EXISTS (SELECT 1 FROM users WHERE role='admin' AND active)`).Scan(&first); err != nil {
			return err
		}
		if created, err = insertUser(ctx, tx, n, hash, false); err != nil {
			return err
		}
		return writeAudit(ctx, tx, AuditEntry{Kind: "user", Action: "create_admin", ObjectKind: "user", ObjectID: created.ID, ObjectLabel: created.DisplayName, Details: map[string]any{"first": first}})
	})
	return created, err
}

// UpdateUser changes a display name, a role or whether the account is active,
// with every user locked, so the last active Admin always stays (also when
// two Admins demote each other at once). One audit row per changed field.
func (s *Store) UpdateUser(ctx context.Context, id string, c UserChange) (UserInfo, error) {
	actor, err := accountWriter(ctx)
	if err != nil {
		return UserInfo{}, err
	}
	if c.DisplayName != nil {
		name, err := identity.CheckDisplayName(*c.DisplayName)
		if err != nil {
			return UserInfo{}, err
		}
		c.DisplayName = &name
	}
	if c.Role != nil {
		if _, err := identity.ParseRole(string(*c.Role)); err != nil {
			return UserInfo{}, fmt.Errorf("%w %q", ErrRoleInvalid, *c.Role)
		}
	}
	if c.Active != nil && !*c.Active && id == actor.ID {
		return UserInfo{}, ErrSelfDeactivate
	}
	var updated UserInfo
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		all, err := lockUsers(ctx, tx)
		if err != nil {
			return err
		}
		var before *UserInfo
		admins := 0
		for i, u := range all {
			if u.ID == id {
				before = &all[i]
			} else if u.Role == identity.Admin && u.Active {
				admins++
			}
		}
		if before == nil {
			return ErrUserNotFound
		}
		after := *before
		if c.DisplayName != nil {
			after.DisplayName = *c.DisplayName
		}
		if c.Role != nil {
			after.Role = *c.Role
		}
		if c.Active != nil {
			after.Active = *c.Active
		}
		if after.Role == identity.Admin && after.Active {
			admins++
		}
		if admins == 0 {
			return ErrLastAdmin
		}
		if err := checkActingAdmin(actor, all); err != nil {
			return err
		}
		updated, err = scanUser(tx.QueryRow(ctx, `UPDATE users SET display_name=$2, role=$3, active=$4 WHERE id=$1 RETURNING `+userColumns, id, after.DisplayName, string(after.Role), after.Active))
		if err != nil {
			return err
		}
		entry := func(action string, details map[string]any) error {
			return writeAudit(ctx, tx, AuditEntry{Kind: "user", Action: action, ObjectKind: "user", ObjectID: id, ObjectLabel: updated.DisplayName, Details: details})
		}
		if after.Role != before.Role {
			if err := entry("role", map[string]any{"from": string(before.Role), "to": string(after.Role)}); err != nil {
				return err
			}
		}
		if after.DisplayName != before.DisplayName {
			if err := entry("rename", map[string]any{"from": before.DisplayName, "to": after.DisplayName}); err != nil {
				return err
			}
		}
		if after.Active != before.Active {
			action := "reactivate"
			if !after.Active {
				action = "deactivate"
				if _, err := tx.Exec(ctx, `DELETE FROM sessions WHERE user_id=$1`, id); err != nil {
					return err
				}
			}
			if err := entry(action, nil); err != nil {
				return err
			}
		}
		return nil
	})
	return updated, err
}

// ResetPassword sets a password the user must replace at the next sign-in,
// ends their sessions and lifts a sign-in lockout.
func (s *Store) ResetPassword(ctx context.Context, id, password string) error {
	actor, err := accountWriter(ctx)
	if err != nil {
		return err
	}
	hash, err := identity.HashPassword(password)
	if err != nil {
		return err
	}
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		all, err := lockUsers(ctx, tx)
		if err != nil {
			return err
		}
		if err := checkActingAdmin(actor, all); err != nil {
			return err
		}
		var username, name string
		err = tx.QueryRow(ctx, `UPDATE users SET password_hash=$2, must_change_password=true WHERE id=$1 RETURNING username, display_name`, id, hash).Scan(&username, &name)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrUserNotFound
		}
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `DELETE FROM sessions WHERE user_id=$1`, id); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `DELETE FROM sign_in_failures WHERE username=$1`, username); err != nil {
			return err
		}
		return writeAudit(ctx, tx, AuditEntry{Kind: "user", Action: "reset_password", ObjectKind: "user", ObjectID: id, ObjectLabel: name})
	})
}
