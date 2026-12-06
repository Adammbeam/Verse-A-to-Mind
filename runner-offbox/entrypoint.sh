#!/bin/sh
# One landing, then exit. Clones the code store and runs tools/verse-runner.mjs once.
# The runner takes the code-store merge lock, checks the oldest cr/*, and deploys on green.
# Required names (values come from the Worker start env, never from this file): VOID_OWNER_TOKEN
# CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID. Optional: GITHUB_MIRROR_TOKEN CODE_URL PAGES_PROJECT HEALTH_URL.
# Do not run this script under a shell trace: the git auth header would show.
set -eu
: "${VOID_OWNER_TOKEN:?VOID_OWNER_TOKEN must be set}"
URL="${CODE_URL:-https://a-to-mind.com/code/verse.git}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export GIT_CONFIG_COUNT=1
# http.extraHeader is git's setting name. The bearer value stays in VOID_OWNER_TOKEN.
header_name=http.extraHeader
export GIT_CONFIG_KEY_0="$header_name"
export GIT_CONFIG_VALUE_0="Authorization: Bearer ${VOID_OWNER_TOKEN}"
export GIT_TERMINAL_PROMPT=0
git clone --quiet "$URL" "$WORK/repo"
cd "$WORK/repo"
exec node tools/verse-runner.mjs
