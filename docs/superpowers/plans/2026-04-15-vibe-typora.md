# vibe-typora Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a lightweight Electron WYSIWYG Markdown editor with an embedded MCP HTTP server so Claude Code can read/write documents and interact with editor selections via 5 native tools.

**Architecture:** Electron main process hosts an Express-based MCP server on port 7749 alongside a TipTap renderer. MCP tool handlers reach into the renderer via `webContents.executeJavaScript` for selection operations; file I/O goes through Node.js `fs` directly. A skill file and `.mcp.json` snippet ship in `skill/` for one-step Claude Code integration.

**Tech Stack:** Electron 33, electron-vite 2, TipTap 2 + tiptap-markdown, @modelcontextprotocol/sdk 1.x, Express 4, Vitest 2, TypeScript 5

---

## File Map

| File | Responsibility |
|------|----------------|
| `package.json` | Dependencies and scripts |
| `tsconfig.node.json` | TS config for main + preload (Node env) |
| `tsconfig.web.json` | TS config for renderer (browser env) |
| `electron.vite.config.ts` | electron-vite build config |
| `vitest.config.ts` | Vitest config (Node env, `tests/` dir) |
| `src/main/index.ts` | App entry: window creation, ipcMain handlers, currentOpenFile state, MCP bridge |
| `src/main/file-manager.ts` | `readFile(path)` / `writeFile(path, content)` with `.md` validation |
| `src/main/editor-bridge.ts` | `executeJavaScript` helpers: getEditorContent, setEditorContent, getSelection, replaceSelection |
| `src/main/mcp-server.ts` | Express + MCP tools, accepts `EditorBridge` interface |
| `src/preload/index.ts` | contextBridge: exposes `electronAPI.openFile()` + `electronAPI.saveFile()` |
| `src/renderer/index.html` | HTML shell |
| `src/renderer/src/editor.ts` | TipTap WYSIWYG init, exposes `window.editorAPI` |
| `src/renderer/src/style.css` | Minimal Typora-inspired styles |
| `skill/vibe-typora.md` | Claude Code skill file |
| `skill/.mcp.json` | MCP server registration snippet |
| `tests/file-manager.test.ts` | Unit tests: read/write/validation |

---

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.node.json`
- Create: `tsconfig.web.json`
- Create: `electron.vite.config.ts`
- Create: `vitest.config.ts`
- Create: `.gitignore`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "vibe-typora",
  "version": "0.1.0",
  "description": "Lightweight Markdown editor with embedded MCP server",
  "main": "./out/main/index.js",
  "scripts": {
    "dev": "electron-vite dev",
    "build": "electron-vite build",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "devDependencies": {
    "@types/express": "^4.17.21",
    "@types/node": "^20.11.5",
    "electron": "^33.0.0",
    "electron-vite": "^2.3.0",
    "typescript": "^5.3.3",
    "vitest": "^2.0.0"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.10.0",
    "@tiptap/core": "^2.10.0",
    "@tiptap/starter-kit": "^2.10.0",
    "express": "^4.18.2",
    "tiptap-markdown": "^0.8.10",
    "zod": "^3.22.4"
  }
}
```

- [ ] **Step 2: Create tsconfig.node.json** (main + preload + tests)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "types": ["node"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": [
    "src/main/**/*",
    "src/preload/**/*",
    "electron.vite.config.*",
    "vitest.config.*",
    "tests/**/*"
  ]
}
```

- [ ] **Step 3: Create tsconfig.web.json** (renderer only)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["src/renderer/**/*"]
}
```

- [ ] **Step 4: Create electron.vite.config.ts**

```typescript
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import { resolve } from 'path'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: { outDir: 'out/main' }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: { outDir: 'out/preload' }
  },
  renderer: {
    root: resolve('src/renderer'),
    build: { outDir: 'out/renderer' }
  }
})
```

