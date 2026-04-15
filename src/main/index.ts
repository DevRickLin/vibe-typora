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
      if (mainWindow.webContents.isLoading()) return null  // renderer not ready yet
      const content = await getEditorContent(mainWindow)
      return { path: currentOpenFile.path, content }
    },
    readFile,
    writeFile(path: string, content: string): void {
      writeFile(path, content)
      if (currentOpenFile?.path === path) {
        currentOpenFile = { path, content }
      }
      const win = mainWindow
      if (win) {
        loadFileInEditor(win, path, content).catch((e: Error) => {
          if (!e.message?.includes('Object has been destroyed')) {
            console.error(e)
          }
        })
      }
    },
    async getSelection(): Promise<string> {
      if (!mainWindow) return ''
      if (mainWindow.webContents.isLoading()) return ''  // renderer not ready yet
      return getSelection(mainWindow)
    },
    async replaceSelection(text: string): Promise<void> {
      if (!mainWindow) return
      if (mainWindow.webContents.isLoading()) return  // renderer not ready yet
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
