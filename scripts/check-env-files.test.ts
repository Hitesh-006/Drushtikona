import { describe, expect, it } from 'vitest'
import { forbidden } from './check-env-files.mjs'

describe('env files in git', () => {
  it('flags every .env file except the example, in any folder', () => {
    expect(
      forbidden(['.env.example', '.env.local', '.env', 'apps/web/.env.production', 'src/env.ts', 'docs/.env.example', 'README.md', '.envrc']),
    ).toEqual(['.env.local', '.env', 'apps/web/.env.production'])
  })
})