- [ ] **Step 5: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts']
  }
})
```

- [ ] **Step 6: Create .gitignore**

```
node_modules/
out/
dist/
```

- [ ] **Step 7: Create directory structure**

Run: `mkdir -p src/main src/preload src/renderer/src tests skill`

Expected: directories created with no errors.

- [ ] **Step 8: Install dependencies**

Run: `npm install`

Expected: `package-lock.json` created, `node_modules/` populated, no peer dependency errors.

- [ ] **Step 9: Commit**

```bash
git add package.json tsconfig.node.json tsconfig.web.json electron.vite.config.ts vitest.config.ts .gitignore
git commit -m "chore: project scaffolding"
```

---

### Task 2: File Manager

**Files:**
- Create: `src/main/file-manager.ts`
- Create: `tests/file-manager.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `tests/file-manager.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { readFile, writeFile } from '../src/main/file-manager'
import { writeFileSync, mkdirSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

describe('file-manager', () => {
  let tmpDir: string
  let testFile: string

  beforeEach(() => {
    tmpDir = join(tmpdir(), 'vibe-typora-test-' + Date.now())
    mkdirSync(tmpDir, { recursive: true })
    testFile = join(tmpDir, 'test.md')
  })

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true })
  })

  describe('readFile', () => {
    it('returns file content as string', () => {
      writeFileSync(testFile, '# Hello World')
      expect(readFile(testFile)).toBe('# Hello World')
    })

    it('throws if path does not exist', () => {
      expect(() => readFile(join(tmpDir, 'missing.md'))).toThrow()
    })

    it('throws if path is not a .md file', () => {
      const txtFile = join(tmpDir, 'note.txt')
      writeFileSync(txtFile, 'hello')
      expect(() => readFile(txtFile)).toThrow('Only .md files are supported')
    })
  })

  describe('writeFile', () => {
    it('writes content to disk', () => {
      writeFile(testFile, '# Written')
      expect(readFile(testFile)).toBe('# Written')
    })

    it('overwrites existing content', () => {
      writeFileSync(testFile, '# Old')
      writeFile(testFile, '# New')
      expect(readFile(testFile)).toBe('# New')
    })

    it('throws if path is not a .md file', () => {
      expect(() => writeFile(join(tmpDir, 'note.txt'), 'content')).toThrow('Only .md files are supported')
    })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test`

Expected: FAIL — "Cannot find module '../src/main/file-manager'"

- [ ] **Step 3: Implement src/main/file-manager.ts**

```typescript
import { readFileSync, writeFileSync } from 'fs'
import { extname } from 'path'

function assertMarkdown(filePath: string): void {
  if (extname(filePath) !== '.md') {
    throw new Error('Only .md files are supported')
  }
}

export function readFile(filePath: string): string {
  assertMarkdown(filePath)
  return readFileSync(filePath, 'utf-8')
}

export function writeFile(filePath: string, content: string): void {
  assertMarkdown(filePath)
  writeFileSync(filePath, content, 'utf-8')
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`

Expected: PASS — 6 tests passing

- [ ] **Step 5: Commit**

```bash
git add src/main/file-manager.ts tests/file-manager.test.ts
git commit -m "feat: add file manager with .md validation"
```

---

### Task 3: Preload Script

**Files:**
- Create: `src/preload/index.ts`

- [ ] **Step 1: Create src/preload/index.ts**

```typescript
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  /** Open a file via the native dialog; returns path + content or null if cancelled */
  openFile: (): Promise<{ path: string; content: string } | null> =>
    ipcRenderer.invoke('file:open'),

  /** Save content to the given path */
  saveFile: (path: string, content: string): Promise<void> =>
    ipcRenderer.invoke('file:save', path, content)
})
```

- [ ] **Step 2: Commit**

```bash
git add src/preload/index.ts
git commit -m "feat: add preload contextBridge"
```

---

### Task 4: Renderer — Editor

