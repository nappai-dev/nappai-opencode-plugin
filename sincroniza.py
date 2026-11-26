#!/usr/bin/env python3
"""Trae las skills de NappAI desde el plugin de Claude Code (``nappai-dev/nappai-plugin``).

    python3 sincroniza.py <checkout de nappai-plugin> [--ref develop]

LAS SKILLS NO SE ESCRIBEN AQUÍ. La fuente es ``.claude/skills/`` del AI-backend, que publica el
repositorio ``nappai-plugin`` (ya sin las de desarrollo ni las que sólo funcionan en el runner).
Este script copia las de ese repositorio, EN UN COMMIT CONCRETO (``git archive``: nunca lo que
haya sin commitear en el checkout), y anota de dónde salieron en ``FUENTE.json``.

Las skills PROPIAS de este plugin (``PROPIAS``) no se tocan: son las que traducen las demás a
OpenCode y la de conexión.

Después: subir ``version`` en ``package.json`` — OpenCode instala los plugins de git/npm en su
caché y con la misma versión no hay forma de saber cuál tiene cada uno.
"""

from __future__ import annotations

import argparse
import io
import json
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
DESTINO = RAIZ / "skills"
FUENTE = RAIZ / "FUENTE.json"
PROPIAS = frozenset({"nappai-connect", "nappai-opencode"})


def _git(repo: Path, *args: str) -> bytes:
    return subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True).stdout


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("repo", type=Path, help="checkout de nappai-dev/nappai-plugin")
    ap.add_argument("--ref", default="develop")
    args = ap.parse_args()

    commit = _git(args.repo, "rev-parse", args.ref).decode().strip()
    version = json.loads(_git(args.repo, "show", f"{commit}:.claude-plugin/plugin.json"))["version"]
    tar = tarfile.open(fileobj=io.BytesIO(_git(args.repo, "archive", "--format=tar", commit, "skills")))

    nuevas: dict[str, list[tarfile.TarInfo]] = {}
    for m in tar.getmembers():
        partes = Path(m.name).parts
        if len(partes) >= 2 and partes[0] == "skills" and m.isfile():
            nuevas.setdefault(partes[1], []).append(m)
    choque = PROPIAS & nuevas.keys()
    if choque:
        print(f"la fuente trae skills con el nombre de las propias: {sorted(choque)}", file=sys.stderr)
        return 1

    # Fuera las que vinieron de la fuente la vez anterior (también las que ya no existen allí).
    anteriores = set(json.loads(FUENTE.read_text())["skills"]) if FUENTE.exists() else set()
    for nombre in sorted(anteriores | nuevas.keys()):
        d = DESTINO / nombre
        if nombre and nombre not in PROPIAS and d.parent == DESTINO and d.is_dir():
            shutil.rmtree(d)

    for nombre, miembros in sorted(nuevas.items()):
        for m in miembros:
            rel = Path(*Path(m.name).parts[1:])
            out = DESTINO / rel
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(tar.extractfile(m).read())

    FUENTE.write_text(json.dumps({
        "repo": "nappai-dev/nappai-plugin",
        "ref": args.ref,
        "commit": commit,
        "version": version,
        "skills": sorted(nuevas),
    }, indent=2, ensure_ascii=False) + "\n")
    print(f"skills de nappai-plugin {version} ({commit[:9]}): {', '.join(sorted(nuevas))}")
    print("sube `version` en package.json antes de publicar")
    return 0


if __name__ == "__main__":
    sys.exit(main())
