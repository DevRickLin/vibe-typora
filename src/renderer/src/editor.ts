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

const editorEl = document.getElementById('editor')
if (!editorEl) throw new Error('vibe-typora: #editor element not found in DOM')
const editor = new Editor({
  element: editorEl,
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
  // Replaces the selected text with `text`, parsed as Markdown.
  // Strategy: get full markdown, locate and replace the selected plain-text span,
  // then reload the whole document via setContent (which tiptap-markdown parses as Markdown).
  replaceSelection(text: string): void {
    const { from, to } = editor.state.selection
    if (from === to) return // nothing selected

    // Get the selected plain text to find its position in the markdown string
    const selectedText = editor.state.doc.textBetween(from, to, '\n')
    const fullMarkdown = editor.storage.markdown.getMarkdown()

    // Find the first occurrence of the selected text in the markdown and replace it
    const idx = fullMarkdown.indexOf(selectedText)
    if (idx === -1) {
      // Fallback: plain insert if we can't locate in markdown
      editor.chain().focus().deleteSelection().insertContent(text).run()
      return
    }

    const newMarkdown =
      fullMarkdown.slice(0, idx) + text + fullMarkdown.slice(idx + selectedText.length)

    editor.commands.setContent(newMarkdown)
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
