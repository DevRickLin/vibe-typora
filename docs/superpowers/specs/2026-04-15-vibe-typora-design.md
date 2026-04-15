# vibe-typora Design Spec

**Date:** 2026-04-15  
**Status:** Approved

---

## Overview

vibe-typora is an extremely lightweight desktop Markdown editor (Typora-like) built with Electron. Its core differentiator is an embedded MCP (Model Context Protocol) server that exposes editor state and file operations as tools, allowing Claude Code (and other MCP-compatible agents) to read and write documents directly via a Claude Code skill file.

**Core goals:**
- Minimal, distraction-free WYSIWYG Markdown editing experience
- AI agents can read/write files and interact with the current selection
- Connectivity achieved through Claude Code's native MCP integration, described by a skill file

**Out of scope:** multi-tab interface, plugin system, complex workspace management, non-Markdown file types.

---

## Architecture

```
┌─────────────────────────────────────┐
│         Electron App                │
│  ┌──────────────┐  ┌─────────────┐  │
│  │  Renderer    │  │ Main Process│  │
│  │  (TipTap     │◄─┤  IPC Bridge │  │
│  │   Editor)    │  │             │  │
│  └──────────────┘  │  MCP Server │  │
│                    │  :7749      │  │
│                    └──────┬──────┘  │
└───────────────────────────┼─────────┘
                            │ HTTP SSE (Streamable HTTP)
                   ┌────────▼────────┐
                   │   Claude Code   │
                   │  + skill file   │
                   └─────────────────┘
```

Three components:
1. **Electron App** — TipTap WYSIWYG editor in the renderer; main process holds editor state and file I/O
2. **MCP Server** (embedded in main process) — Streamable HTTP on fixed port `7749`, exposes 5 tools
3. **Claude Code Skill** — a skill file that instructs Claude Code how to register and use the embedded MCP server

---

## MCP Tools

The MCP server starts automatically when the app launches. It listens on `http://localhost:7749`.

| Tool | Parameters | Description |
|------|-----------|-------------|
| `get_open_file` | — | Returns the currently open file path and full content |
| `read_file` | `path: string` | Reads any local Markdown file from disk |
| `write_file` | `path: string, content: string` | Overwrites file content and syncs the editor |
| `get_selection` | — | Returns the currently selected text (empty string if no selection) |
| `replace_selection` | `text: string` | Replaces the current editor selection with new content |

**Data flow for a typical AI edit:**
1. User selects text in the editor
2. Claude Code calls `get_selection` → receives selected text
3. Claude Code processes and calls `replace_selection(newText)` → main process sends IPC message to renderer → TipTap executes the replacement
4. Editor updates in real time

**Skill file responsibilities (`skill/vibe-typora.md`):**
- Describes the 5 tools and typical usage patterns (behavioral guide for Claude Code)
- Users copy it to their `.claude/plugins/` directory to activate the skill

**MCP server registration (`skill/.mcp.json` snippet included in the repo):**
- Users add the following to their project's `.mcp.json` (or global `~/.claude/claude.json`) to register the server:
  ```json
  { "mcpServers": { "vibe-typora": { "url": "http://localhost:7749" } } }
  ```
- The skill and the MCP registration are two separate steps; the repo ships both so users have everything in one place

---

## Editor Component

**Choice: TipTap** (ProseMirror-based)

- WYSIWYG Markdown rendering — closest to Typora's "live preview" experience
- Built-in selection API (`editor.state.selection`) for precise selection reads
- Supports mark extensions (highlight, comment) for future AI annotation use
- Lightweight: ~50KB gzip for core

**Renderer ↔ Main IPC contract:**
- Renderer exposes `window.editorAPI` via Electron's `contextBridge`
- Main process invokes renderer methods via `ipcMain` + `webContents.executeJavaScript`
- Available methods: `getSelection()`, `replaceSelection(text)`, `getContent()`, `setContent(text)`

**File I/O:**
- Handled entirely in the main process using Node.js `fs`
- `write_file` writes to disk first, then notifies renderer to reload content via IPC
- No renderer-side file access

**File management (minimal):**
- App accepts a file path as CLI argument: `vibe-typora ./note.md`
- In-app: Open File dialog and Save (Cmd+S)
- Single file open at a time — no tabs, no workspace tree

---

## Project Structure

```
vibe-typora/
├── src/
│   ├── main/
│   │   ├── index.ts           # App entry, window management
│   │   ├── mcp-server.ts      # MCP HTTP server (port 7749)
│   │   ├── editor-bridge.ts   # IPC ↔ renderer bridge
│   │   └── file-manager.ts    # fs read/write
│   └── renderer/
│       ├── index.html
│       ├── editor.ts          # TipTap init + editorAPI exposure via contextBridge
│       └── style.css          # Minimal Typora-inspired styling
├── skill/
│   └── vibe-typora.md         # Claude Code skill file
├── package.json
└── electron.vite.config.ts
```

---

## Tech Stack

| Layer | Choice | Reason |
|-------|--------|--------|
| Desktop shell | Electron | Mature ecosystem, Node.js file access, fast iteration |
| Build tool | electron-vite | Vite-based, fast HMR for renderer |
| Editor | TipTap + markdown extension | WYSIWYG Markdown, rich selection API |
| MCP | `@modelcontextprotocol/sdk` | Official SDK, handles Streamable HTTP transport |
| Language | TypeScript (full stack) | Type safety across IPC boundaries |

---

## Error Handling

- If port `7749` is already in use at startup, the app shows a warning in the title bar and disables MCP; the editor still functions normally.
- `write_file` validates that the path has a `.md` extension before writing.
- `replace_selection` is a no-op (returns a descriptive error) if no selection is active.
- All MCP tool errors return structured MCP error responses rather than crashing the server.
