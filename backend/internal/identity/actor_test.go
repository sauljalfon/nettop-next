package identity

import (
	"context"
	"testing"
)

func TestActorInContext(t *testing.T) {
	if _, ok := ActorFrom(context.Background()); ok {
		t.Fatal("a bare context has no actor")
	}
	a := Actor{ID: "u1", Username: "ruth.k", DisplayName: "Ruth Katz", Role: Admin}
	got, ok := ActorFrom(WithActor(context.Background(), a))
	if !ok || got != a {
		t.Fatalf("got %+v, %v", got, ok)
	}
	got, ok = ActorFrom(WithActor(context.Background(), ServerCommand))
	if !ok || got.ID != "" {
		t.Fatalf("the server command is an actor with no ID: %+v, %v", got, ok)
	}
	if ErrNoActor == nil {
		t.Fatal("ErrNoActor")
	}
}

func TestOnlyServerCommandIsTheServerCommand(t *testing.T) {
	if !ServerCommand.IsServerCommand() {
		t.Fatal("ServerCommand")
	}
	for _, a := range []Actor{{}, {Role: Admin}, {DisplayName: "Server command", Role: Admin}, {ID: "u-1", DisplayName: "Server command"}} {
		if a.IsServerCommand() {
			t.Errorf("%+v is not the server command", a)
		}
	}
}
