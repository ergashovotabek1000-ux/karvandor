# OmniRoute plugin for Claude Code

Connects Claude Code to an [OmniRoute](https://github.com/diegosouzapw/OmniRoute) AI gateway
over MCP, so Claude Code gets OmniRoute's tools (routing, providers, combos, cache,
compression, memory). It adds no commands, hooks, skills or agents.

Based on [shantih3112/omniroute-claude-plugin](https://github.com/shantih3112/omniroute-claude-plugin)
(MIT, see `LICENSE`), with two fixes:

- The MCP server entry now has `"type": "http"`. Without it, Claude Code rejects the
  plugin (`mcpServers: Invalid input`).
- It sends a key in an `Authorization` header. OmniRoute 3.8.x refuses MCP connections
  without a key that has `manage` scope, even from localhost.

Tested with OmniRoute 3.8.55: Claude Code reports the server as connected.

## Setup

1. Install and start OmniRoute:

   ```bash
   npm install -g omniroute
   ```

   ```bash
   omniroute
   ```

2. Turn on its MCP endpoint (it starts off):

   ```bash
   omniroute mcp enable --transport streamable-http
   ```

3. Open the dashboard at http://localhost:20128, set an admin password, and create an
   API key with **manage** scope.

4. Make the key available to Claude Code, for example in your shell profile:

   ```bash
   export OMNIROUTE_API_KEY=sk-...
   ```

5. Install the plugin from this repository:

   ```
   /plugin marketplace add ergashovotabek1000-ux/karvandor
   /plugin install omniroute@karvandor-plugins
   ```

   Until this branch is merged into `main`, add the branch explicitly instead:

   ```
   /plugin marketplace add https://github.com/ergashovotabek1000-ux/karvandor.git#claude/exciting-gates-1zf5j0
   ```

6. Check it with `claude mcp list`. You should see
   `plugin:omniroute:omniroute ... Connected`.

OmniRoute only becomes useful once at least one AI provider (an OpenAI or Anthropic key,
for example) is added in its dashboard.

## Settings

| Variable | Default | Purpose |
|---|---|---|
| `OMNIROUTE_API_KEY` | none (required) | OmniRoute key with `manage` scope |
| `OMNIROUTE_URL` | `http://localhost:20128/api/mcp/stream` | MCP endpoint, for an OmniRoute on another host or port |
