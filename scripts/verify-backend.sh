#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mvn -B -ntp -f backend/pom.xml test
log_path="${RH_SERVER_LOG:-/tmp/restauranthub-lab8-ci.log}"
mvn -B -ntp -f backend/pom.xml spring-boot:run >"$log_path" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
endpoint="${RH_API_URL:-http://127.0.0.1:8080/api/v1}"
for attempt in {1..45}; do
    if curl --silent --fail "$endpoint/health" >/dev/null; then
        python3 scripts/test-api.py
        if [[ -n "${RH_TEST_DSN:-}" ]]; then "${RH_TEST_PYTHON:-python3}" scripts/test-operations.py; fi
        exit
    fi
    if ! kill -0 "$server" 2>/dev/null; then break; fi
    sleep 1
done
cat "$log_path"
exit 1
