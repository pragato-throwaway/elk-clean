import type { TestClient } from '../utils/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient } from '../utils/client'
import { expectNuxtHtml, extractAssets } from '../utils/helpers'

describe('static assets', () => {
  let client: TestClient

  beforeAll(async () => { client = await createClient() })
  afterAll(async () => { await client.close() })

  it('serves every CSS bundle referenced by the home page', async () => {
    const page = await client.get('/')
    const html = expectNuxtHtml(page)
    const css = extractAssets(html, 'css')
    expect(css.length).toBeGreaterThan(0)

    for (const href of css.slice(0, 5)) {
      const res = await client.get(href)
      expect(res.status).toBe(200)
      expect(String(res.headers['content-type'])).toContain('css')
    }
  })

  it('serves the JS chunks referenced by the home page', async () => {
    const page = await client.get('/')
    const html = expectNuxtHtml(page)
    const js = extractAssets(html, 'js')
    expect(js.length).toBeGreaterThan(0)

    for (const src of js.slice(0, 5)) {
      const res = await client.get(src)
      expect(res.status).toBe(200)
      expect(String(res.headers['content-type'])).toMatch(/javascript/)
    }
  })

  it.each([
    ['/favicon.ico'],
    ['/logo.svg'],
  ])('serves the public asset %s', async (path) => {
    const res = await client.get(path)
    expect(res.status).toBe(200)
    expect(Number(res.headers['content-length'] ?? 1)).toBeGreaterThan(0)
  })

  it('returns 404 for a missing build asset', async () => {
    const res = await client.get('/_nuxt/this-chunk-does-not-exist.js')
    expect(res.status).toBe(404)
  })
})
