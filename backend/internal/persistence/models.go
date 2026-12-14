package persistence

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

// Switch models are library data like networks: no method here touches
// installed_topology or a plan, so no revision changes and no draft goes stale.
// Every write needs an actor and writes one audit row with the model's name.

func duplicateModelName(err error) error {
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23505" && pg.ConstraintName == "switch_models_name_unique" {
		return fmt.Errorf("%w: a device model with this name already exists (ignoring case)", topology.ErrDuplicateName)
	}
	return err
}

// SwitchModels lists every model by name, ignoring case.
func (s *Store) SwitchModels(ctx context.Context) ([]planning.SwitchModel, error) {
	rows, err := s.pool.Query(ctx, `SELECT id,name,manufacturer,height,port_groups,device_type,coalesce(device_text,'') FROM switch_models ORDER BY lower(btrim(name)), id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []planning.SwitchModel{}
	for rows.Next() {
		var m planning.SwitchModel
		var groups []byte
		if err = rows.Scan(&m.ID, &m.Name, &m.Manufacturer, &m.Height, &groups, &m.DeviceType, &m.DeviceText); err != nil {
			return nil, err
		}
		if err = json.Unmarshal(groups, &m.PortGroups); err != nil {
			return nil, err
		}
		list = append(list, m)
	}
	return list, rows.Err()
}

// CreateSwitchModel validates and stores a model under a server-generated ID.
func (s *Store) CreateSwitchModel(ctx context.Context, m planning.SwitchModel) (planning.SwitchModel, error) {
	if _, err := actorOf(ctx); err != nil {
		return planning.SwitchModel{}, err
	}
	if err := planning.ValidateSwitchModel(&m); err != nil {
		return planning.SwitchModel{}, err
	}
	groups, err := json.Marshal(m.PortGroups)
	if err != nil {
		return planning.SwitchModel{}, err
	}
	m.ID = "model-" + rand.Text()
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return planning.SwitchModel{}, err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `INSERT INTO switch_models(id,name,manufacturer,height,port_groups,device_type,device_text) VALUES($1,$2,$3,$4,$5,$6,nullif($7,''))`, m.ID, m.Name, m.Manufacturer, m.Height, groups, m.DeviceType, m.DeviceText); err != nil {
		return planning.SwitchModel{}, duplicateModelName(err)
	}
	if err = writeAudit(ctx, tx, AuditEntry{Kind: "model", Action: "create", ObjectKind: "model", ObjectID: m.ID, ObjectLabel: m.Name}); err != nil {
		return planning.SwitchModel{}, err
	}
	return m, tx.Commit(ctx)
}

// UpdateSwitchModel replaces a model's name, manufacturer, height, groups and type.
// Switches already added are never touched.
func (s *Store) UpdateSwitchModel(ctx context.Context, id string, m planning.SwitchModel) (planning.SwitchModel, error) {
	if _, err := actorOf(ctx); err != nil {
		return planning.SwitchModel{}, err
	}
	if err := planning.ValidateSwitchModel(&m); err != nil {
		return planning.SwitchModel{}, err
	}
	groups, err := json.Marshal(m.PortGroups)
	if err != nil {
		return planning.SwitchModel{}, err
	}
	m.ID = id
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return planning.SwitchModel{}, err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `UPDATE switch_models SET name=$2, manufacturer=$3, height=$4, port_groups=$5, device_type=$6, device_text=nullif($7,''), updated_at=now() WHERE id=$1`, id, m.Name, m.Manufacturer, m.Height, groups, m.DeviceType, m.DeviceText)
	if err != nil {
		return planning.SwitchModel{}, duplicateModelName(err)
	}
	if tag.RowsAffected() == 0 {
		return planning.SwitchModel{}, fmt.Errorf("%w: %s", topology.ErrModelNotFound, id)
	}
	if err = writeAudit(ctx, tx, AuditEntry{Kind: "model", Action: "update", ObjectKind: "model", ObjectID: id, ObjectLabel: m.Name}); err != nil {
		return planning.SwitchModel{}, err
	}
	return m, tx.Commit(ctx)
}

// DeleteSwitchModel removes a model; the switches that copied it keep their ports.
func (s *Store) DeleteSwitchModel(ctx context.Context, id string) error {
	if _, err := actorOf(ctx); err != nil {
		return err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var name string
	err = tx.QueryRow(ctx, `DELETE FROM switch_models WHERE id=$1 RETURNING name`, id).Scan(&name)
	if errors.Is(err, pgx.ErrNoRows) {
		return fmt.Errorf("%w: %s", topology.ErrModelNotFound, id)
	}
	if err != nil {
		return err
	}
	if err = writeAudit(ctx, tx, AuditEntry{Kind: "model", Action: "delete", ObjectKind: "model", ObjectID: id, ObjectLabel: name}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
