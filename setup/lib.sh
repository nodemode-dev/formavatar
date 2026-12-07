#!/usr/bin/env bash
FORMAVATAR_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FORMAVATAR_WINDOW_PORT=6320
FORMAVATAR_PREVIEW_PORT=6321
FORMAVATAR_PORT="${FORMAVATAR_PORT:-8320}"
export FORMAVATAR_ROOT FORMAVATAR_PORT
app_say() { printf '[formavatar] %s\n' "$*"; }
app_die() { printf '[formavatar] error: %s\n' "$*" >&2; exit 1; }
app_os() {
  case "$(uname -s 2>/dev/null)" in
    Darwin) echo macos ;;
    Linux) echo linux ;;
    MINGW*|MSYS*|CYGWIN*|*_NT-*) echo windows ;;
    *) echo unknown ;;
  esac
}
app_python() {
  local c
  for c in python3.14 python3.13 python3.12 python3 python; do
    if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)' 2>/dev/null; then
      echo "$c"
      return 0
    fi
  done
  return 1
}
app_venv() {
  local act="$FORMAVATAR_ROOT/backend/venv/bin/activate"
  [ -f "$act" ] || act="$FORMAVATAR_ROOT/backend/venv/Scripts/activate"
  [ -f "$act" ] || app_die "backend venv missing, run ./formavatar install"
  source "$act"
}
app_node_ok() {
  command -v node >/dev/null 2>&1 && node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)'
}
app_native_path() {
  if [ "$(app_os)" = windows ] && command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s\n' "$1"; fi
}
app_exe() { [ "$(app_os)" = windows ] && echo ".exe" || echo ""; }
app_version() {
  sed -n "s/^export const VERSION = '\(.*\)';$/\1/p" "$FORMAVATAR_ROOT/frontend/src/version.ts" 2>/dev/null
}
app_rust_env() {
  [ -d "$HOME/.cargo/bin" ] && PATH="$HOME/.cargo/bin:$PATH"
  export PATH
  unset RUSTC RUSTC_WORKSPACE_WRAPPER RUSTFLAGS CARGO_ENCODED_RUSTFLAGS CARGO_BUILD_RUSTFLAGS CARGO_BUILD_TARGET CARGO_TARGET_DIR CARGO_BUILD_TARGET_DIR CARGO_BUILD_RUSTC
  export RUSTC_WRAPPER="" CARGO_BUILD_RUSTC_WRAPPER=""
  if [ -n "${FORMAVATAR_RUST_TOOLCHAIN:-}" ]; then export RUSTUP_TOOLCHAIN="$FORMAVATAR_RUST_TOOLCHAIN"; fi
  if [ -n "${FORMAVATAR_CARGO_TARGET_DIR:-}" ]; then export CARGO_TARGET_DIR="$FORMAVATAR_CARGO_TARGET_DIR"; fi
}
app_port_busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
app_engine_port_clash() {
  case "$FORMAVATAR_PORT" in
    ''|0*|*[!0-9]*) echo "FORMAVATAR_PORT is \"$FORMAVATAR_PORT\", which is not a port number. Unset FORMAVATAR_PORT to use 8320, or set it to a free port from 1024 to 65535." ;;
    *)
      if [ "$FORMAVATAR_PORT" -lt 1024 ] || [ "$FORMAVATAR_PORT" -gt 65535 ]; then
        echo "FORMAVATAR_PORT is $FORMAVATAR_PORT, outside 1024 to 65535. Unset FORMAVATAR_PORT to use 8320, or set it to a free port in that range."
      elif [ "$FORMAVATAR_PORT" = "$FORMAVATAR_WINDOW_PORT" ] || [ "$FORMAVATAR_PORT" = "$FORMAVATAR_PREVIEW_PORT" ]; then
        echo "FORMAVATAR_PORT is $FORMAVATAR_PORT, a port the window takes ($FORMAVATAR_WINDOW_PORT for the window, $FORMAVATAR_PREVIEW_PORT for its preview), so the window would send its engine requests to itself. Unset FORMAVATAR_PORT to use 8320, or set it to another free port."
      fi ;;
  esac
}
app_engine_port_ok() {
  local clash
  clash="$(app_engine_port_clash)"
  [ -z "$clash" ] || app_die "$clash"
}
app_port_free() {
  app_port_busy "$1" || return 0
  case "$1" in
    "$FORMAVATAR_PORT") app_die "port $1, the engine's, is taken by another program, perhaps FormAvatar started earlier. Stop that program, or set FORMAVATAR_PORT to a free port." ;;
    *) app_die "port $1, the window's, is taken by another program, perhaps FormAvatar started earlier. Stop that program, then start again; ./formavatar doctor lists the three ports." ;;
  esac
}
