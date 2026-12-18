// Parsers of git's output in server/git/git.ts.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  fingerprint,
  git,
  gitRun,
  gitSync,
  parseDiff,
  parseLog,
  parseStatus,
  withGitConfig,
} from '../server/git/git.ts'

/** `git status --porcelain=v2 --branch -z` joins its entries with NUL. */
const status = (...entries: string[]) => entries.join('\0') + '\0'

describe('parseStatus', () => {
  it('reads the branch, its upstream and how far apart they are', () => {
    const s = parseStatus(
      status(
        '# branch.oid 0123456789abcdef0123456789abcdef01234567',
        '# branch.head main',
        '# branch.upstream origin/main',
        '# branch.ab +2 -1',
        '1 .M N... 100644 100644 100644 aaa bbb src/app.ts',
        '? notes.txt',
      ),
    )
    assert.deepEqual(s, {
      branch: 'main',
      detached: false,
      upstream: 'origin/main',
      ahead: 2,
      behind: 1,
      changed: 2,
    })
  })

  it('has no upstream and nothing ahead or behind for a local branch', () => {
    const s = parseStatus(status('# branch.oid 0123456789abcdef0123456789abcdef01234567', '# branch.head feature'))
    assert.equal(s.upstream, null)
    assert.equal(s.ahead, 0)
    assert.equal(s.behind, 0)
    assert.equal(s.changed, 0)
  })

  it('shows a short hash for a detached HEAD', () => {
    const s = parseStatus(status('# branch.oid 0123456789abcdef0123456789abcdef01234567', '# branch.head (detached)'))
    assert.equal(s.detached, true)
    assert.equal(s.branch, '0123456')
  })

  it('counts a rename once and skips its old path', () => {
    // The old path is its own NUL-separated field; one that looks like an entry must not be counted.
    const s = parseStatus(
      status('# branch.head main', '2 R. N... 100644 100644 100644 aaa bbb R100 new name.ts', '1 old.ts'),
    )
    assert.equal(s.changed, 1)
  })

  it('counts unmerged files', () => {
    const s = parseStatus(status('# branch.head main', 'u UU N... 100644 100644 100644 100644 a b c conflict.ts'))
    assert.equal(s.changed, 1)
  })
})

describe('parseDiff', () => {
  const modified = [
    'diff --git a/src/app.ts b/src/app.ts',
    'index 1111111..2222222 100644',
    '--- a/src/app.ts',
    '+++ b/src/app.ts',
    '@@ -10,3 +10,3 @@ function main() {',
    ' const a = 1',
    '-const b = 2',
    '+const b = 3',
    ' const c = 4',
    '\\ No newline at end of file',
    '',
  ].join('\n')

  it('reads a modified file, its counts and line numbers', () => {
    const [f] = parseDiff(modified)
    assert.equal(f.path, 'src/app.ts')
    assert.equal(f.status, 'modified')
    assert.equal(f.additions, 1)
    assert.equal(f.deletions, 1)
    assert.equal(f.binary, false)
    assert.equal(f.truncated, false)
    assert.equal(f.reviewed, false)
    assert.equal(f.hunks.length, 1)
    assert.equal(f.hunks[0].header, '@@ -10,3 +10,3 @@ function main() {')
    assert.deepEqual(f.hunks[0].lines, [
      { type: 'ctx', oldNo: 10, newNo: 10, text: 'const a = 1' },
      { type: 'del', oldNo: 11, text: 'const b = 2' },
      { type: 'add', newNo: 11, text: 'const b = 3' },
      { type: 'ctx', oldNo: 12, newNo: 12, text: 'const c = 4' },
    ])
  })

  it('splits several files and keeps their order', () => {
    const added = [
      'diff --git a/new.ts b/new.ts',
      'new file mode 100644',
      '--- /dev/null',
      '+++ b/new.ts',
      '@@ -0,0 +1 @@',
      '+x',
      '',
    ].join('\n')
    const deleted = [
      'diff --git a/old.ts b/old.ts',
      'deleted file mode 100644',
      '--- a/old.ts',
      '+++ /dev/null',
      '@@ -1 +0,0 @@',
      '-y',
      '',
    ].join('\n')
    const files = parseDiff(modified + added + deleted)
    assert.deepEqual(
      files.map((f) => [f.path, f.status, f.additions, f.deletions]),
      [
        ['src/app.ts', 'modified', 1, 1],
        ['new.ts', 'added', 1, 0],
        ['old.ts', 'deleted', 0, 1],
      ],
    )
  })

  it('reads a rename with its old path', () => {
    const [f] = parseDiff(
      ['diff --git a/a.ts b/b.ts', 'similarity index 100%', 'rename from a.ts', 'rename to b.ts', ''].join('\n'),
    )
    assert.equal(f.status, 'renamed')
    assert.equal(f.path, 'b.ts')
    assert.equal(f.oldPath, 'a.ts')
    assert.equal(f.hunks.length, 0)
  })

  it('marks a binary file and gives it no hunks', () => {
    const [f] = parseDiff(
      [
        'diff --git a/logo.png b/logo.png',
        'index 1..2 100644',
        'Binary files a/logo.png and b/logo.png differ',
        '',
      ].join('\n'),
    )
    assert.equal(f.binary, true)
    assert.equal(f.path, 'logo.png')
    assert.deepEqual(f.hunks, [])
  })

  it('keeps a path with spaces', () => {
    const [f] = parseDiff(
      [
        'diff --git a/my file.ts b/my file.ts',
        '--- a/my file.ts',
        '+++ b/my file.ts',
        '@@ -1 +1 @@',
        '-a',
        '+b',
        '',
      ].join('\n'),
    )
    assert.equal(f.path, 'my file.ts')
  })

  it('stops keeping lines after 2000, but still counts them all', () => {
    const lines = Array.from({ length: 2500 }, (_, i) => `+line ${i}`)
    const [f] = parseDiff(
      ['diff --git a/big.txt b/big.txt', '+++ b/big.txt', '@@ -0,0 +1,2500 @@', ...lines, ''].join('\n'),
    )
    assert.equal(f.truncated, true)
    assert.equal(f.additions, 2500)
    assert.equal(f.hunks[0].lines.length, 2000)
  })

  it('gives the same file the same key, and a changed one a new key', () => {
    assert.equal(parseDiff(modified)[0].key, parseDiff(modified)[0].key)
    assert.notEqual(parseDiff(modified)[0].key, parseDiff(modified.replace('const b = 3', 'const b = 5'))[0].key)
  })

  it('returns nothing for an empty diff', () => {
    assert.deepEqual(parseDiff(''), [])
  })
})

