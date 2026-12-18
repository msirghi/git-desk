// Jira: the settings, issues, and what links them to branches and pull requests.

/** Where an issue moves when you start it, open its pull request, merge it. Empty: it stays. */
export interface JiraMoves {
  start: string
  pull: string
  merge: string
}

export interface JiraSettings {
  /** https://your-team.atlassian.net */
  site: string
  email: string
  /** A token is saved (never sent back to the page). */
  hasToken: boolean
  /** Where it is kept: the system's keychain, or Reef's own file. */
  tokenIn: 'keychain' | 'secret-service' | 'file' | null
  /** A token with scopes (Jira only), used through Atlassian's API address. */
  scoped: boolean
  moves: JiraMoves
  /** New branch names: {key} and {slug} (the summary, in-words-like-this). */
  branchFormat: string
  /** Put the issue key in front of commit messages on its branch. */
  commitKey: boolean
  /** Project keys seen so far: "PROJ-123" in a branch name counts only for these. */
  projects: string[]
}

export interface JiraStatus {
  name: string
  /** new | indeterminate | done */
  category: 'new' | 'indeterminate' | 'done'
}

export interface JiraIssue {
  key: string
  summary: string
  status: JiraStatus
  type: string
  priority: string | null
  assignee: string | null
  updated: string
  url: string
}

export interface JiraIssueDetail extends JiraIssue {
  /** Description as HTML, as Jira renders it. */
  html: string
  /** The issue as Markdown, ready for an agent: summary, link, description. */
  text: string
  labels: string[]
  parent: { key: string; summary: string } | null
  transitions: { id: string; name: string; to: string }[]
  subtasks: JiraRef[]
  /** Linked issues: "blocks", "is blocked by", "relates to"… */
  related: { relation: string; issue: JiraRef }[]
}

/** Another issue, as a subtask or a link shows it. */
export interface JiraRef {
  key: string
  summary: string
  status: JiraStatus
  type: string
}

/** Where an issue's work is: branches with its key, pull requests mentioning it. */
export interface JiraLinks {
  branches: { repoId: string; repoName: string; branch: string; current: boolean }[]
  pulls: { host: string; repo: string; number: number; title: string; draft: boolean; mine: boolean }[]
}

export interface JiraStarted {
  branch: string
  repoId: string
  /** The worktree's folder, when the task got its own. */
  folder?: string
  /** What happened in Jira ("Moved to In Progress", or why not). */
  jira: string
}

/** Everything about one ticket (PROJ-123) in one repository. */
export interface TicketRepo {
  repoId: string
  repoName: string
  /** The branch checked out now. */
  current: string
  branches: { name: string; remote: boolean; date: string }[]
  commits: { hash: string; subject: string; author: string; date: string }[]
  pulls: {
    host: string
    repo: string
    number: number
    title: string
    state: string
    draft: boolean
    headRef: string
    url: string
  }[]
  /** GitHub could not be asked (gh missing or signed out). */
  pullsError?: string
}

export interface TicketResult {
  key: string
  repos: TicketRepo[]
}
