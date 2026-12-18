// What a release's notes say: only what changed for the person using Reef. The `feat:` and `fix:`
// commits, each as its subject without the prefix and the first paragraph of its description;
// later paragraphs, and refactors, docs, tests, chores and merges, are for developers.

/** Commits as `git log --format=%s%x1f%b%x1e` prints them. */
export function parseLog(out) {
  return out
    .split('\x1e')
    .map((entry) => {
      const [subject = '', body = ''] = entry.trim().split('\x1f')
      return { subject: subject.trim(), body: body.trim() }
    })
    .filter((c) => c.subject)
}

const USER_FACING = /^(feat|fix)(\([^)]*\))?!?:\s*(.+)$/

/** The notes' list of changes, or null when no commit changed anything a user sees. */
export function changesOf(commits) {
  const items = commits.flatMap(({ subject, body }) => {
    const m = USER_FACING.exec(subject)
    if (!m) return []
    const title = m[3].charAt(0).toUpperCase() + m[3].slice(1)
    const first = (body.split(/\n\s*\n/)[0] ?? '')
      .split('\n')
      .filter((l) => !/^\s*Co-Authored-By:/i.test(l))
      .join('\n')
      .trim()
    return [first ? `- **${title}**\n\n${first.replace(/^(?=.)/gm, '  ')}\n` : `- ${title}`]
  })
  return items.length ? items.join('\n') : null
}

export function releaseNotes(commits) {
  return [
    changesOf(commits) ?? '- Improvements under the hood',
    '',
    'Update: `reef update`, or the Update button in the app.',
    'First install: `curl -fsSL https://raw.githubusercontent.com/msirghi/reef/main/install.sh | sh`',
  ].join('\n')
}
