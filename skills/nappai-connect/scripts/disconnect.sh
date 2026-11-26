#!/usr/bin/env bash
# Disconnects the NappAI MCP server from OpenCode: forgets the saved URL. The key file
# (~/.nappai/api-key) is left alone: the Claude Code or Codex plugin may be using it too.
set -uo pipefail
NAPPAI_HOME="${NAPPAI_HOME:-$HOME/.nappai}"

if [ -f "${NAPPAI_HOME}/mcp-url" ]; then
  : > "${NAPPAI_HOME}/mcp-url"
  echo "[nappai] forgot the MCP URL (${NAPPAI_HOME}/mcp-url is now empty). Restart OpenCode."
else
  echo "[nappai] there was no saved MCP URL."
fi
if [ -n "${NAPPAI_MCP_URL:-}" ]; then
  echo "[nappai] NAPPAI_MCP_URL is still set in this shell: unset it, or OpenCode will keep connecting."
fi
