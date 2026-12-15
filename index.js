// Plugin de NappAI para OpenCode.
//
// Un plugin de OpenCode es código, no una carpeta que se descubre: lo que hace este fichero es
// meter en la configuración de OpenCode (hook `config`) tres cosas que el plugin de Claude Code
// trae por convención de carpetas:
//
//   1. las skills de NappAI (`skills.paths` → la carpeta `skills/` de este paquete);
//   2. los comandos /nappai-connect, /nappai-status y /nappai-disconnect;
//   3. el servidor MCP `nappai`, SI la persona lo ha conectado (URL en ~/.nappai/mcp-url y key en
//      ~/.nappai/api-key, o NAPPAI_MCP_URL y NAPPAI_API_KEY en el entorno).
//
// NO PISA NADA. Si en su opencode.json ya hay un `mcp.nappai`, un comando con el mismo nombre o
// la ruta de skills, se respeta lo suyo: es la forma de usar otra configuración sin desinstalar.
//
// La key nunca se escribe en ningún fichero de OpenCode: se lee al arrancar y vive sólo en la
// configuración en memoria. Así no hay una segunda copia que rotar ni que proteger.

import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const SKILLS = path.join(ROOT, "skills")
const SCRIPTS = path.join(SKILLS, "nappai-connect", "scripts")

// 12 h y 10 min: una ejecución en el servidor puede durar 12 h (agentes de código, PyCode). OpenCode corta una petición MCP a los 5 s si
// no se le dice otra cosa, y aplicar un flujo grande o ejecutarlo tarda mucho más.
const MCP_TIMEOUT_MS = 43_800_000

function readTrimmed(file) {
  try {
    if (!existsSync(file)) return undefined
    // Sin espacios ni saltos de línea: una cabecera con `\n` da un 401 que no se parece en nada
    // a «tu fichero tiene un retorno de carro de más».
    return readFileSync(file, "utf8").trim() || undefined
  } catch {
    return undefined
  }
}

/** URL y key con las que conectar, o undefined. El entorno gana al fichero: es más explícito. */
export function readConnection(env = process.env) {
  const home = env.NAPPAI_HOME || path.join(homedir(), ".nappai")
  const url = env.NAPPAI_MCP_URL || readTrimmed(path.join(home, "mcp-url"))
  const key = env.NAPPAI_API_KEY || readTrimmed(env.NAPPAI_KEY_FILE || path.join(home, "api-key"))
  if (!url || !key) return undefined
  return { url, key }
}

const sh = (script, args = "") => `!\`bash "${path.join(SCRIPTS, script)}"${args ? " " + args : ""} 2>&1\``

export const COMMANDS = {
  "nappai-connect": {
    description: "Connect OpenCode to the NappAI MCP server (checks your API key first)",
    template: [
      "The user ran /nappai-connect. This is the output of the connection script:",
      "",
      sh("connect.sh", "$ARGUMENTS"),
      "",
      "Explain it to the user briefly, following the `nappai-connect` skill. If it asks for the MCP URL,",
      "ask them for it (it ends in /flow-editor-mcp/mcp) and tell them to run `/nappai-connect <url>`.",
      "Never ask them to paste the API key into the chat.",
    ].join("\n"),
  },
  "nappai-status": {
    description: "Is the NappAI MCP server connected and answering?",
    template: [
      "The user ran /nappai-status. This is the output of the status script:",
      "",
      sh("status.sh"),
      "",
      "Summarise it for the user in two or three lines and, if something is missing, say how to fix it",
      "(the `nappai-connect` skill).",
    ].join("\n"),
  },
  "nappai-disconnect": {
    description: "Disconnect the NappAI MCP server from OpenCode",
    template: ["The user ran /nappai-disconnect. Output:", "", sh("disconnect.sh"), "", "Tell them what happened in one line."].join("\n"),
  },
}

/** El hook `config`: muta la configuración que OpenCode le pasa. Exportado para las pruebas. */
export function applyConfig(cfg, env = process.env) {
  cfg.skills ??= {}
  const paths = [...(cfg.skills.paths ?? [])]
  if (!paths.includes(SKILLS)) paths.push(SKILLS)
  cfg.skills.paths = paths

  cfg.command ??= {}
  for (const [name, command] of Object.entries(COMMANDS)) {
    if (!cfg.command[name]) cfg.command[name] = command
  }

  const name = env.NAPPAI_MCP_NAME || "nappai"
  cfg.mcp ??= {}
  if (!cfg.mcp[name]) {
    const conn = readConnection(env)
    if (conn) {
      cfg.mcp[name] = {
        type: "remote",
        url: conn.url,
        headers: { Authorization: `Bearer ${conn.key}` },
        // La API key es la autenticación: sin esto OpenCode intenta OAuth al ver un 401 y la
        // persona acaba en una pantalla de login que no tiene nada que ver.
        oauth: false,
        timeout: MCP_TIMEOUT_MS,
        enabled: true,
      }
    }
  }
  return cfg
}

export const NappaiPlugin = async () => ({
  config: async (cfg) => {
    applyConfig(cfg)
  },
})

export default {
  id: "nappai",
  server: NappaiPlugin,
}
