import type { TestClient } from '../utils/client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient } from '../utils/client'
import { DEFAULT_SERVER, expectNuxtHtml, uniqueSuffix } from '../utils/helpers'

describe('dynamic routes', () => {
  let client: TestClient

  beforeAll(async () => { client = await createClient() })
  afterAll(async () => { await client.close() })

  it.each([
    [`/${DEFAULT_SERVER}/public/local`],
    [`/${DEFAULT_SERVER}/explore`],
    [`/${DEFAULT_SERVER}/explore/tags`],
    [`/${DEFAULT_SERVER}/explore/links`],
    [`/${DEFAULT_SERVER}/lists`],
  ])('the optional [[server]] segment renders %s', async (path) => {
    const res = await client.get(path)
    expectNuxtHtml(res)
  })

  it('renders a hashtag page for an arbitrary tag', async () => {
    const tag = `elktest${uniqueSuffix().replace(/\W/g, '')}`
    const res = await client.get(`/${DEFAULT_SERVER}/tags/${tag}`)
    expectNuxtHtml(res)
  })

  it('renders nested settings routes', async () => {
    for (const path of ['/settings/about', '/settings/interface', '/settings/language']) {
      const res = await client.get(path)
      expectNuxtHtml(res)
    }
  })

  it('returns a 404 for unmatched deep paths instead of crashing', async () => {
    const res = await client.get(`/no/such/route/${uniqueSuffix()}`)
    expect(res.status).toBe(404)
  })
})
