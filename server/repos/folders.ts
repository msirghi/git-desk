// Choosing which folders to scan: the system's own folder picker, and suggestions of
// the usual places people keep code, with how many repositories each holds.
import { execFile } from 'node:child_process'
import { existsSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { countRepos } from './scan.ts'
import { readConfig, rememberPicked } from '../storage/index.ts'

const PROMPT = 'Choose the folder that holds your repositories'

function run(cmd: string, args: string[], env: Record<string, string> = {}): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 10 * 60_000, env: { ...process.env, ...env } }, (err, stdout) => {
      const code = err ? (typeof err.code === 'number' ? err.code : 1) : 0
      resolve({ code, out: stdout.trim() })
    })
  })
}

/** Opens Finder / Explorer / the desktop's picker. Resolves to the chosen path, or null if cancelled. */
export async function pickFolder(): Promise<string | null> {
  const picked = await openPicker(startFolder())
  if (picked) rememberPicked(picked)
  return picked
}

/** Where the picker opens: next to the folder chosen last time, else next to the first added one. */
function startFolder(): string {
  const { lastPicked, roots } = readConfig()
  for (const p of [lastPicked, roots[0]]) {
    if (p && existsSync(dirname(p))) return dirname(p)
  }
  return homedir()
}

async function openPicker(start: string): Promise<string | null> {
  if (process.platform === 'darwin') {
    // `activate` brings the dialog in front of the browser. The path travels as an
    // argument (argv), never inside the script text.
    const { code, out } = await run('osascript', [
      '-e',
      'on run argv',
      '-e',
      'activate',
      '-e',
      `return POSIX path of (choose folder with prompt "${PROMPT}" default location (POSIX file (item 1 of argv)))`,
      '-e',
      'end run',
      start,
    ])
    return code === 0 && out ? out.replace(/\/$/, '') : null
  }
  if (process.platform === 'win32') {
    const script = [
      'Add-Type -AssemblyName System.Windows.Forms',
      '$d = New-Object System.Windows.Forms.FolderBrowserDialog',
      `$d.Description = '${PROMPT}'`,
      '$d.SelectedPath = $env:GIT_DESK_START',
      'if ($d.ShowDialog() -eq "OK") { $d.SelectedPath }',
    ].join('; ')
    const { out } = await run('powershell', ['-NoProfile', '-STA', '-Command', script], { GIT_DESK_START: start })
    return out || null
  }
  const { code, out } = await run('zenity', [
    '--file-selection',
    '--directory',
    `--title=${PROMPT}`,
    `--filename=${start}/`,
  ])
  return code === 0 && out ? out : null
}

const PLACES = [
  'work',
  'Work',
  'projects',
  'Projects',
  'code',
  'Code',
  'dev',
  'Developer',
  'src',
  'repos',
  'git',
  'GitHub',
  'Documents/GitHub',
  'workspace',
  'WebstormProjects',
  'IdeaProjects',
  'PycharmProjects',
  'GolandProjects',
  'source/repos',
]

export interface FolderSuggestion {
  path: string
  repos: number
}

/** The folders being scanned, with how many repositories each holds. */
export function listFolders(): Promise<FolderSuggestion[]> {
  return Promise.all(
    readConfig().roots.map(async (path) => ({ path, repos: existsSync(path) ? await countRepos(path) : 0 })),
  )
}

/** Usual code folders in the home directory that hold repositories and are not added yet. */
export async function suggestFolders(): Promise<FolderSuggestion[]> {
  const home = homedir()
  // Real paths, so ~/Projects and ~/projects (one folder on macOS) count once.
  const real = (p: string) => {
    try {
      return realpathSync.native(p)
    } catch {
      return p
    }
  }
  const added = new Set(readConfig().roots.map(real))
  const seen = new Set<string>()
  const out: FolderSuggestion[] = []
  for (const place of PLACES) {
    const candidate = join(home, place)
    try {
      if (!existsSync(candidate) || !statSync(candidate).isDirectory()) continue
    } catch {
      continue
    }
    const path = real(candidate)
    if (seen.has(path) || added.has(path)) continue
    seen.add(path)
    const repos = await countRepos(path)
    if (repos > 0) out.push({ path, repos })
  }
  return out.sort((a, b) => b.repos - a.repos)
}
