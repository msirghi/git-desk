// Starting programs on Windows without cmd.exe reading their arguments (server/platform/command.ts).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  findOnPath,
  findProgram,
  notOnPath,
  quoteForCmd,
  shimScript,
  windowsLaunch,
} from '../server/platform/command.ts'

const env = { PATH: 'C:\\repo;C:\\Program Files\\nodejs;C:\\tools', PATHEXT: '.COM;.EXE;.BAT;.CMD' }

describe('quoteForCmd', () => {
  it('quotes and escapes what cmd.exe would read as another command', () => {
    assert.equal(quoteForCmd('a & calc', false), '^"a^ ^&^ calc^"')
    assert.equal(quoteForCmd('x|y', true), '^^^"x^^^|y^^^"')
  })

  it('escapes quotes and the backslashes before them', () => {
    assert.equal(quoteForCmd('say "hi"\\', false), '^"say^ \\^"hi\\^"\\\\^"')
  })

  it('turns line breaks into spaces: cmd.exe would run the next line as a command', () => {
    assert.ok(!quoteForCmd('fix it\r\ndel /q *', false).includes('\n'))
  })
})

describe('findOnPath', () => {
  it('takes the first PATH folder with the program, trying each PATHEXT', () => {
    const files = new Set(['C:\\Program Files\\nodejs\\npm.cmd', 'C:\\tools\\npm.exe'])
    assert.equal(
      findOnPath('npm', env, (p) => files.has(p)),
      'C:\\Program Files\\nodejs\\npm.cmd',
    )
  })

  it('never looks in the current folder unless it is on PATH', () => {
    assert.equal(
      findOnPath('npm', { PATH: 'C:\\tools' }, (p) => p === 'npm.cmd'),
      null,
    )
  })
})

describe('findProgram', () => {
  const node = 'C:\\node\\node.exe'

  it('gives git by its full path on PATH, never a git.exe in the repository', () => {
    const files = new Set(['git.exe', 'C:\\repo\\git.exe', 'C:\\tools\\git.exe'])
    const io = { platform: 'win32' as const, exists: (p: string) => files.has(p), node }
    assert.equal(findProgram('git', { PATH: 'C:\\tools' }, io), 'C:\\tools\\git.exe')
  })

  it('takes only programs that start without cmd.exe', () => {
    const files = new Set(['C:\\a\\gh.cmd', 'C:\\b\\gh.exe'])
    const io = { platform: 'win32' as const, exists: (p: string) => files.has(p), node }
    assert.equal(findProgram('gh', { PATH: 'C:\\a;C:\\b', PATHEXT: '.CMD;.EXE' }, io), 'C:\\b\\gh.exe')
  })

  it('names a path that cannot exist when the program is not on PATH', () => {
    const io = { platform: 'win32' as const, exists: (p: string) => p === 'git.exe', node }
    const path = findProgram('git', { PATH: 'C:\\tools' }, io)
    assert.equal(path, notOnPath('git', node))
    assert.ok(path.startsWith(`${node}\\`), path)
  })

  it('keeps the bare name on macOS and Linux', () => {
    assert.equal(findProgram('git', { PATH: '/usr/bin' }, { platform: 'darwin' }), 'git')
  })
})

describe('shimScript', () => {
  it('reads the script an npm or pnpm shim runs', () => {
    const npm = '@ECHO off\r\n"%_prog%"  "%dp0%\\node_modules\\@github\\copilot\\npm-loader.js" %*\r\n'
    assert.equal(shimScript('C:\\npm\\copilot.cmd', npm), 'C:\\npm\\node_modules\\@github\\copilot\\npm-loader.js')
    const pnpm = '@IF EXIST "%~dp0\\node.exe" (\r\n  "%~dp0\\node.exe"  "%~dp0\\..\\pnpm\\bin\\pnpm.cjs" %*\r\n)'
    assert.equal(shimScript('C:\\p\\pnpm.cmd', pnpm), 'C:\\pnpm\\bin\\pnpm.cjs')
  })

  it('finds nothing in a hand-written .cmd', () => {
    assert.equal(shimScript('C:\\t\\x.cmd', '@echo off\r\nstart chrome %*\r\n'), null)
  })
})

describe('windowsLaunch', () => {
  const task = 'Add tests\n& del /q *'

  it('starts an .exe directly, the arguments as they are', () => {
    const l = windowsLaunch('copilot', ['-p', task], env, { exists: (p) => p === 'C:\\tools\\copilot.exe' })
    assert.deepEqual(l, { file: 'C:\\tools\\copilot.exe', args: ['-p', task], verbatim: false })
  })

  it('runs an npm shim’s script with Node, so no cmd.exe reads the task', () => {
    const shim = 'C:\\tools\\copilot.cmd'
    const script = 'C:\\tools\\node_modules\\@github\\copilot\\index.js'
    const l = windowsLaunch('copilot', ['-p', task], env, {
      exists: (p) => p === shim || p === script,
      read: () => '"%dp0%\\node_modules\\@github\\copilot\\index.js" %*',
      node: 'C:\\node\\node.exe',
    })
    assert.deepEqual(l, { file: 'C:\\node\\node.exe', args: [script, '-p', task], verbatim: false })
  })

  it('never falls back to a bare name, which Windows would try in the working folder', () => {
    const l = windowsLaunch('npm', ['test'], { PATH: 'C:\\tools' }, { exists: () => false, node: 'C:\\node\\node.exe' })
    assert.deepEqual(l, { file: notOnPath('npm', 'C:\\node\\node.exe'), args: ['test'], verbatim: false })
  })

  it('escapes every argument for any other .cmd', () => {
    const l = windowsLaunch('tool', ['a & calc'], env, {
      exists: (p) => p === 'C:\\tools\\tool.cmd',
      read: () => '@echo off',
    })
    assert.equal(l.verbatim, true)
    assert.deepEqual(l.args.slice(0, 3), ['/d', '/s', '/c'])
    assert.ok(!/[^^]&/.test(l.args[3]), l.args[3])
  })
})
