#!/usr/bin/env bash
set -euo pipefail

if command -v readlink >/dev/null 2>&1; then
  SCRIPT_PATH="$(readlink -f "$0" 2>/dev/null || echo "$0")"
else
  SCRIPT_PATH="$0"
fi
APP_DIR="$(cd "$(dirname "$SCRIPT_PATH")" && pwd)"
cd "$APP_DIR"

mkdir -p instance

# Register Linux desktop launcher & icon using the user's actual folder path
if [ -n "${HOME:-}" ] && [ -d "$HOME" ]; then
  ICON_DIR="$HOME/.local/share/icons/hicolor/256x256/apps"
  APPS_DIR="$HOME/.local/share/applications"
  mkdir -p "$ICON_DIR" "$APPS_DIR"
  if [ -f "$APP_DIR/static/icon.png" ]; then
    cp -f "$APP_DIR/static/icon.png" "$ICON_DIR/threadbook.png" 2>/dev/null || true
  fi
  cat > "$APPS_DIR/threadbook.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=ThreadBook
Comment=Offline Digital Notebooks & Personal Knowledge Studio
Exec="$APP_DIR/ThreadBook.sh"
Path=$APP_DIR
Icon=threadbook
Terminal=false
Categories=Office;Utility;
StartupWMClass=ThreadBook
EOF
fi

show_err() {
  echo "ThreadBook Error: $1" >&2
  if command -v zenity >/dev/null 2>&1; then
    zenity --error --title="ThreadBook" --text="$1" >/dev/null 2>&1 || true
  elif command -v notify-send >/dev/null 2>&1; then
    notify-send "ThreadBook Error" "$1" || true
  fi
}

if [ -x "$APP_DIR/.venv/bin/python3" ] && "$APP_DIR/.venv/bin/python3" -c "import flask, flask_sqlalchemy, werkzeug" 2>/dev/null; then
  exec "$APP_DIR/.venv/bin/python3" "$APP_DIR/launcher.py"
elif command -v python3 >/dev/null 2>&1; then
  exec python3 "$APP_DIR/launcher.py"
else
  show_err "Python 3 is not installed. Please install python3 and try again."
  exit 1
fi
