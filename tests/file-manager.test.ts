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

    it('accepts uppercase .MD extension', () => {
      const upperFile = join(tmpDir, 'README.MD')
      writeFileSync(upperFile, '# Upper')
      expect(readFile(upperFile)).toBe('# Upper')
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
