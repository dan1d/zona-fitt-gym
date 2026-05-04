#!/usr/bin/env bash
# Session start hook — confirms the zona-fitt-gym project is loaded
# and lists available skills + agents.

set -e

CLAUDE_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "==================================================="
echo "  Zona Fitt Gym project loaded"
echo "==================================================="
echo ""

if [ -d "$CLAUDE_DIR/skills" ]; then
  echo "Skills ($(ls "$CLAUDE_DIR/skills" | wc -l | tr -d ' ')):"
  for skill in "$CLAUDE_DIR"/skills/*/SKILL.md; do
    [ -f "$skill" ] || continue
    name=$(basename "$(dirname "$skill")")
    echo "  - $name"
  done
  echo ""
fi

if [ -d "$CLAUDE_DIR/agents" ]; then
  echo "Agents ($(ls "$CLAUDE_DIR/agents"/*.md 2>/dev/null | wc -l | tr -d ' ')):"
  for agent in "$CLAUDE_DIR"/agents/*.md; do
    [ -f "$agent" ] || continue
    name=$(basename "$agent" .md)
    echo "  - $name"
  done
  echo ""
fi

echo "Stack: Electron 32 + TS strict + React 18 + Mantine v7 + better-sqlite3"
echo "UI: Español (AR)  |  Code: English  |  TDD: red-green-refactor"
echo "Docs: TheOwnerStack/zona-fitt/zona-fitt-gym/ en el vault Obsidian"
echo "==================================================="
