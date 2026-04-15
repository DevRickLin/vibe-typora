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
