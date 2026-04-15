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
