// Opening a repository's file in the default app (server/files/files.ts): the file may come from
// anyone's clone, so it is looked at, never run.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { systemOpen } from '../server/files/files.ts'

const file = { isFile: true, executable: false }

describe('systemOpen on macOS', () => {
  const mac = (path: string, how = file) => systemOpen(path, { ...how, platform: 'darwin' })

  it('opens pictures, PDFs and media in their app', () => {
    for (const path of ['/r/logo.PNG', '/r/spec.pdf', '/r/demo.mov']) assert.deepEqual(mac(path), ['open', [path]])
  })

  it('opens what could run as text: scripts, apps, terminal settings, links', () => {
    for (const path of [
      '/r/x.command',
      '/r/x.tool',
      '/r/x.terminal',
      '/r/x.scpt',
      '/r/x.py',
      '/r/x.webloc',
      '/r/x',
      '/r/x.html',
    ])
      assert.deepEqual(mac(path), ['open', ['-t', path]])
  })

  it('opens an executable as text, whatever its name', () => {
    assert.deepEqual(mac('/r/fake.png', { isFile: true, executable: true }), ['open', ['-t', '/r/fake.png']])
  })

  it('refuses a folder, so an .app bundle never starts', () => {
    assert.throws(() => mac('/r/Evil.app', { isFile: false, executable: true }), /Only a file/)
  })
})

describe('systemOpen on Linux', () => {
  const linux = (path: string, how = file) => systemOpen(path, { ...how, platform: 'linux' })

  it('hands an ordinary file to xdg-open', () => {
    assert.deepEqual(linux('/r/notes.md'), ['xdg-open', ['/r/notes.md']])
  })

  it('refuses programs and launchers', () => {
    assert.throws(() => linux('/r/evil.desktop'), /a program/)
    assert.throws(() => linux('/r/tool.AppImage'), /a program/)
    assert.throws(() => linux('/r/build.sh', { isFile: true, executable: true }), /a program/)
  })
})
