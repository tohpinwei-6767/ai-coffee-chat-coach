#!/bin/bash
# Double-click this file (or run ./start.command) to start Rapport.
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ]; then
  echo "First run: setting up (takes about a minute)..."
  python3 -m venv .venv || { echo "Setup failed: Python 3 is needed."; read -r; exit 1; }
fi
.venv/bin/pip install -q -r requirements.txt 2>/dev/null || { echo "Could not install requirements (check internet)."; read -r; exit 1; }
[ -f .env ] || cp .env.example .env
( sleep 1.5; open "http://localhost:8765" ) &
.venv/bin/python server.py
