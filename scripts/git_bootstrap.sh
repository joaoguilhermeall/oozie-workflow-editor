#!/bin/bash
# git_bootstrap.sh — Intermediate script for Oozie GitShellScript actions.
#
# Clones a git repository using sparse-checkout, checks out the target ref,
# and executes the specified script relative to the repository root.
#
# Environment variables (injected by Oozie via <env-var> tags):
#   GIT_REPOSITORY   Full URL of the git repository
#   GIT_TOKEN        (optional) GitLab/GitHub personal access token
#
# Arguments:
#   $1  Relative path of the script to execute inside the repository
#   $2  (optional) Git ref: branch name, tag, or commit ID  [default: HEAD]
#   $3+ Extra arguments forwarded to the target script
#
# Usage example (in workflow.xml):
#   <exec>git_bootstrap.sh</exec>
#   <argument>scripts/staging/extract.sh</argument>
#   <argument>main</argument>
#   <argument>--date=2026-01-01</argument>

set -euo pipefail

# --- argument parsing ---
if [ $# -lt 1 ]; then
    echo "Usage: git_bootstrap.sh <relative-script-path> [git-ref] [script-args...]" >&2
    exit 1
fi

SCRIPT_REL_PATH="$1"; shift
GIT_REF="${1:-HEAD}"; shift || true   # branch, tag, or full commit SHA

SCRIPT_DIR=$(dirname "$SCRIPT_REL_PATH")
SCRIPT_FILE=$(basename "$SCRIPT_REL_PATH")

# --- validate env ---
if [ -z "${GIT_REPOSITORY:-}" ]; then
    echo "ERROR: GIT_REPOSITORY environment variable is not set." >&2
    exit 1
fi

# --- working directory ---
WORK_DIR=$(mktemp -d)
trap 'rm -rf "$WORK_DIR"' EXIT

cd "$WORK_DIR"

# --- git setup ---
git init -q
git remote add origin "$GIT_REPOSITORY"

# configure token-based auth if provided
if [ -n "${GIT_TOKEN:-}" ]; then
    git config http.extraheader "PRIVATE-TOKEN: ${GIT_TOKEN}"
fi

# sparse-checkout: fetch only the directory containing the target script
git config core.sparseCheckout true
echo "${SCRIPT_DIR}/*" >> .git/info/sparse-checkout

# --- fetch + checkout ---
echo "[git_bootstrap] Fetching ref '${GIT_REF}' from ${GIT_REPOSITORY} ..."
git fetch --depth=1 -q origin "${GIT_REF}"
git checkout -q FETCH_HEAD

# --- verify script exists ---
if [ ! -f "$SCRIPT_REL_PATH" ]; then
    echo "ERROR: Script not found in repository: ${SCRIPT_REL_PATH}" >&2
    exit 1
fi

chmod +x "$SCRIPT_REL_PATH"

echo "[git_bootstrap] Executing ${SCRIPT_REL_PATH} ..."
exec bash "$SCRIPT_REL_PATH" "$@"
