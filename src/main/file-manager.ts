import { readFileSync, writeFileSync } from 'fs'
import { extname } from 'path'

function assertMarkdown(filePath: string): void {
  if (extname(filePath).toLowerCase() !== '.md') {
    throw new Error('Only .md files are supported')
  }
}

export function readFile(filePath: string): string {
  assertMarkdown(filePath)
  return readFileSync(filePath, 'utf-8')
}

// Note: writeFile does not create parent directories. The parent must exist.
// MCP tool callers should ensure the target path's directory exists before writing.
export function writeFile(filePath: string, content: string): void {
  assertMarkdown(filePath)
  writeFileSync(filePath, content, 'utf-8')
}
