#!/usr/bin/env bash
set -euo pipefail

BASE="${1:?usage: smoke.sh https://your-domain}"

check() {
  local name="$1" expected="$2"; shift 2
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$@")
  if [ "$code" = "$expected" ]; then echo "ok   $name ($code)"; else echo "FAIL $name (got $code, want $expected)"; exit 1; fi
}

check health 200 "$BASE/api/health"
check landing 200 "$BASE/"
check unknown-webhook 404 -X POST -H 'Content-Type: application/json' -d '{"name":"x"}' "$BASE/api/hooks/does-not-exist"
check api-without-key 401 "$BASE/api/v1/leads"

echo "All smoke checks passed."
