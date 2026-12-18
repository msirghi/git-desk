import type { BranchTest, FileChange, RepoSummary } from '../../shared/types/index.ts'

export function repoFixture(id = 'reef'): RepoSummary {
  return {
    id,
    name: id,
    path: '/tmp/' + id,
    branch: 'main',
    detached: false,
    base: 'main',
    upstream: null,
    ahead: 0,
    behind: 0,
    changed: 0,
    toReview: 0,
    lastFetched: null,
    added: 0,
    removed: 0,
    remote: 'example/' + id,
  }
}

export function fileFixture(path: string, reviewed = false): FileChange {
  return {
    path,
    reviewed,
    key: path,
    status: 'modified',
    additions: 1,
    deletions: 0,
    hunks: [{ header: '@@ -1 +1 @@', lines: [{ type: 'add', newNo: 1, text: 'new line' }] }],
    binary: false,
    truncated: false,
  }
}

export function planFixture(scope: BranchTest['scope'], url = 'http://localhost:3000'): BranchTest {
  return {
    scope,
    url,
    branch: 'work',
    base: 'main',
    mergeBase: null,
    files: [],
    commits: [],
    ticket: null,
    browser: 'profile',
    screens: 'desktop',
    notes: '',
    start: '',
    rounds: 0,
    envs: [],
    scripts: [],
    lastFailed: null,
    prompt: 'Test the app running at ' + url + '.',
  }
}
