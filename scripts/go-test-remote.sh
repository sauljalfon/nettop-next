#!/usr/bin/env bash
# Runs the Go tests (with the database) on the test machine, not on this Mac.
#   scripts/go-test-remote.sh                     # go vet ./... and go test ./...
#   scripts/go-test-remote.sh ./internal/planning -run TestX   # go test with these args
# Uses its own remote folder (net-top-go/), so it never clashes with an e2e run.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
R=$(grep -E '^E2E_REMOTE=' "$root/.env" | cut -d= -f2)
K=$(grep -E '^E2E_REMOTE_KEY=' "$root/.env" | cut -d= -f2); K="${K/#\~/$HOME}"
ssh_cmd="ssh -o BatchMode=yes -i $K -o IdentitiesOnly=yes"
$ssh_cmd "$R" "mkdir -p net-top-go"
rsync -az --delete -e "$ssh_cmd" --exclude .git --exclude node_modules --exclude 'test-results*' \
  --exclude e2e-shots --exclude playwright-report --exclude dist --exclude .env \
  --exclude '*.xlsx' --exclude '*.xls' --exclude frontend "$root/" "$R:net-top-go/"
args=""; [[ $# -gt 0 ]] && args=$(printf "%q " "$@")
$ssh_cmd "$R" bash -s <<EOF
set -euo pipefail
for b in \$HOME/.local/opt/*/bin; do PATH="\$b:\$PATH"; done
export TEST_DATABASE_URL='postgres://nettop:nettop-local@127.0.0.1:5432/nettop?sslmode=disable'
cd ~/net-top-go/backend
if [[ -z "$args" ]]; then go vet ./... && go test ./...; else go test $args; fi
EOF
