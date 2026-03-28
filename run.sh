#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# LevelUp — one-step start script
# Usage:  ./run.sh          (starts both servers)
#         ./run.sh --reset  (resets adapter config then starts)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

BACKEND_PORT=3001
FRONTEND_PORT=5173
BACKEND_PID=""

# ── Colours ──────────────────────────────────────────────────────────────────
GREEN='\033[0;32m'; AMBER='\033[0;33m'; BLUE='\033[0;34m'; RESET='\033[0m'
ok()   { echo -e "${GREEN}  ✓${RESET}  $*"; }
warn() { echo -e "${AMBER}  ⚠${RESET}  $*"; }
info() { echo -e "${BLUE}  →${RESET}  $*"; }

# ── Cleanup on exit ──────────────────────────────────────────────────────────
cleanup() {
  echo ""
  info "Stopping servers..."
  [ -n "$BACKEND_PID" ] && kill "$BACKEND_PID" 2>/dev/null || true
  # Flush SQLite WAL so all pending writes land in the main DB file
  if command -v sqlite3 &>/dev/null; then
    sqlite3 ~/.levelup/memory.db "PRAGMA wal_checkpoint(TRUNCATE);" 2>/dev/null || true
    ok "Data flushed → ~/.levelup/memory.db"
  fi
  echo ""
  echo "  Goodbye."
  exit 0
}
trap cleanup SIGINT SIGTERM EXIT

# ── Header ───────────────────────────────────────────────────────────────────
echo ""
echo "  ┌─────────────────────────────────┐"
echo "  │  LevelUp — Career Growth Tool   │"
echo "  └─────────────────────────────────┘"
echo ""

# ── Reset flag ───────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--reset" ]]; then
  warn "--reset: clearing adapter_type so configure will re-apply defaults"
  sqlite3 ~/.levelup/memory.db \
    "UPDATE user_profile SET adapter_type = '' WHERE id = 1;" 2>/dev/null || true
fi

# ── Kill stale processes on our ports ────────────────────────────────────────
for PORT in $BACKEND_PORT $FRONTEND_PORT; do
  PIDS=$(lsof -ti :"$PORT" 2>/dev/null || true)
  if [ -n "$PIDS" ]; then
    kill $PIDS 2>/dev/null || true
    info "Cleared stale process on :$PORT"
  fi
done

# ── Run pre-start configuration ──────────────────────────────────────────────
echo "  Configuring..."
npx tsx scripts/configure.ts
echo ""

# ── Start backend ─────────────────────────────────────────────────────────────
info "Starting backend on :$BACKEND_PORT"
npx tsx server/index.ts &
BACKEND_PID=$!

# Wait for backend to be healthy (up to 10s)
READY=0
for i in $(seq 1 20); do
  if curl -sf "http://localhost:$BACKEND_PORT/api/health" >/dev/null 2>&1; then
    READY=1; break
  fi
  sleep 0.5
done

if [ $READY -eq 0 ]; then
  warn "Backend didn't start in 10s — check logs above"
  exit 1
fi
ok "Backend healthy on :$BACKEND_PORT"

# ── Print access info ─────────────────────────────────────────────────────────
echo ""
echo "  ┌─────────────────────────────────────────────────────┐"
echo "  │                                                     │"
printf "  │  App  →  ${BLUE}http://localhost:%-5s${RESET}                     │\n" "$FRONTEND_PORT"
printf "  │  API  →  ${BLUE}http://localhost:%-5s${RESET}                     │\n" "$BACKEND_PORT"
printf "  │  DB   →  ${BLUE}~/.levelup/memory.db${RESET}                      │\n"
echo "  │                                                     │"
echo "  │  Press Ctrl+C to stop and save                      │"
echo "  └─────────────────────────────────────────────────────┘"
echo ""

# ── Start frontend (foreground — blocks until Ctrl+C) ────────────────────────
npx vite --port "$FRONTEND_PORT"
