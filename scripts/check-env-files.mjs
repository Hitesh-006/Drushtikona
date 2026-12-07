#!/usr/bin/env node
// Fails if a file with keys is tracked by git. Only .env.example (with no real values) may be committed.
// Runs in `npm run check` and in CI, so a key added through the GitHub website is caught on the next push.
import { execFileSync } from 'node:child_process'

/** Files that must never be committed: .env, .env.local, .env.production, ... (anywhere in the repository). */
export function forbidden(paths) {
  return paths.filter((path) => {
    const name = path.split('/').pop()
    return /^\.env(\..+)?$/.test(name) && name !== '.env.example'
  })
}

if (process.argv[1]?.endsWith('check-env-files.mjs')) {
  let tracked
  try {
    tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean)
  } catch {
    console.log('Not a git checkout; env-file check skipped.')
    process.exit(0)
  }
  const bad = forbidden(tracked)
  if (bad.length) {
    console.error(`These files hold keys and must not be in git: ${bad.join(', ')}`)
    console.error('Remove them with:  git rm --cached <file>   then commit. Keep the file on your computer only.')
    process.exit(1)
  }
  console.log('No env files tracked by git.')
}
