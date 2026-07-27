import type { TestClient } from '../utils/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient } from '../utils/client'
import { uniqueSuffix } from '../utils/helpers'

describe('server API routes', () => {
  let client: TestClient

  beforeAll(async () => { client = await createClient() })
  afterAll(async () => { await client.close() })

  it('GET /api/list-servers returns a JSON array of known servers', async () => {
    const res = await client.get('/api/list-servers')
    expect(res.status).toBe(200)
    expect(String(res.headers['content-type'])).toContain('application/json')
    expect(Array.isArray(res.body)).toBe(true)
    for (const server of res.body)
      expect(typeof server).toBe('string')
  })

  it('POST /api/:server/login rejects a server the app is not registered with', async () => {
    const server = `unregistered-${uniqueSuffix()}.invalid`
    const res = await client
      .post(`/api/${server}/login`)
      .send({ origin: 'http://127.0.0.1', force_login: false, lang: 'en-US' })

    // 4xx: never a 5xx crash, never a redirect URL for an unknown instance
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
  })

  it('GET /api/:server/oauth/:origin refuses to issue tokens without a code', async () => {
    const server = `unregistered-${uniqueSuffix()}.invalid`
    const origin = encodeURIComponent('http://127.0.0.1')
    const res = await client.get(`/api/${server}/oauth/${origin}`)

    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
    expect(res.text).not.toContain('access_token')
  })

  it('GET /api/:server/clear refuses to clear app data without the admin key', async () => {
    const res = await client.get(`/api/example-${uniqueSuffix()}.invalid/clear?key=definitely-wrong`)
    expect(res.status).toBeLessThan(500)
    // handler answers 200 with a status flag rather than throwing
    if (res.status === 200) {
      expect(res.body).toHaveProperty('status', false)
      expect(typeof res.body.error).toBe('string')
    }
  })

  it('returns 404 JSON for unknown API endpoints', async () => {
    const res = await client.get(`/api/does-not-exist-${uniqueSuffix()}`)
    expect(res.status).toBe(404)
  })
})
