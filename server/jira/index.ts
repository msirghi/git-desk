// Jira Cloud (your-team.atlassian.net): your issues next to your repositories. An issue's key
// in a branch name, a commit or a pull request links them; starting an issue makes its branch;
// opening the pull request and merging it move the issue along. The API token is kept in the
// system's keychain where there is one (storage/secrets.ts), else in ~/.git-desk/jira.json,
// readable by you only; it is only ever sent to your Jira site, or to Atlassian's API address
// for that site when it is a token with scopes, and never after a redirect.
//
// settings.ts: what is saved, and the token; client.ts: the one place requests go out;
// issues.ts: reading and changing issues; links.ts: keys in branches and pull requests;
// work.ts: starting an issue, and what pull requests and merges do; adf.ts: Jira's documents;
// ticket.ts: everything about one ticket in every repository.
export { SCOPES } from './client.ts'
export { commentText, createIssue, jiraIssue, jiraIssues, jiraMe, myJiraIssues, transitionIssue } from './issues.ts'
export { jiraLinks, keyIn } from './links.ts'
export { JiraError, jiraReady, jiraSettings, saveJiraSettings } from './settings.ts'
export { ticketLookup } from './ticket.ts'
export {
  afterPullMerged,
  afterPullOpened,
  branchFor,
  pullTextFor,
  startIssue,
  updateDraft,
  writeTaskFile,
} from './work.ts'
