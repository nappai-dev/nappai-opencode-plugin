#!/usr/bin/env bash
# Connects the NappAI MCP server to OpenCode, checking the key first.
#
#   connect.sh <mcp-url>
#
# No toca el opencode.json de la persona: guarda la URL en ~/.nappai/mcp-url y el plugin
# (index.js) declara el servidor al arrancar OpenCode con esa URL y la key de ~/.nappai/api-key
# (o de NAPPAI_MCP_URL / NAPPAI_API_KEY si están en el entorno).
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

URL="${1:-}"
if [ -z "${URL}" ]; then
  echo "[nappai] Missing the MCP URL. For example:" >&2
  echo "         /nappai-connect https://<host>/flow-editor-mcp/mcp" >&2
  exit 64
fi
case "${URL}" in
  */flow-editor-mcp/mcp) ;;
  *)
    # La otra superficie (`/assistant-mcp/mcp`) publica las mismas tools pero aísla el lienzo
    # del chat y descarta los efectos: se construiría bien y no se vería moverse nada.
    echo "[nappai] Warning: the URL doesn't end in /flow-editor-mcp/mcp, which is the external" >&2
    echo "[nappai] client surface. Carry on if that's deliberate." >&2
    ;;
esac

# shellcheck source=./credential.sh
source "${DIR}/credential.sh" || exit 78

# La credencial se comprueba ANTES de guardar nada. Guardar primero y descubrirlo luego deja un
# servidor que aparece en la lista y falla en cada arranque.
code="$(nappai_probe_initialize "${URL}")"
case "${code}" in
  200) echo "[nappai] the credential works against ${URL}" ;;
  401|403)
    echo "[nappai] The MCP rejected the credential (HTTP ${code}). It must be a PLATFORM API" >&2
    echo "[nappai] key — the one you call flows with — not a session token." >&2
    exit 77 ;;
  000)
    echo "[nappai] Couldn't reach ${URL}. If that's an internal address, you need the VPN." >&2
    exit 69 ;;
  *)
    echo "[nappai] Unexpected reply from the MCP (HTTP ${code}); nothing saved." >&2
    exit 69 ;;
esac

mkdir -p "${NAPPAI_HOME}"
chmod 700 "${NAPPAI_HOME}" 2>/dev/null || true
umask 077
printf '%s' "${URL}" > "${NAPPAI_HOME}/mcp-url"
echo "[nappai] saved the URL in ${NAPPAI_HOME}/mcp-url; the key stays where it is (${source_desc})."
if [ "${source_desc}" = "the NAPPAI_API_KEY variable" ]; then
  echo "[nappai] OpenCode will only have it if NAPPAI_API_KEY is exported where you start it."
fi
if [ -n "${NAPPAI_MCP_URL:-}" ] && [ "${NAPPAI_MCP_URL}" != "${URL}" ]; then
  echo "[nappai] Note: NAPPAI_MCP_URL is set in this shell and wins over the saved URL."
fi
echo "[nappai] Restart OpenCode so the plugin declares the server."
