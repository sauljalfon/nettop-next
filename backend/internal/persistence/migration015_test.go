package persistence

import (
	"context"
	"testing"
)

// rewindTo014 returns a migrated database to 014, as it was before migration 015:
// no accounts, no sessions, no audit trail, no new columns.
func rewindTo014(t *testing.T, s *Store) {
	t.Helper()
	_, err := s.pool.Exec(context.Background(), `
		ALTER TABLE plans DROP CONSTRAINT plans_approval_state,
			DROP COLUMN created_by, DROP COLUMN approval, DROP COLUMN requested_by, DROP COLUMN requested_at,
			DROP COLUMN request_note, DROP COLUMN sent_back_by, DROP COLUMN sent_back_at, DROP COLUMN send_back_note,
			DROP COLUMN recorded_by_user;
		ALTER TABLE change_log DROP COLUMN user_id;
		DROP TABLE audit_log, sign_in_failures, sessions, users;
		DELETE FROM schema_migrations WHERE name='015_accounts.sql'`)
	if err != nil {
		t.Fatal(err)
	}
}

// Migration015: on a database at 014 with a draft, a recorded plan (typed
// Recorded by) and a change_log row, 015 rewrites nothing, leaves every new
// column NULL, and the previous version's Record still records the draft.
func TestMigration015KeepsTodaysDataAndThePreviousRecord(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()
	rewindTo014(t, s)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := s.pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	// Drafts as the previous version's CreatePlan wrote them (today's
	// CreatePlan writes created_by, which 014 does not have).
	exec(`INSERT INTO plans(id,name,base_revision,revision,additions) VALUES ('old-draft','Before accounts','acceptance-1',1,'{"equipment":[],"updates":[],"subpanels":[],"endpoints":[],"links":[]}'),
		('old-draft-2','Before accounts 2','acceptance-1',1,'{"equipment":[],"updates":[],"subpanels":[],"endpoints":[],"links":[]}')`)
	exec(`INSERT INTO plans(id,name,base_revision,revision,additions,status,recorded_at,record_note,recorded_by) VALUES ('old-recorded','Old recorded','acceptance-1',2,'{"equipment":[],"updates":[],"endpoints":[],"links":[]}','recorded',now(),'Done','Rina')`)
	exec(`INSERT INTO change_log(entity_kind,entity_id,field,old_value,new_value) VALUES('equipment','agg-03','name','AGG-03','AGG-03A')`)

	snapshot := func() (string, string) {
		t.Helper()
		var plans, log string
		if err := s.pool.QueryRow(ctx, `SELECT
			(SELECT jsonb_agg(to_jsonb(p) - ARRAY['created_by','approval','requested_by','requested_at','request_note','sent_back_by','sent_back_at','send_back_note','recorded_by_user'] ORDER BY p.id)::text FROM plans p),
			(SELECT jsonb_agg(to_jsonb(c) - 'user_id' ORDER BY c.id)::text FROM change_log c)`).Scan(&plans, &log); err != nil {
			t.Fatal(err)
		}
		return plans, log
	}
	plansBefore, logBefore := snapshot()
	if err := s.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	plansAfter, logAfter := snapshot()
	if plansBefore != plansAfter || logBefore != logAfter {
		t.Fatalf("015 rewrote rows:\nplans %s\n   -> %s\nlog %s\n -> %s", plansBefore, plansAfter, logBefore, logAfter)
	}
	var notNull int
	if err := s.pool.QueryRow(ctx, `SELECT
		(SELECT count(*) FROM plans WHERE created_by IS NOT NULL OR approval IS NOT NULL OR requested_by IS NOT NULL OR recorded_by_user IS NOT NULL)
		+ (SELECT count(*) FROM change_log WHERE user_id IS NOT NULL)`).Scan(&notNull); err != nil {
		t.Fatal(err)
	}
	if notNull != 0 {
		t.Fatalf("%d rows got a user or an approval state", notNull)
	}
	var typed string
	if err := s.pool.QueryRow(ctx, `SELECT recorded_by FROM plans WHERE id='old-recorded'`).Scan(&typed); err != nil || typed != "Rina" {
		t.Fatalf("the typed Recorded by stays: %q, %v", typed, err)
	}

	// The previous version's Record statement (record.go before M7 Task 3)
	// still records a draft on the migrated database.
	exec(`UPDATE plans SET status='recorded', recorded_at=now(), record_note=$2, recorded_by=$3, revision=revision+1, updated_at=now() WHERE id=$1`,
		"old-draft", "Recorded by the previous version", "Rina")
	var status, by string
	if err := s.pool.QueryRow(ctx, `SELECT status, recorded_by FROM plans WHERE id='old-draft'`).Scan(&status, &by); err != nil || status != "recorded" || by != "Rina" {
		t.Fatalf("recorded: %q %q %v", status, by, err)
	}
	// Today's Record reads a draft from before accounts as ownerless; the
	// server command records it with the typed name.
	old, err := s.Plan(ctx, "old-draft-2")
	if err != nil || old.CreatedBy != nil || old.Approval != nil {
		t.Fatalf("old draft: %+v %v", old, err)
	}
	if _, _, err := s.Record(serverCtx(), "old-draft-2", "1", "Recorded now", "Rina"); err != nil {
		t.Fatalf("today's Record of an old draft: %v", err)
	}

	// The approval check refuses a request without its requester.
	if _, err := s.pool.Exec(ctx, `UPDATE plans SET approval='requested', requested_at=now() WHERE id='old-recorded'`); err == nil {
		t.Fatal("approval='requested' without requested_by must be refused")
	}
	if _, err := s.pool.Exec(ctx, `UPDATE plans SET approval='sent_back', sent_back_at=now(), send_back_note='x' WHERE id='old-recorded'`); err == nil {
		t.Fatal("approval='sent_back' without sent_back_by must be refused")
	}
}
