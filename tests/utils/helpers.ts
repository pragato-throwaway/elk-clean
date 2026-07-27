import { expect } from 'vitest'

/** Default server Elk falls back to when no account is signed in. */
export const DEFAULT_SERVER = 'm.webtoo.ls'

/** A unique-ish suffix so repeated runs against a real deployment never collide. */
export function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Asserts a response looks like a server-rendered Nuxt HTML document.
 * Kept intentionally generic: we check structure, not exact copy, so the same
 * assertions hold for local builds and real deployments.
 */
export function expectNuxtHtml(res: { status: number, headers: Record<string, any>, text: string }) {
  expect(res.status).toBe(200)
  expect(String(res.headers['content-type'])).toContain('text/html')
  const html = res.text
  expect(typeof html).toBe('string')
  expect(html.length).toBeGreaterThan(500)
  expect(html).toMatch(/<!DOCTYPE html>/i)
  expect(html).toContain('<html')
  expect(html).toContain('</html>')
  // Nuxt always renders its app root and hydration payload
  expect(html).toContain('id="__nuxt"')
  expect(html).toContain('__NUXT__')
  return html
}

/** Extracts asset URLs of a given extension referenced from an HTML document. */
export function extractAssets(html: string, ext: 'css' | 'js'): string[] {
  const re = ext === 'css'
    ? /href="(\/_nuxt\/[^"]+\.css)"/g
    : /(?:src|href)="(\/_nuxt\/[^"]+\.m?js)"/g
  const found = new Set<string>()
  for (const match of html.matchAll(re)) {
    if (match[1])
      found.add(match[1])
  }
  return [...found]
}
