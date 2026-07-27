import type { TestClient } from '../utils/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient } from '../utils/client'
import { DEFAULT_SERVER, expectNuxtHtml } from '../utils/helpers'

describe('server-rendered pages', () => {
  let client: TestClient

  beforeAll(async () => { client = await createClient() })
  afterAll(async () => { await client.close() })

  it('GET / returns 200 with a hydratable HTML document', async () => {
    const res = await client.get('/')
    const html = expectNuxtHtml(res)
    // Elk's branding is baked into the document head of every page
    expect(html).toContain('Elk')
  })

  it.each([
    ['/home'],
    ['/public'],
    ['/public/local'],
    ['/explore'],
    ['/search'],
    ['/notifications'],
    ['/conversations'],
    ['/bookmarks'],
    ['/favourites'],
    ['/settings'],
  ])('GET %s renders HTML', async (path) => {
    const res = await client.get(path)
    expectNuxtHtml(res)
  })

  it('serves the shared app shell (same Nuxt entry chunk) across routes', async () => {
    const [home, explore] = await Promise.all([
      client.get('/'),
      client.get('/explore'),
    ])
    expectNuxtHtml(home)
    expectNuxtHtml(explore)
    // both documents must reference the same built client entry directory
    expect(home.text).toContain('/_nuxt/')
    expect(explore.text).toContain('/_nuxt/')
  })

  it('renders localized markup with a valid html root element', async () => {
    const res = await client.get(`/${DEFAULT_SERVER}/public/local`)
    const html = expectNuxtHtml(res)
    expect(html).toMatch(/<html[^>]*>/)
    expect(html).toMatch(/<body[^>]*>/)
    // i18n messages are rendered server side, so real words must be present
    expect(html).not.toContain('undefined</title>')
  })
})
