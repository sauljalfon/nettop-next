package identity

import (
	"context"
	"errors"
)

// ErrNoActor: a write was attempted with no actor in its context.
var ErrNoActor = errors.New("no actor: every write needs the signed-in user or the server command")

// Actor is who makes a change: the signed-in user, or ServerCommand.
type Actor struct {
	ID          string
	Username    string
	DisplayName string
	Role        Role
}

// ServerCommand is the actor of cmd/db: it has no ID, so it writes NULL
// (read as "Server command"), and no role.
var ServerCommand = Actor{DisplayName: "Server command"}

// IsServerCommand is true only for ServerCommand itself. Any other actor with
// no ID (a zero Actor, or one with a role) is neither the server command nor a
// user, and every write refuses it.
func (a Actor) IsServerCommand() bool { return a == ServerCommand }

type actorKey struct{}

// WithActor returns ctx carrying a.
func WithActor(ctx context.Context, a Actor) context.Context {
	return context.WithValue(ctx, actorKey{}, a)
}

// ActorFrom returns the actor in ctx, if any.
func ActorFrom(ctx context.Context) (Actor, bool) {
	a, ok := ctx.Value(actorKey{}).(Actor)
	return a, ok
}
