// node --test tests/*.test.js
import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import plugin, { applyConfig, readConnection } from "../index.js"

function home(files = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "nappai-"))
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(dir, name), text)
  return dir
}

test("default export is a v1 server plugin", () => {
  assert.equal(plugin.id, "nappai")
  assert.equal(typeof plugin.server, "function")
})

test("adds skills and commands; no MCP when not connected", () => {
  const cfg = applyConfig({}, { NAPPAI_HOME: home() })
  assert.ok(cfg.skills.paths.some((p) => p.endsWith(path.join("nappai-opencode-plugin", "skills")) || p.endsWith("skills")))
  assert.deepEqual(Object.keys(cfg.command).sort(), ["nappai-connect", "nappai-disconnect", "nappai-status"])
  assert.equal(cfg.mcp.nappai, undefined)
})

test("declares the MCP from the files, trimming the newline", () => {
  const cfg = applyConfig({}, { NAPPAI_HOME: home({ "mcp-url": "http://h/flow-editor-mcp/mcp\n", "api-key": "k1\n" }) })
  assert.deepEqual(cfg.mcp.nappai, {
    type: "remote",
    url: "http://h/flow-editor-mcp/mcp",
    headers: { Authorization: "Bearer k1" },
    oauth: false,
    timeout: 43800000,
    enabled: true,
  })
})

test("the environment wins over the files", () => {
  const env = { NAPPAI_HOME: home({ "mcp-url": "http://file", "api-key": "kfile" }), NAPPAI_MCP_URL: "http://env", NAPPAI_API_KEY: "kenv" }
  assert.deepEqual(readConnection(env), { url: "http://env", key: "kenv" })
})

test("an empty mcp-url (after disconnect) means not connected", () => {
  assert.equal(readConnection({ NAPPAI_HOME: home({ "mcp-url": "", "api-key": "k" }) }), undefined)
})

test("never overrides what the user declared", () => {
  const mine = { type: "remote", url: "http://mine" }
  const cfg = applyConfig(
    { mcp: { nappai: mine }, command: { "nappai-status": { template: "mine" } }, skills: { paths: ["/x"] } },
    { NAPPAI_HOME: home({ "mcp-url": "http://h", "api-key": "k" }) },
  )
  assert.equal(cfg.mcp.nappai, mine)
  assert.equal(cfg.command["nappai-status"].template, "mine")
  assert.equal(cfg.skills.paths[0], "/x")
  assert.equal(cfg.skills.paths.length, 2)
  applyConfig(cfg, {})
  assert.equal(cfg.skills.paths.length, 2) // idempotente
})
