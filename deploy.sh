#!/usr/bin/env bash
# Deploys the current branch of this clone: staging server -> staging, production server -> main.
# Run it from any folder: ./deploy.sh [--branch <name>] [--dry-run] [--force]   (docs/deploy.md)
#   --branch <name>  deploy origin/<name> instead of the current branch
#   --dry-run        print each step and run nothing
#   --force          allow a branch other than staging or main
# It never prints the value of a .env variable.
set -euo pipefail

# Resolve the folder of this file, also through a symlink, on Linux and macOS.
SOURCE="${BASH_SOURCE[0]}"
if readlink -f / >/dev/null 2>&1; then SOURCE="$(readlink -f "$SOURCE")"; fi
ROOT="$(cd -P "$(dirname "$SOURCE")" && pwd)"
cd "$ROOT"

usage() { sed -n '2,7p' "$SOURCE" | sed 's/^# \{0,1\}//'; }
fail() { echo "deploy: $*" >&2; exit 1; }

BRANCH=""
DRY_RUN=0
FORCE=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --branch) [ "$#" -ge 2 ] || fail "--branch needs a value"; BRANCH="$2"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    --force) FORCE=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1 (use --help)" ;;
  esac
done

if [ -z "$BRANCH" ]; then
  BRANCH="$(git symbolic-ref --quiet --short HEAD)" || fail "detached HEAD; use --branch <name>"
fi

case "$BRANCH" in
  staging) DEFAULT_ENV="staging" ;;
  main) DEFAULT_ENV="production" ;;
  *)
    [ "$FORCE" -eq 1 ] || fail "branch '$BRANCH' is not staging or main; use --force to deploy it"
    DEFAULT_ENV="staging"
    ;;
esac
export TICKETING_ENV="${TICKETING_ENV:-$DEFAULT_ENV}"

if [ "$DRY_RUN" -eq 0 ]; then
  for tool in git bun bunx pm2; do
    command -v "$tool" >/dev/null 2>&1 || fail "$tool is not installed"
  done
  [ -f apps/api/.env ] || fail "apps/api/.env is missing (docs/deploy.md)"
fi

STEP=0
# step <title> <dir> <command...>: print the step, run it in <dir> unless --dry-run.
step() {
  local title="$1" dir="$2"
  shift 2
  STEP=$((STEP + 1))
  echo "[$STEP] $title: (cd $dir && $*)"
  if [ "$DRY_RUN" -eq 0 ]; then (cd "$ROOT/$dir" && "$@"); fi
}

echo "deploy: branch=$BRANCH TICKETING_ENV=$TICKETING_ENV root=$ROOT dry-run=$DRY_RUN"
step "fetch" . git fetch --prune origin "$BRANCH"
step "reset to origin/$BRANCH" . git checkout --force -B "$BRANCH" "origin/$BRANCH"
step "install" . bun install --frozen-lockfile
step "migrate database" apps/api bunx prisma migrate deploy
step "generate prisma client" apps/api bunx prisma generate
step "build" . bun run build
step "start or reload" . pm2 startOrReload ecosystem.config.cjs --update-env
step "save process list" . pm2 save
echo "deploy: done"
