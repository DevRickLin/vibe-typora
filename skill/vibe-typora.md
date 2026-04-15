---
name: vibe-typora
description: Read and edit Markdown documents open in vibe-typora. Use when the user has vibe-typora running and wants to read or modify the document they are editing.
---

# vibe-typora

vibe-typora is a local Markdown editor with an embedded MCP server on `http://localhost:7749`. When it is running, you can read and edit the document the user has open using the tools below.

## One-time Setup

Add the MCP server to your project's `.mcp.json` (or `~/.claude/claude.json` for global access):

```json
{
  "mcpServers": {
    "vibe-typora": {
      "url": "http://localhost:7749/mcp"
    }
  }
}
```

A ready-to-copy snippet lives at `skill/.mcp.json` in the vibe-typora repo.

Then launch vibe-typora (`npm run dev` for development or `npm start` after building). The MCP server is available as long as the app is running.

## Available Tools

### `get_open_file`
Returns `{ path, content }` for the file currently open in the editor. Content reflects any unsaved edits. Returns a message if no file is open.

### `read_file(path)`
Reads any `.md` file from disk by absolute path. Returns a structured error response for non-.md paths.

### `write_file(path, content)`
Overwrites a `.md` file with new Markdown content and immediately reloads it in the editor. Use this for full-document rewrites.

### `get_selection`
Returns the text the user currently has selected in the editor. Returns an empty string if nothing is selected.

### `replace_selection(text)`
Replaces the current editor selection with `text`. This is the primary way to make targeted inline edits.

## Typical Workflows

**Edit selected text:**
1. User selects text in vibe-typora
2. Call `get_selection` to read it
3. Process the text
4. Call `replace_selection` with the improved version

**Rewrite a full document:**
1. Call `get_open_file` to read current content
2. Generate new content
3. Call `write_file` with the same path and new content
