package persistence

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"nettop.local/backend/internal/topology"
)

func TestDeviceModelTypeRoundTrips(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()

	router := modelInput("ISR 4331")
	router.DeviceType = "router"
	created, err := s.CreateSwitchModel(ctx, router)
	if err != nil {
		t.Fatal(err)
	}
	if created.DeviceType != "router" || created.DeviceText != "" {
		t.Fatalf("created: %+v", created)
	}
	other := modelInput("WLC 3504")
	other.DeviceType, other.DeviceText = "other", " Wireless controller "
	createdOther, err := s.CreateSwitchModel(ctx, other)
	if err != nil {
		t.Fatal(err)
	}
	plain, err := s.CreateSwitchModel(ctx, modelInput("C9300"))
	if err != nil {
		t.Fatal(err)
	}

	list, err := s.SwitchModels(ctx)
	if err != nil || len(list) != 3 {
		t.Fatalf("list: %+v %v", list, err)
	}
	byID := map[string]any{}
	for _, m := range list {
		byID[m.ID] = m
	}
	for _, want := range []any{created, createdOther, plain} {
		id := reflect.ValueOf(want).FieldByName("ID").String()
		if !reflect.DeepEqual(byID[id], want) {
			t.Fatalf("round trip of %s: %+v vs %+v", id, byID[id], want)
		}
	}
	if plain.DeviceType != "switch" || createdOther.DeviceText != "Wireless controller" {
		t.Fatalf("defaults: %+v %+v", plain, createdOther)
	}

	// Update changes the type and its text together.
	createdOther.DeviceType, createdOther.DeviceText = "server", ""
	got, err := s.UpdateSwitchModel(ctx, createdOther.ID, createdOther)
	if err != nil || got.DeviceType != "server" || got.DeviceText != "" {
		t.Fatalf("update: %+v %v", got, err)
	}
}

func TestDeviceModelOtherNeedsText(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()
	m := modelInput("WLC")
	m.DeviceType = "other"
	if _, err := s.CreateSwitchModel(ctx, m); !errors.Is(err, topology.ErrInvalidInput) {
		t.Fatalf("an other model without text is refused: %v", err)
	}
	if list, _ := s.SwitchModels(ctx); len(list) != 0 {
		t.Fatalf("nothing stored: %+v", list)
	}
	ok := modelInput("WLC ok")
	ok.DeviceType, ok.DeviceText = "other", "Wireless controller"
	created, err := s.CreateSwitchModel(ctx, ok)
	if err != nil {
		t.Fatal(err)
	}
	created.DeviceText = ""
	if _, err := s.UpdateSwitchModel(ctx, created.ID, created); !errors.Is(err, topology.ErrInvalidInput) {
		t.Fatalf("an update that empties the text is refused: %v", err)
	}
}
