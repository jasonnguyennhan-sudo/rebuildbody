// Rebuildbody's exercise set (catalogue "loadTags", scripts/catalogue/validate.mjs LOAD_TAGS): the
// 60 exercises of round 1 of the reviewed sheet, each with the load it puts on a sore spot. The
// pain filter (PR D) reads EXDB's "lt"; these numbers match the sheet's "Tag tải" tab.
import { describe, expect, it } from 'vitest'
import { EXDB } from './exercises-data.js'
import { EXERCISE_NAME_LANGS } from './catalogue-langs.js'
import { LOAD_TAGS } from '../../../scripts/catalogue/validate.mjs'
import viNames from '../exercise-names/vi.js'

const set = EXDB.filter(r => r.lt)
const count = tag => set.filter(r => r.lt.includes(tag)).length

describe('Rebuildbody exercise set', () => {
  it('has the 60 exercises of round 1, each with a Vietnamese name', () => {
    expect(set).toHaveLength(60)
    for (const r of set) expect(viNames[r.id]).toBeTruthy()
    expect(Object.keys(viNames).sort()).toEqual(set.map(r => r.id).sort())
    expect(EXERCISE_NAME_LANGS).toContain('vi')
  })

  it('only uses known load tags, each at most once per exercise', () => {
    for (const r of set) {
      for (const t of r.lt) expect(LOAD_TAGS).toContain(t)
      expect(new Set(r.lt).size).toBe(r.lt.length)
    }
  })

  it('matches the tag counts of the sheet', () => {
    expect(Object.fromEntries(LOAD_TAGS.map(t => [t, count(t)]))).toEqual({
      'axial-spine': 2, 'loaded-spinal-flexion': 3, 'loaded-rotation': 1, 'spinal-extension-load': 1,
      'loaded-hip-hinge': 1, 'neck-load': 1, 'neck-side-bend': 1, overhead: 5, impact: 2,
      'knee-flexion-load': 7, 'loaded-knee-extension': 1, 'wrist-load': 8, 'flexion-stretch': 2,
      'low-load-mobility': 11,
    })
    expect(set.filter(r => !r.lt.length)).toHaveLength(25)
  })

  it('keeps the rest of the catalogue out of the set', () => {
    expect(EXDB.length).toBeGreaterThan(5000)
    expect(EXDB.filter(r => 'lt' in r)).toHaveLength(60)
  })
})
