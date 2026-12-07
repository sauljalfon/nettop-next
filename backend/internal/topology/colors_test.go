package topology

import (
	"errors"
	"reflect"
	"testing"
)

func TestNetworkColorNormalisesOrRefuses(t *testing.T) {
	got, err := NetworkColor("#2F6FDB")
	if err != nil || got != "#2f6fdb" {
		t.Fatalf("%q %v", got, err)
	}
	for _, bad := range []string{"2f6fdb", "#2f6fd", "red", "", "#2f6fdbb", "#gggggg"} {
		_, err := NetworkColor(bad)
		if !errors.Is(err, ErrInvalidInput) {
			t.Errorf("%q: %v", bad, err)
		}
	}
	_, err = NetworkColor("red")
	if err == nil || err.Error() != "invalid input: a colour must be # and six hex digits, like #2f6fdb" {
		t.Fatalf("message: %v", err)
	}
}

func TestNextNetworkColorTakesTheFirstUnusedDefault(t *testing.T) {
	got := NextNetworkColor([]Network{{Color: "#2f6fdb"}, {Color: "#9a4fc7"}})
	if got != "#00a3a3" {
		t.Fatal(got)
	}
	if got := NextNetworkColor([]Network{{Color: "#2F6FDB"}}); got != "#00a3a3" {
		t.Fatalf("compared lowercase: %s", got)
	}
	all := make([]Network, 12)
	for i, c := range DefaultNetworkColors {
		all[i] = Network{Color: c}
	}
	if got := NextNetworkColor(all); got != "#2f6fdb" {
		t.Fatalf("all used, 12 networks: %s", got)
	}
	if got := NextNetworkColor(append(all, Network{Color: "#000000"})); got != DefaultNetworkColors[1] {
		t.Fatalf("13 networks: %s", got)
	}
}

func TestNetworkColorListsArePinned(t *testing.T) {
	if want := [6]string{"#2f6fdb", "#9a4fc7", "#c2542d", "#3a8f3a", "#c0306b", "#6b7a1f"}; TodaysNetworkColors != want {
		t.Fatal(TodaysNetworkColors)
	}
	want := [12]string{"#2f6fdb", "#00a3a3", "#c33e94", "#7f5bdd", "#017ab0", "#a252b9", "#1f3f7a", "#cddc39", "#f38fb7", "#c39def", "#373ba7", "#85204a"}
	if !reflect.DeepEqual(DefaultNetworkColors, want) {
		t.Fatal(DefaultNetworkColors)
	}
}
