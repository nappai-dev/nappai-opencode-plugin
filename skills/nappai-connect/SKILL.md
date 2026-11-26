---
name: nappai-connect
description: Connect OpenCode to the NappAI MCP server with a platform API key, check that it answers, or disconnect it. Use it when the user asks how to connect, set up or register NappAI, where to put their API key, when the nappai tools are missing, or when a NappAI tool fails with 401.
---

# Connect OpenCode to NappAI

The NappAI skills describe work that is done with the tools of the platform's MCP server. Without
that server connected there are no tools and the work **can't be done by hand**: don't try.

The plugin gives the user three commands; point them to these first:

| Command | What it does |
|---|---|
| `/nappai-connect <url>` | Checks the key against the server and saves the URL. Running it again **replaces** it |
| `/nappai-status` | Whether there is a URL and a key, whether the server answers and whether OpenCode sees it |
| `/nappai-disconnect` | Forgets the saved URL (the key file stays) |

The same scripts are in the `scripts/` folder next to this `SKILL.md`, if you need to run them
yourself (`bash <folder>/scripts/status.sh`).

## What you need from the user

**The MCP URL** of their deployment; it ends in `/flow-editor-mcp/mcp` (for example
`https://<host>/flow-editor-mcp/mcp`, or `http://localhost:5163/flow-editor-mcp/mcp` in local
development). If they haven't said it, ask — don't guess it and don't use an example one.

**A platform API key** — the one used to call flows over the API, not a session token — left by
them in a file only they can read. Give them these three lines to run **in their terminal**:

```sh
mkdir -p ~/.nappai
printf '%s' 'YOUR_API_KEY' > ~/.nappai/api-key
chmod 600 ~/.nappai/api-key
```

(`printf` and not `echo`: `echo` leaves a newline at the end.) If they use the NappAI plugin for
Claude Code or Codex they already have that file. Exporting `NAPPAI_API_KEY` (and
`NAPPAI_MCP_URL`) before starting OpenCode also works, and wins over the files.

## Never ask for the key in the chat

**Don't ask them to paste the API key here, and if they do paste it, don't repeat it and don't
put it in any command.** What is typed in the chat stays in the conversation transcript and is
sent to the model on every turn.

## After connecting

OpenCode reads the configuration when it starts: tell them to **restart OpenCode**. The tools
then appear as `nappai_nappai_flow_apply`, `nappai_nappai_catalog`… (server name + tool name).

| The script says | What it means |
|---|---|
| `the credential works` + `saved the URL` | Done; restart OpenCode |
| `The MCP rejected the credential` | Wrong key for that deployment, or a session token instead of a platform key |
| `Couldn't reach …` | The URL doesn't answer; if it's internal, they need the VPN |
| `I can't find your platform API key` | No key — give them the three lines above |

If their `opencode.json` already declares an `mcp.nappai` server, the plugin leaves theirs alone.