**Files:**
- Create: `src/renderer/index.html`
- Create: `src/renderer/src/editor.ts`
- Create: `src/renderer/src/style.css`

- [ ] **Step 1: Create src/renderer/index.html**

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>vibe-typora</title>
    <link rel="stylesheet" href="./src/style.css" />
  </head>
  <body>
    <div id="toolbar">
      <button id="btn-open">Open</button>
      <span id="file-path"></span>
      <button id="btn-save">Save</button>
    </div>
    <div id="editor-container">
      <div id="editor"></div>
    </div>
    <script type="module" src="./src/editor.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Create src/renderer/src/editor.ts**

```typescript
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from 'tiptap-markdown'

declare global {
  interface Window {
    editorAPI: {
      getContent: () => string
      getSelection: () => string
      replaceSelection: (text: string) => void
      loadFile: (path: string, content: string) => void
    }
    electronAPI: {
      openFile: () => Promise<{ path: string; content: string } | null>
      saveFile: (path: string, content: string) => Promise<void>
    }
  }
}

let currentFilePath: string | null = null

const editor = new Editor({
  element: document.getElementById('editor')!,
  extensions: [StarterKit, Markdown],
  content: '# Welcome to vibe-typora\n\nOpen a file to get started.',
})

// Expose editor API for main process to call via executeJavaScript
window.editorAPI = {
  getContent(): string {
    return editor.storage.markdown.getMarkdown()
  },
  getSelection(): string {
    const { from, to } = editor.state.selection
    return editor.state.doc.textBetween(from, to, '\n')
  },
  replaceSelection(text: string): void {
    editor.chain().focus().deleteSelection().insertContent(text).run()
  },
  loadFile(path: string, content: string): void {
    currentFilePath = path
    editor.commands.setContent(content)
    document.getElementById('file-path')!.textContent = path
  }
}

document.getElementById('btn-open')!.addEventListener('click', async () => {
  const result = await window.electronAPI.openFile()
  if (result) {
    window.editorAPI.loadFile(result.path, result.content)
  }
})

document.getElementById('btn-save')!.addEventListener('click', save)
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault()
    save()
  }
})

async function save(): Promise<void> {
  if (!currentFilePath) return
  await window.electronAPI.saveFile(currentFilePath, window.editorAPI.getContent())
}
```

- [ ] **Step 3: Create src/renderer/src/style.css**

```css
* { box-sizing: border-box; margin: 0; padding: 0; }

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  background: #fff;
  color: #333;
  height: 100vh;
  display: flex;
  flex-direction: column;
}

#toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-bottom: 1px solid #e0e0e0;
  background: #f8f8f8;
  font-size: 13px;
}

#toolbar button {
  padding: 3px 10px;
  border: 1px solid #ccc;
  border-radius: 4px;
  background: #fff;
  cursor: pointer;
  font-size: 13px;
}

#toolbar button:hover { background: #f0f0f0; }

#file-path {
  flex: 1;
  color: #666;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

#editor-container {
  flex: 1;
  overflow-y: auto;
  padding: 40px 60px;
  max-width: 860px;
  margin: 0 auto;
  width: 100%;
}

.tiptap {
  outline: none;
  min-height: calc(100vh - 100px);
  font-size: 16px;
  line-height: 1.8;
}

.tiptap h1 { font-size: 2em; margin: 0.67em 0; }
.tiptap h2 { font-size: 1.5em; margin: 0.75em 0; }
.tiptap h3 { font-size: 1.17em; margin: 0.83em 0; }
.tiptap p  { margin: 0.5em 0; }
.tiptap code { background: #f4f4f4; padding: 2px 5px; border-radius: 3px; font-size: 0.9em; }
.tiptap pre  { background: #f4f4f4; padding: 12px; border-radius: 6px; overflow-x: auto; }
.tiptap blockquote { border-left: 3px solid #ddd; padding-left: 16px; color: #666; }
```

