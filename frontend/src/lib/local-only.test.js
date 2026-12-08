// Rebuildbody runs on the phone alone (lib/local-only.ts): every build is offline, whatever the
// shell says it is, and the build for Google Play is the one Android keeps off the internet.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'

const h = vi.hoisted(() => ({ mobile: '1', platform: 'android', answer: { channel: 'play' } }))

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => h.platform },
  registerPlugin: () => new Proxy({}, {
    get: (_, prop) => prop === 'then' ? undefined : async () => h.answer,
  }),
}))

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_MOBILE', h.mobile)
})
afterEach(async () => {
  vi.unstubAllEnvs()
  h.mobile = '1'; h.platform = 'android'; h.answer = { channel: 'play' }
  ;(await import('./build-caps.js')).setOfflineBuild(false)
})

describe('Rebuildbody is local-only', () => {
  it('is a constant, not a setting', async () => {
    const { LOCAL_ONLY } = await import('./local-only.ts')
    expect(LOCAL_ONLY).toBe(true)
  })

  for (const channel of ['sideload', 'play', 'fdroid', 'offline']) {
    it(`the ${channel} build has no network features`, async () => {
      h.answer = { channel }
      const { initBuildCaps } = await import('./channel.js')
      const caps = await import('./build-caps.js')
      const { isOn } = await import('./modules.js')
      expect(await initBuildCaps()).toBe(true)
      expect(caps.offlineBuild()).toBe(true)
      expect(caps.networkBuilt()).toBe(false)
      for (const id of caps.OFFLINE_OFF_MODULES) expect(isOn({ modules: { [id]: true } }, id)).toBe(false)
    })
  }

  it('never checks GitHub for an update', async () => {
    h.answer = { channel: 'sideload' }
    const { initBuildCaps, selfUpdates } = await import('./channel.js')
    await initBuildCaps()
    expect(await selfUpdates()).toBe(false)
    const fetch = vi.fn(async () => { throw new Error('asked the network') })
    vi.stubGlobal('fetch', fetch)
    const { checkForUpdate } = await import('./update.js')
    expect((await checkForUpdate()).hasUpdate).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('the iPhone app too', async () => {
    h.platform = 'ios'
    const { initBuildCaps } = await import('./channel.js')
    const caps = await import('./build-caps.js')
    expect(await initBuildCaps()).toBe(true)
    expect(caps.offlineBuild()).toBe(true)
  })

  it('the browser too, before the first await', async () => {
    h.mobile = ''
    vi.stubEnv('VITE_MOBILE', '')
    const { initBuildCaps } = await import('./channel.js')
    const caps = await import('./build-caps.js')
    const p = initBuildCaps()
    expect(caps.offlineBuild()).toBe(true)
    expect(await p).toBe(true)
  })

  it('the offline flavour is the default, keeps the app id and drops INTERNET', () => {
    const app = new URL('../../android/app/', import.meta.url)
    const gradle = readFileSync(new URL('build.gradle', app), 'utf8')
    const flavour = gradle.match(/\n {8}offline \{([\s\S]*?)\n {8}\}/)?.[1] || ''
    expect(flavour).toMatch(/isDefault = true/)
    expect(flavour).not.toMatch(/applicationIdSuffix/)
    expect(gradle.match(/isDefault = true/g)).toHaveLength(1)
    expect(gradle).toContain('applicationId "cloud.jasonnguyen.rebuildbody"')
    const manifest = readFileSync(new URL('src/offline/AndroidManifest.xml', app), 'utf8')
    expect(manifest).toMatch(/android\.permission\.INTERNET" tools:node="remove"/)
    expect(manifest).toMatch(/android\.permission\.ACCESS_NETWORK_STATE" tools:node="remove"/)
    const strings = readFileSync(new URL('src/offline/res/values/strings.xml', app), 'utf8')
    expect(strings).toContain('<string name="app_name">Rebuildbody</string>')
  })
})
