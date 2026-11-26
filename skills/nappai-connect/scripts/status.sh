#!/usr/bin/env bash
# Is this thing working? Answers what you need to know, without showing the credential.
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NAPPAI_HOME="${NAPPAI_HOME:-$HOME/.nappai}"
KEY_FILE="${NAPPAI_KEY_FILE:-$NAPPAI_HOME/api-key}"

echo "== connection the plugin will use =="
if [ -n "${NAPPAI_MCP_URL:-}" ]; then
  URL="${NAPPAI_MCP_URL}"; echo "  URL: ${URL} (from NAPPAI_MCP_URL)"
elif [ -r "${NAPPAI_HOME}/mcp-url" ]; then
  URL="$(tr -d '\r\n' < "${NAPPAI_HOME}/mcp-url")"; echo "  URL: ${URL} (from ${NAPPAI_HOME}/mcp-url)"
else
  URL=""; echo "  no URL: not connected. Run /nappai-connect <url>"
fi
if [ -n "${NAPPAI_API_KEY:-}" ]; then
  echo "  key: from the NAPPAI_API_KEY variable"
elif [ -r "${KEY_FILE}" ]; then
  mode="$(stat -c '%a' "${KEY_FILE}" 2>/dev/null || stat -f '%Lp' "${KEY_FILE}" 2>/dev/null)"
  echo "  key: ${KEY_FILE} (mode ${mode}$([ "${mode}" = "600" ] || echo ", should be 600"))"
else
  echo "  key: none (no NAPPAI_API_KEY, no ${KEY_FILE})"
fi

echo
echo "== does it answer? =="
if [ -n "${URL}" ]; then
  python3 "${DIR}/mcp_check.py" url "${URL}"
else
  echo "  nothing to check"
fi

echo
echo "== what OpenCode sees =="
# `opencode mcp list` arranca la configuración con los plugins, así que dice si el plugin ha
# declarado el servidor y si conecta. Puede tardar unos segundos.
if command -v opencode >/dev/null 2>&1; then
  timeout 60 opencode mcp list 2>&1 | sed -E 's/\x1b\[[0-9;]*m//g' | grep -iE "nappai|no mcp" | sed 's/^/  /' \
    || echo "  OpenCode doesn't list a nappai server (is the plugin in your opencode.json \"plugin\" list?)"
fi
