// What Copilot runs are given (server/copilot/copilot.ts): packages fetched with npx stay at fixed versions.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { PLAYWRIGHT_CLI, PLAYWRIGHT_MCP, browserMcp } from '../server/copilot/copilot.ts'

const EXACT = /^@playwright\/[a-z]+@\d+\.\d+\.\d+$/

describe('Playwright packages', () => {
  it('are named at an exact version', () => {
    assert.match(PLAYWRIGHT_MCP, EXACT)
    assert.match(PLAYWRIGHT_CLI, EXACT)
  })

  it('reach the MCP config a test run gets', () => {
    for (const browser of ['profile', 'chrome'] as const) {
      const config = JSON.parse(browserMcp(browser)) as { mcpServers: { playwright: { args: string[] } } }
      assert.ok(config.mcpServers.playwright.args.includes(PLAYWRIGHT_MCP))
    }
  })

  it('are never fetched as "latest" anywhere in the server', () => {
    const dir = join(import.meta.dirname, '..', 'server')
    const files = readdirSync(dir, { recursive: true }) as string[]
    const offenders = files
      .filter((f) => f.endsWith('.ts'))
      .filter((f) => /@(latest|next)\b/.test(readFileSync(join(dir, f), 'utf8')))
    assert.deepEqual(offenders, [])
  })
})
