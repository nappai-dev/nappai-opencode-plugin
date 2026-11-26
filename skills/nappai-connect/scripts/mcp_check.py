#!/usr/bin/env python3
"""¿Contesta el MCP de NappAI con la credencial configurada? initialize + tools/list.

    mcp_check.py codex <config.toml> <name>     la entrada de Codex
    mcp_check.py url   <url>                    la key de ~/.nappai/api-key o NAPPAI_API_KEY

Nunca imprime la credencial. Sale con 0 si contesta, 1 si no.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request


def _key_from_files() -> str | None:
    # El mismo orden que el plugin (index.js): la variable gana al fichero.
    if os.environ.get("NAPPAI_API_KEY"):
        return os.environ["NAPPAI_API_KEY"]
    home = os.environ.get("NAPPAI_HOME") or os.path.expanduser("~/.nappai")
    path = os.environ.get("NAPPAI_KEY_FILE") or os.path.join(home, "api-key")
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as f:
            return f.read().strip()
    return None


def _from_codex(path: str, name: str) -> tuple[str, dict[str, str]]:
    import tomllib

    with open(path, "rb") as f:
        entry = tomllib.load(f)["mcp_servers"][name]
    headers = dict(entry.get("http_headers") or {})
    env_var = entry.get("bearer_token_env_var")
    if env_var:
        token = os.environ.get(env_var)
        if not token:
            raise SystemExit(f"  ${env_var} is not set in this shell: Codex won't have a key either")
        headers["Authorization"] = f"Bearer {token}"
    return entry["url"], headers


def _call(url: str, headers: dict[str, str], method: str, id_: int, params: dict | None = None) -> dict:
    body = json.dumps({"jsonrpc": "2.0", "id": id_, "method": method, "params": params or {}}).encode()
    h = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", **headers}
    req = urllib.request.Request(url, data=body, headers=h, method="POST")
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read().decode()
    for line in raw.splitlines():  # respuesta SSE o JSON plano
        if line.startswith("data:"):
            raw = line[5:]
    return json.loads(raw)


def main(argv: list[str]) -> int:
    if argv[:1] == ["codex"] and len(argv) == 3:
        url, headers = _from_codex(argv[1], argv[2])
    elif argv[:1] == ["url"] and len(argv) == 2:
        key = _key_from_files()
        if not key:
            print("  no API key in ~/.nappai/api-key nor NAPPAI_API_KEY")
            return 1
        url, headers = argv[1], {"Authorization": f"Bearer {key}"}
    else:
        print(__doc__, file=sys.stderr)
        return 64
    try:
        info = _call(url, headers, "initialize", 1, {
            "protocolVersion": "2025-06-18", "capabilities": {},
            "clientInfo": {"name": "nappai-status", "version": "1"},
        })
        server = info.get("result", {}).get("serverInfo", {})
        tools = _call(url, headers, "tools/list", 2).get("result", {}).get("tools", [])
    except urllib.error.HTTPError as e:
        hint = " (wrong key, or a session token instead of a platform API key)" if e.code in (401, 403) else ""
        print(f"  {url}: HTTP {e.code}{hint}")
        return 1
    except Exception as e:  # noqa: BLE001
        print(f"  can't reach {url}: {e}")
        return 1
    print(f"  {url}: {server.get('name', '?')} {server.get('version', '')} — {len(tools)} tools")
    print("  " + ", ".join(sorted(t["name"] for t in tools)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