- [ ] **Step 4: Commit**

```bash
git add src/renderer/
git commit -m "feat: add TipTap renderer with editorAPI"
```

---

### Task 5: Editor Bridge

**Files:**
- Create: `src/main/editor-bridge.ts`

The editor bridge provides `executeJavaScript`-based helpers for the main process to call into the renderer. It does NOT register ipcMain handlers — those live in `index.ts` where `currentOpenFile` state is managed.

- [ ] **Step 1: Create src/main/editor-bridge.ts**

```typescript
import type { BrowserWindow } from 'electron'

/** Get the full Markdown content currently in the editor */
export async function getEditorContent(win: BrowserWindow): Promise<string> {
  return win.webContents.executeJavaScript('window.editorAPI.getContent()')
}

/**
 * Load a file into the editor: sets content and updates the path display.
 * Use this when MCP write_file reloads a file after writing it to disk.
 */
export async function loadFileInEditor(
  win: BrowserWindow,
  path: string,
  content: string
): Promise<void> {
  await win.webContents.executeJavaScript(
    `window.editorAPI.loadFile(${JSON.stringify(path)}, ${JSON.stringify(content)})`
  )
}

/** Get currently selected text (empty string if nothing is selected) */
export async function getSelection(win: BrowserWindow): Promise<string> {
  return win.webContents.executeJavaScript('window.editorAPI.getSelection()')
}

/** Replace the current selection with new text */
export async function replaceSelection(win: BrowserWindow, text: string): Promise<void> {
  await win.webContents.executeJavaScript(
    `window.editorAPI.replaceSelection(${JSON.stringify(text)})`
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/main/editor-bridge.ts
git commit -m "feat: add editor bridge (executeJavaScript helpers)"
```

---

### Task 6: MCP Server

**Files:**
- Create: `src/main/mcp-server.ts`

The server accepts an `EditorBridge` interface so it is decoupled from Electron and can be wired with a real or mock bridge.

- [ ] **Step 1: Create src/main/mcp-server.ts**

```typescript
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import express from 'express'
import type { Server } from 'http'

export interface EditorBridge {
  getOpenFile(): Promise<{ path: string; content: string } | null>
  readFile(path: string): string
  writeFile(path: string, content: string): void
  getSelection(): Promise<string>
  replaceSelection(text: string): Promise<void>
}

export async function createMcpServer(bridge: EditorBridge, port = 7749): Promise<Server> {
  const server = new McpServer({ name: 'vibe-typora', version: '0.1.0' })

  server.tool(
    'get_open_file',
    'Get the currently open file path and full Markdown content',
    {},
    async () => {
      const file = await bridge.getOpenFile()
      if (!file) {
        return { content: [{ type: 'text' as const, text: 'No file is currently open' }] }
      }
      return { content: [{ type: 'text' as const, text: JSON.stringify(file) }] }
    }
  )

  server.tool(
    'read_file',
    'Read a Markdown file from disk by its absolute path',
    { path: z.string().describe('Absolute path to the .md file') },
    async ({ path }) => {
      try {
        const content = bridge.readFile(path)
        return { content: [{ type: 'text' as const, text: content }] }
      } catch (e) {
        return {
          content: [{ type: 'text' as const, text: `Error: ${(e as Error).message}` }],
          isError: true
        }
      }
    }
  )

  server.tool(
    'write_file',
    'Write Markdown content to a file and reload it in the editor',
    {
      path: z.string().describe('Absolute path to the .md file'),
      content: z.string().describe('Full Markdown content to write')
    },
    async ({ path, content }) => {
      try {
        bridge.writeFile(path, content)
        return { content: [{ type: 'text' as const, text: `File written: ${path}` }] }
      } catch (e) {
        return {
          content: [{ type: 'text' as const, text: `Error: ${(e as Error).message}` }],
          isError: true
        }
      }
    }
  )

  server.tool(
    'get_selection',
    'Get the text currently selected in the editor (empty string if no selection)',
    {},
    async () => {
      const text = await bridge.getSelection()
      return { content: [{ type: 'text' as const, text: text }] }
    }
  )

  server.tool(
    'replace_selection',
    'Replace the current editor selection with new text',
    { text: z.string().describe('Replacement text') },
    async ({ text }) => {
      await bridge.replaceSelection(text)
      return { content: [{ type: 'text' as const, text: 'Selection replaced' }] }
    }
  )

  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
  await server.connect(transport)

  const app = express()
  app.use(express.json())
  app.post('/mcp', (req, res) => { transport.handleRequest(req, res, req.body) })
  app.get('/mcp',  (req, res) => { transport.handleRequest(req, res) })
  app.delete('/mcp', (req, res) => { transport.handleRequest(req, res) })

  return new Promise<Server>((resolve) => {
    const httpServer = app.listen(port, () => resolve(httpServer))
  })
}
```

