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

  server.registerTool(
    'get_open_file',
    { description: 'Get the currently open file path and full Markdown content' },
    async () => {
      try {
        const file = await bridge.getOpenFile()
        if (!file) {
          return { content: [{ type: 'text' as const, text: 'No file is currently open' }] }
        }
        return { content: [{ type: 'text' as const, text: JSON.stringify(file) }] }
      } catch (e) {
        return {
          content: [{ type: 'text' as const, text: `Error: ${(e as Error).message}` }],
          isError: true
        }
      }
    }
  )

  server.registerTool(
    'read_file',
    {
      description: 'Read a Markdown file from disk by its absolute path',
      inputSchema: { path: z.string().describe('Absolute path to the .md file') }
    },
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

  server.registerTool(
    'write_file',
    {
      description: 'Write Markdown content to a file and reload it in the editor',
      inputSchema: {
        path: z.string().describe('Absolute path to the .md file'),
        content: z.string().describe('Full Markdown content to write')
      }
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

  server.registerTool(
    'get_selection',
    { description: 'Get the text currently selected in the editor (empty string if no selection)' },
    async () => {
      try {
        const text = await bridge.getSelection()
        return { content: [{ type: 'text' as const, text: text }] }
      } catch (e) {
        return {
          content: [{ type: 'text' as const, text: `Error: ${(e as Error).message}` }],
          isError: true
        }
      }
    }
  )

  server.registerTool(
    'replace_selection',
    {
      description: 'Replace the current editor selection with new text',
      inputSchema: { text: z.string().describe('Replacement text') }
    },
    async ({ text }) => {
      try {
        await bridge.replaceSelection(text)
        return { content: [{ type: 'text' as const, text: 'Selection replaced' }] }
      } catch (e) {
        return {
          content: [{ type: 'text' as const, text: `Error: ${(e as Error).message}` }],
          isError: true
        }
      }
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
