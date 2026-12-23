#!/usr/bin/env bash
# Checks the data, then copies app/ into the website repo as public/gtav/.
# Usage: scripts/publish.sh [path to the website repo, default ../website]
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"; site="$(cd "${1:-$here/../website}" && pwd)"
[ -f "$site/wrangler.jsonc" ] || { echo "No website repo at $site" >&2; exit 1; }
cd "$here" && node scripts/validate.mjs && node --test >/dev/null
rm -rf "$site/public/gtav" && cp -R app "$site/public/gtav"
echo "Copied to $site/public/gtav. Commit and push the website repo to publish."
