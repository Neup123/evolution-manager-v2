#!/bin/bash
set -uo pipefail
test -n "${SOURCE_COMMIT:-}" || exit 1
export PLAYWRIGHT_FIXTURE_ROOT=/tmp/ui-fixture
echo "UI_TEST_SOURCE=$SOURCE_COMMIT"
result=0
npm run build || result=1
node --test scripts/test-template-targets.mjs scripts/test-mistakes-settings.mjs || result=1
npm run dev -- --host 127.0.0.1 --port 4173 --strictPort >/tmp/vite-fixture.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for i in $(seq 1 60); do
  node -e "fetch('http://127.0.0.1:4173').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))" && break
  sleep 1
done
node --test scripts/test-settings-template-browser.mjs scripts/test-template-target-picker-browser.mjs || result=1
kill "$server" 2>/dev/null || true
trap - EXIT
echo "DISPOSABLE_UI_GATE_EXIT=$result"
sleep 600
exit "$result"
