import type { ChildProcess } from 'node:child_process'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import request from 'supertest'

const __dirname = dirname(fileURLToPath(import.meta.url))
/** Repository root (tests/utils -> tests -> root) */
export const projectRoot = resolve(__dirname, '../..')

const SERVER_ENTRY = resolve(projectRoot, '.output/server/index.mjs')

export interface TestClient {
  post: (path: string) => request.Test
  get: (path: string) => request.Test
  patch: (path: string) => request.Test
  put: (path: string) => request.Test
  delete: (path: string) => request.Test
  close: () => Promise<void>
}

/**
 * Deployed mode: hit a real URL over HTTP.
 */
class RemoteClient implements TestClient {
  constructor(private baseUrl: string) {}
  post(path: string) { return request(this.baseUrl).post(path) }
  get(path: string) { return request(this.baseUrl).get(path) }
  patch(path: string) { return request(this.baseUrl).patch(path) }
  put(path: string) { return request(this.baseUrl).put(path) }
  delete(path: string) { return request(this.baseUrl).delete(path) }
  async close() {}
}

function getFreePort(): Promise<number> {
  return new Promise((res, rej) => {
    const srv = createServer()
    srv.unref()
    srv.on('error', rej)
    srv.listen(0, '127.0.0.1', () => {
      const address = srv.address()
      const port = typeof address === 'object' && address ? address.port : 0
      srv.close(() => res(port))
    })
  })
}

function run(cmd: string, args: string[], label: string): Promise<void> {
  return new Promise((res, rej) => {
    const child = spawn(cmd, args, {
      cwd: projectRoot,
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'production' },
    })
    child.on('error', rej)
    child.on('exit', (code) => {
      if (code === 0)
        res()
      else
        rej(new Error(`${label} failed with exit code ${code}`))
    })
  })
}

/**
 * Local mode: build (once) and boot the Nuxt/Nitro server in a child process
 * on a random free port, with the in-memory storage driver so that no external
 * KV/filesystem service is required.
 */
class LocalClient implements TestClient {
  private proc?: ChildProcess
  private baseUrl = ''

  async init() {
    if (!existsSync(SERVER_ENTRY)) {
      // `nuxt build` needs the generated translation status + build info files.
      await run('node', ['scripts/prepare-translation-status.ts'], 'prepare-translation-status')
      await run('node', ['scripts/prepare.ts'], 'prepare')
      await run(
        process.execPath,
        [resolve(projectRoot, 'node_modules/nuxt/bin/nuxt.mjs'), 'build'],
        'nuxt build',
      )
    }

    if (!existsSync(SERVER_ENTRY))
      throw new Error(`Nuxt server bundle not found at ${SERVER_ENTRY}`)

    const port = await getFreePort()
    this.baseUrl = `http://127.0.0.1:${port}`

    this.proc = spawn(process.execPath, [SERVER_ENTRY], {
      cwd: projectRoot,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(port),
        HOST: '127.0.0.1',
        NITRO_PORT: String(port),
        NITRO_HOST: '127.0.0.1',
        // keep all server-side app registration state in memory
        NUXT_STORAGE_DRIVER: 'memory',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    let log = ''
    this.proc.stdout?.on('data', (d: Buffer) => { log += d.toString() })
    this.proc.stderr?.on('data', (d: Buffer) => { log += d.toString() })

    let exited: string | undefined
    this.proc.on('exit', (code, signal) => {
      exited = `server exited early (code=${code}, signal=${signal})\n${log}`
    })

    await this.waitUntilReady(() => exited)
    console.log(`[test] Local Nuxt server ready at ${this.baseUrl}`)
  }

  private async waitUntilReady(exited: () => string | undefined) {
    const deadline = Date.now() + 120_000
    let lastError = ''
    while (Date.now() < deadline) {
      const earlyExit = exited()
      if (earlyExit)
        throw new Error(earlyExit)

      try {
        const res = await fetch(`${this.baseUrl}/api/list-servers`, {
          signal: AbortSignal.timeout(10_000),
        })
        // any HTTP answer means the Nitro listener is up
        if (res.status > 0)
          return
      }
      catch (err: any) {
        lastError = err?.message ?? String(err)
      }
      await new Promise(r => setTimeout(r, 500))
    }
    throw new Error(`Timed out waiting for local Nuxt server. Last error: ${lastError}`)
  }

  private req(method: 'post' | 'get' | 'patch' | 'put' | 'delete', path: string) {
    if (!this.baseUrl)
      throw new Error('LocalClient not initialised - call init() first')
    return request(this.baseUrl)[method](path)
  }

  post(path: string) { return this.req('post', path) }
  get(path: string) { return this.req('get', path) }
  patch(path: string) { return this.req('patch', path) }
  put(path: string) { return this.req('put', path) }
  delete(path: string) { return this.req('delete', path) }

  async close() {
    const proc = this.proc
    if (!proc || proc.exitCode !== null)
      return
    await new Promise<void>((res) => {
      const done = () => res()
      proc.once('exit', done)
      proc.kill('SIGTERM')
      setTimeout(() => {
        if (proc.exitCode === null)
          proc.kill('SIGKILL')
        done()
      }, 5000)
    })
    this.proc = undefined
  }
}

export async function createClient(): Promise<TestClient> {
  const appUrl = process.env.APP_URL
  if (appUrl) {
    const baseUrl = appUrl.replace(/\/+$/, '')
    console.log(`[test] Running against deployed app: ${baseUrl}`)
    return new RemoteClient(baseUrl)
  }
  console.log('[test] Running locally with in-memory mocks')
  const client = new LocalClient()
  await client.init()
  return client
}