- [ ] **Step 2: Commit**

```bash
git add src/main/mcp-server.ts
git commit -m "feat: add MCP server with 5 editor tools"
```

---

### Task 7: Main Process Entry

**Files:**
- Create: `src/main/index.ts`

Wires the window, ipcMain handlers, `currentOpenFile` state tracking, and MCP server together.

- [ ] **Step 1: Create src/main/index.ts**

```typescript
import { app, BrowserWindow, ipcMain, dialog, Menu } from 'electron'
import { join } from 'path'
import { readFile, writeFile } from './file-manager'
import { loadFileInEditor, getEditorContent, getSelection, replaceSelection } from './editor-bridge'
import { createMcpServer } from './mcp-server'

let mainWindow: BrowserWindow | null = null
let currentOpenFile: { path: string; content: string } | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 768,
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => { mainWindow = null })

  // Handle CLI argument: vibe-typora ./note.md
  const filePath = process.argv[2]
  if (filePath) {
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        const content = readFile(filePath)
        currentOpenFile = { path: filePath, content }
        await loadFileInEditor(mainWindow!, filePath, content)
      } catch (e) {
        console.error('Failed to open file from CLI:', e)
      }
    })
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('file:open', async () => {
    if (!mainWindow) return null
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      filters: [{ name: 'Markdown', extensions: ['md'] }],
      properties: ['openFile']
    })
    if (canceled || filePaths.length === 0) return null
    const path = filePaths[0]
    const content = readFile(path)
    currentOpenFile = { path, content }
    return { path, content }
  })

  ipcMain.handle('file:save', async (_event, path: string, content: string) => {
    writeFile(path, content)
    currentOpenFile = { path, content }
  })
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null)
  registerIpcHandlers()
  createWindow()

  const bridge = {
    async getOpenFile(): Promise<{ path: string; content: string } | null> {
      if (!currentOpenFile || !mainWindow) return null
      // Return live editor content (may differ from last saved state)
      const content = await getEditorContent(mainWindow)
      return { path: currentOpenFile.path, content }
    },
    readFile,
    writeFile(path: string, content: string): void {
      writeFile(path, content)
      currentOpenFile = { path, content }
      if (mainWindow) {
        loadFileInEditor(mainWindow, path, content).catch(console.error)
      }
    },
    async getSelection(): Promise<string> {
      if (!mainWindow) return ''
      return getSelection(mainWindow)
    },
    async replaceSelection(text: string): Promise<void> {
      if (!mainWindow) return
      return replaceSelection(mainWindow, text)
    }
  }

  try {
    await createMcpServer(bridge)
    console.log('MCP server running on http://localhost:7749/mcp')
  } catch (e: unknown) {
    if ((e as { code?: string }).code === 'EADDRINUSE') {
      console.warn('Port 7749 already in use — MCP server disabled. Editor still works normally.')
    } else {
      throw e
    }
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (!mainWindow) createWindow()
})
```

