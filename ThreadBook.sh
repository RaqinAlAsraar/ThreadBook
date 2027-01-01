#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

mkdir -p instance

show_err() {
  echo "ThreadBook Error: $1" >&2
  if command -v zenity >/dev/null 2>&1; then
    zenity --error --title="ThreadBook" --text="$1" >/dev/null 2>&1 || true
  elif command -v notify-send >/dev/null 2>&1; then
    notify-send "ThreadBook Error" "$1" || true
  fi
}

if [ -x "./.venv/bin/python3" ] && ./.venv/bin/python3 -c "import flask, flask_sqlalchemy, werkzeug" 2>/dev/null; then
  exec ./.venv/bin/python3 launcher.py
elif [ -x "./venv/bin/python3" ] && ./venv/bin/python3 -c "import flask, flask_sqlalchemy, werkzeug" 2>/dev/null; then
  exec ./venv/bin/python3 launcher.py
elif command -v python3 >/dev/null 2>&1; then
  exec python3 launcher.py
else
  show_err "Python 3 is not installed. Please install python3 and try again."
  exit 1
fi
