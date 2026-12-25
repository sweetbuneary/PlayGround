#!/usr/bin/env bash
set -euo pipefail
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
METADATA_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"

run() { /usr/bin/time -p "$@"; }

if [[ -f package-lock.json || -f npm-shrinkwrap.json ]]; then
  run npm ci --no-audit --no-fund
else
  run npm install --no-audit --no-fund
fi
run npm run build
run mkdir -p "$METADATA_DIR"
run env PROJECT_DIR="$PROJECT_DIR" METADATA_DIR="$METADATA_DIR" node --input-type=module -e '
  import { writeFileSync } from "node:fs";
  const project = process.env.PROJECT_DIR;
  const directory = `${project}/dist`;
  writeFileSync(`${process.env.METADATA_DIR}/deployment-output.json`, JSON.stringify({ project, directory }));
'
run test -f "$PROJECT_DIR/dist/index.html"
export PORT
run npm run serve -- --port "$PORT" --strictPort