- [ ] **Step 2: Run the app in dev mode**

Run: `npm run dev`

Expected: Electron window opens with the TipTap editor. Console shows "MCP server running on http://localhost:7749/mcp".

- [ ] **Step 3: Open a Markdown file and verify it loads**

Click the "Open" button, select any `.md` file. Verify the content appears in the editor and the file path shows in the toolbar.

- [ ] **Step 4: Run tests to confirm nothing regressed**

Run: `npm test`

Expected: PASS — all 6 file-manager tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/main/index.ts
git commit -m "feat: wire main process, ipcMain handlers, and MCP bridge"
```

---

### Task 8: Skill File and MCP Registration Snippet

**Files:**
- Create: `skill/vibe-typora.md`
- Create: `skill/.mcp.json`

- [ ] **Step 1: Create skill/vibe-typora.md**

```markdown
---
name: vibe-typora
description: Read and edit Markdown documents open in vibe-typora. Use when the user has vibe-typora running and wants to read or modify the document they are editing.
---

# vibe-typora

vibe-typora is a local Markdown editor with an embedded MCP server on `http://localhost:7749`. When it is running, you can read and edit the document the user has open using the tools below.

## One-time Setup

Add the MCP server to your project's `.mcp.json` (or `~/.claude/claude.json` for global access):

\`\`\`json
{
  "mcpServers": {
    "vibe-typora": {
      "url": "http://localhost:7749/mcp"
    }
  }
}
\`\`\`

A ready-to-copy snippet lives at `skill/.mcp.json` in the vibe-typora repo.

Then launch vibe-typora. The MCP server is available as long as the app is running.

## Available Tools

### `get_open_file`
Returns `{ path, content }` for the file currently open in the editor. Content reflects any unsaved edits. Returns a message if no file is open.

### `read_file(path)`
Reads any `.md` file from disk by absolute path. Throws a structured error for non-.md paths.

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
```

- [ ] **Step 2: Create skill/.mcp.json**

```json
{
  "mcpServers": {
    "vibe-typora": {
      "url": "http://localhost:7749/mcp"
    }
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add skill/
git commit -m "feat: add Claude Code skill and MCP registration snippet"
```

---

## Self-Review

### Spec Coverage

| Requirement | Task |
|-------------|------|
| Electron desktop app | Task 1 (scaffolding), Task 7 (main entry) |
| TipTap WYSIWYG editor | Task 4 (renderer) |
| AI can sense selections | `get_selection` tool — Task 6 |
| AI can replace selections | `replace_selection` tool — Task 6 |
| `read_file` / `write_file` | Task 6 tools + Task 2 file-manager |
| MCP server on :7749 | Task 6 |
| Port conflict handled gracefully | Task 7 — EADDRINUSE catch, editor still works |
| CLI argument to open file | Task 7 — `process.argv[2]` |
| `write_file` reloads editor | Task 7 bridge calls `loadFileInEditor` after write |
| Claude Code skill file | Task 8 |
| `.mcp.json` snippet | Task 8 |
| `.md` extension validation | Task 2, enforced in `file-manager.ts` |

### Type Consistency

- `EditorBridge` interface defined in `mcp-server.ts`; implemented inline in `index.ts` — all 5 methods match signatures
- `readFile` / `writeFile` exported from `file-manager.ts`; imported in `index.ts` — consistent names
- `loadFileInEditor`, `getEditorContent`, `getSelection`, `replaceSelection` exported from `editor-bridge.ts`; imported in `index.ts` — consistent names
- `window.editorAPI` shape (`getContent`, `getSelection`, `replaceSelection`, `loadFile`) declared in `editor.ts`; called via `executeJavaScript` strings in `editor-bridge.ts` — consistent method names

### No Placeholders

All steps contain complete code. No TBDs, TODOs, or "similar to above" references.
