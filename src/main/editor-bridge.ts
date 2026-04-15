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
