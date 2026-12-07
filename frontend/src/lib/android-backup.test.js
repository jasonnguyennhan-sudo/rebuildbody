// Rebuildbody keeps everything on the phone: the user's health information (pain areas, screening
// answers) never leaves it, and the privacy policy and the Play data-safety form say so. Android's
// Auto Backup is therefore off in the manifest, and both rule files exclude every domain from the
// cloud backup and from a device-to-device transfer, so a build that turns backup back on by
// mistake still uploads nothing. A user who changes phones moves their data with the export file.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const read = p => readFileSync(new URL('../../android/app/src/main/' + p, import.meta.url), 'utf8')
const manifest = read('AndroidManifest.xml')
const legacy = read('res/xml/backup_rules.xml')
const modern = read('res/xml/data_extraction_rules.xml')
const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external']
const excludesAll = xml => DOMAINS.every(d => new RegExp(`<exclude\\s+domain="${d}"\\s+path="\\."\\s*/>`).test(xml))

describe('Android backup rules', () => {
  it('Auto Backup is off, and the manifest still names both rule files', () => {
    expect(manifest).toMatch(/android:allowBackup="false"/)
    expect(manifest).not.toMatch(/android:allowBackup="true"/)
    expect(manifest).toMatch(/android:fullBackupContent="@xml\/backup_rules"/)
    expect(manifest).toMatch(/android:dataExtractionRules="@xml\/data_extraction_rules"/)
  })

  it('the legacy rules (up to Android 11) exclude every domain', () => {
    expect(legacy).toMatch(/<full-backup-content>[\s\S]*<\/full-backup-content>/)
    expect(excludesAll(legacy)).toBe(true)
    // An <include> would turn the list into an allowlist.
    expect(legacy).not.toMatch(/<include/)
  })

  it('Android 12+ excludes every domain from the cloud backup and from a device transfer', () => {
    const cloud = modern.match(/<cloud-backup>([\s\S]*?)<\/cloud-backup>/)?.[1] || ''
    const transfer = modern.match(/<device-transfer>([\s\S]*?)<\/device-transfer>/)?.[1] || ''
    expect(excludesAll(cloud)).toBe(true)
    expect(excludesAll(transfer)).toBe(true)
    expect(modern).not.toMatch(/<include/)
  })

  it('no comment carries a double dash, which breaks the Android build (v1.3.6)', () => {
    for (const xml of [legacy, modern, manifest]) {
      for (const c of xml.match(/<!--([\s\S]*?)-->/g) || []) expect(c.slice(4, -3)).not.toContain('--')
    }
  })
})

// The backup-folder plugin deletes and writes only the app's own dated copies (#161): the native
// rule has to be the same one lib/mobile.js names them by, or a prune would miss its own files.
describe('BackupFolderPlugin', () => {
  const src = readFileSync(new URL('../../android/app/src/main/java/ch/duartesantos/opengym/BackupFolderPlugin.java', import.meta.url), 'utf8')
  it('names the same backup files as lib/mobile.js, and checks the folder grant before writing or pruning', () => {
    const java = /BACKUP_NAME = Pattern\.compile\("(.+)"\);/.exec(src)[1].replace(/\\\\/g, '\\')
    const js = /const AUTO_BACKUP_NAME = \/(.+)\//.exec(readFileSync(new URL('./mobile.js', import.meta.url), 'utf8'))[1]
    expect('^' + java + '$').toBe(js)
    for (const m of ['write', 'prune']) {
      const body = src.slice(src.indexOf(`public void ${m}(`), src.indexOf('io.execute', src.indexOf(`public void ${m}(`)))
      expect(body, m).toContain('held(tree)')
    }
    expect(src).not.toMatch(/Pattern\.compile\(pattern\)/)
  })
})