describe('parseLog', () => {
  const F = '\x1f'
  const R = '\x1e'
  const record = (...fields: string[]) => fields.join(F) + R + '\n'

  it('reads commits, their parents and refs', () => {
    const out =
      record(
        'a'.repeat(40),
        'feat: one, two',
        'Ann',
        '2026-12-01T10:00:00+00:00',
        'HEAD -> main, origin/main, origin/HEAD, tag: v1.0',
        'b'.repeat(40),
      ) + record('b'.repeat(40), 'init', 'Bob', '2026-11-30T09:00:00+00:00', '', '')
    const [first, root] = parseLog(out)
    assert.deepEqual(first, {
      hash: 'a'.repeat(40),
      parents: ['b'.repeat(40)],
      message: 'feat: one, two',
      author: 'Ann',
      date: '2026-12-01T10:00:00+00:00',
      refs: ['HEAD', 'main', 'origin/main', 'v1.0'],
    })
    assert.deepEqual(root.parents, [])
    assert.deepEqual(root.refs, [])
  })

  it('reads both parents of a merge', () => {
    const [m] = parseLog(
      record('m'.repeat(40), 'Merge', 'Ann', '2026-12-01T10:00:00Z', '', `${'a'.repeat(40)} ${'b'.repeat(40)}`),
    )
    assert.deepEqual(m.parents, ['a'.repeat(40), 'b'.repeat(40)])
  })

  it('returns nothing for empty output', () => {
    assert.deepEqual(parseLog(''), [])
    assert.deepEqual(parseLog('\n'), [])
  })
})

describe('fingerprint', () => {
  it('is 16 hex characters and stable', () => {
    assert.match(fingerprint('hello'), /^[0-9a-f]{16}$/)
    assert.equal(fingerprint('hello'), fingerprint('hello'))
    assert.notEqual(fingerprint('hello'), fingerprint('hello!'))
  })
})

describe('withGitConfig', () => {
  it('adds settings after the ones already in the environment', () => {
    const env = withGitConfig({ GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'a.b', GIT_CONFIG_VALUE_0: '1' }, [
      ['core.fsmonitor', 'false'],
    ])
    assert.equal(env.GIT_CONFIG_COUNT, '2')
    assert.equal(env.GIT_CONFIG_KEY_0, 'a.b')
    assert.equal(env.GIT_CONFIG_KEY_1, 'core.fsmonitor')
    assert.equal(env.GIT_CONFIG_VALUE_1, 'false')
  })

  it('keeps a repository’s fsmonitor program from running', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'reef-fsmonitor-'))
    const marker = join(dir, 'ran')
    await git(dir, ['init', '-q'])
    await git(dir, ['config', 'core.fsmonitor', `touch ${marker} #`])
    await git(dir, ['status', '--porcelain'])
    assert.equal(existsSync(marker), false)
    rmSync(dir, { recursive: true, force: true })
  })

  it('keeps it from running through gitRun and gitSync too', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'reef-fsmonitor-'))
    const marker = join(dir, 'ran')
    await git(dir, ['init', '-q'])
    await git(dir, ['config', 'core.fsmonitor', `touch ${marker} #`])
    assert.equal((await gitRun(dir, ['status', '--porcelain'])).code, 0)
    assert.notEqual(gitSync(dir, ['status', '--porcelain']), null)
    assert.equal(existsSync(marker), false)
    rmSync(dir, { recursive: true, force: true })
  })
})

describe('gitRun', () => {
  it('answers with the exit code instead of failing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'reef-gitrun-'))
    await git(dir, ['init', '-q'])
    const r = await gitRun(dir, ['grep', '-e', 'nothing-here'])
    assert.equal(r.code, 1)
    assert.equal(r.stdout, '')
    rmSync(dir, { recursive: true, force: true })
  })
})

describe('starting git', () => {
  it('happens in server/git/git.ts only, so every call gets its program and environment', () => {
    const dir = join(import.meta.dirname, '..', 'server')
    const files = readdirSync(dir, { recursive: true }) as string[]
    const offenders = files
      .filter((f) => f.endsWith('.ts') && f !== join('git', 'git.ts'))
      .filter((f) =>
        /\b(execFile|execFileSync|spawn|spawnSync)\(\s*(['"`]git['"`]|gitProgram\(\))/.test(
          readFileSync(join(dir, f), 'utf8'),
        ),
      )
    assert.deepEqual(offenders, [])
  })
})
