package topology

import (
	"encoding/json"
	"testing"
)

func TestNetworkInUseErrorText(t *testing.T) {
	b := Network{ID: "net-b", Name: "Network B"}
	cases := []struct {
		usage NetworkUsage
		want  string
	}{
		{NetworkUsage{Installed: 12, Drafts: []DraftUse{{PlanID: "p", Name: "Expansion", Switches: 2}}}, "Network B is used by 12 switches and by 2 switches in the draft Expansion"},
		{NetworkUsage{Installed: 1}, "Network B is used by 1 switch"},
		{NetworkUsage{Drafts: []DraftUse{{Name: "Expansion", Switches: 1}, {Name: "Other", Switches: 3}}}, "Network B is used by 1 switch in the draft Expansion and by 3 switches in the draft Other"},
	}
	for _, c := range cases {
		if got := (&NetworkInUseError{Network: b, Usage: c.usage}).Error(); got != c.want {
			t.Errorf("got %q want %q", got, c.want)
		}
	}
}

func TestNetworkUsageJSON(t *testing.T) {
	out, err := json.Marshal(NetworkUsage{Drafts: []DraftUse{}})
	if err != nil || string(out) != `{"installed":0,"drafts":[]}` {
		t.Fatalf("%s %v", out, err)
	}
	out, _ = json.Marshal(DraftUse{PlanID: "p", Name: "N", Switches: 2})
	if string(out) != `{"planId":"p","name":"N","switches":2}` {
		t.Fatal(string(out))
	}
}
