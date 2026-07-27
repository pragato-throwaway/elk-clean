import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import process from 'node:process'

import { projectRoot } from '../utils/client'

const SERVER_ENTRY = `${projectRoot}/.output/server/index.mjs`

function run(cmd: string, args: string[], label: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: projectRoot,
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'production' },
    })
    child.on('error', reject)
    child.on('exit', code => code === 0
      ? resolve()
      : reject(new Error(`${label} failed with exit code ${code}`)))
  })
}

/**
 * Builds the Nuxt production bundle once before the e2e suite runs, so that the
 * per-file LocalClient instances only have to boot the already-built server.
 * Skipped entirely when testing a deployed app via APP_URL.
 */
export async function setup() {
  if (process.env.APP_URL)
    return

  if (existsSync(SERVER_ENTRY)) {
    console.log('[test] Reusing existing Nuxt production build (.output)')
    return
  }

  console.log('[test] Building Nuxt production bundle for the test suite...')
  await run('node', ['scripts/prepare-translation-status.ts'], 'prepare-translation-status')
  await run('node', ['scripts/prepare.ts'], 'prepare')
  await run(
    process.execPath,
    [`${projectRoot}/node_modules/nuxt/bin/nuxt.mjs`, 'build'],
    'nuxt build',
  )
}
