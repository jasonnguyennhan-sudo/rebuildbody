// lib/pain-filter.ts against the reviewed sheet (round 1): for every region and severity, the
// number of the 60 exercises kept is the number in its "Bộ lọc" tab.
import { describe, expect, it } from 'vitest'
import { EXDB } from './exercises-data.js'
import {
  REGIONS, SEVERITIES, RULES, GENTLE_TAG, exclusions, allowed, filterExercises,
  RED_FLAGS, screeningResult, grantHealth, hasConsent, withdrawHealth, activeProfile, cleanProfile, CONSENT_VERSION,
} from './pain-filter.ts'
import { LOAD_TAGS } from '../../../scripts/catalogue/validate.mjs'

const SET = EXDB.filter(r => r.lt)
const kept = profile => filterExercises(profile, SET).length

// Sheet "Bộ lọc", columns C (chronic), E (healed), I (acute).
const SHEET = {
  'neck-shoulder': { chronic: 59, healed: 60, acute: 11 },
  'cervical-disc': { chronic: 51, healed: 56, acute: 10 },
  'lumbar-disc': { chronic: 50, healed: 53, acute: 9 },
  'low-back': { chronic: 56, healed: 57, acute: 11 },
  shoulder: { chronic: 55, healed: 55, acute: 11 },
  knee: { chronic: 50, healed: 58, acute: 11 },
  wrist: { chronic: 52, healed: 60, acute: 11 },
}

describe('pain filter, against the sheet', () => {
  it('has a rule for every region, with known tags only', () => {
    expect(Object.keys(RULES).sort()).toEqual([...REGIONS].sort())
    for (const r of REGIONS) for (const k of ['chronic', 'healed', 'always']) {
      for (const t of RULES[r][k]) expect(LOAD_TAGS).toContain(t)
    }
    expect(LOAD_TAGS).toContain(GENTLE_TAG)
  })

  for (const region of Object.keys(SHEET)) {
    for (const severity of SEVERITIES) {
      it(`${region}, ${severity}: keeps ${SHEET[region][severity]} of 60`, () => {
        expect(kept({ [region]: severity })).toBe(SHEET[region][severity])
      })
    }
  }

  it('keeps all 60 with no profile, and nothing outside the set', () => {
    expect(kept({})).toBe(60)
    const outside = EXDB.find(r => !r.lt)
    expect(allowed({}, outside)).toBe(false)
  })

  it('a sore day keeps gentle mobility work only', () => {
    for (const region of REGIONS) {
      for (const r of filterExercises({ [region]: 'acute' }, SET)) expect(r.lt).toContain(GENTLE_TAG)
    }
  })

  it('several regions add up: an exercise goes when any region rules it out', () => {
    const both = filterExercises({ knee: 'chronic', wrist: 'chronic' }, SET)
    const knee = filterExercises({ knee: 'chronic' }, SET)
    const wrist = filterExercises({ wrist: 'chronic' }, SET)
    expect(both.every(r => knee.includes(r) && wrist.includes(r))).toBe(true)
    expect(both.length).toBe(SET.filter(r => knee.includes(r) && wrist.includes(r)).length)
  })

  it('says why: the region, its severity and the tags that ruled it out', () => {
    const crunch = SET.find(r => r.id === '0274') // Gập bụng: loaded-spinal-flexion, neck-load
    expect(exclusions({ 'neck-shoulder': 'chronic', 'low-back': 'healed' }, crunch)).toEqual([
      { region: 'neck-shoulder', severity: 'chronic', tags: ['neck-load'] },
      { region: 'low-back', severity: 'healed', tags: ['loaded-spinal-flexion'] },
    ])
    const childPose = SET.find(r => r.id === '0945') // low-load-mobility, flexion-stretch
    expect(exclusions({ 'lumbar-disc': 'acute' }, childPose)).toEqual([
      { region: 'lumbar-disc', severity: 'acute', tags: ['flexion-stretch'] },
    ])
    const squat = SET.find(r => r.id === '1197')
    expect(exclusions({ knee: 'acute' }, squat)).toEqual([
      { region: 'knee', severity: 'acute', tags: [GENTLE_TAG] },
    ])
  })
})

describe('safety screening', () => {
  const all = v => Object.fromEntries(RED_FLAGS.map(q => [q, v]))

  it('is clear only when every question is answered no', () => {
    expect(screeningResult(all(false))).toBe('clear')
    expect(screeningResult({})).toBe('incomplete')
    expect(screeningResult({ ...all(false), heart: undefined })).toBe('incomplete')
  })

  it('any yes means see a doctor first, even with questions left', () => {
    for (const q of RED_FLAGS) expect(screeningResult({ [q]: true })).toBe('see-doctor')
  })
})

describe('consent', () => {
  it('nothing counts without consent', () => {
    expect(hasConsent(null)).toBe(false)
    expect(activeProfile(null)).toEqual({})
    expect(activeProfile({ consent: { version: CONSENT_VERSION, at: 0 }, screening: {}, pain: { knee: 'chronic' } })).toEqual({})
  })

  it('an older consent is asked again', () => {
    const old = { consent: { version: CONSENT_VERSION - 1, at: 1 }, screening: {}, pain: { knee: 'chronic' } }
    expect(hasConsent(old)).toBe(false)
    expect(activeProfile(old)).toEqual({})
  })

  it('granted, the profile filters; withdrawn, nothing is left', () => {
    const rec = grantHealth(1765000000000, {}, { knee: 'chronic' })
    expect(hasConsent(rec)).toBe(true)
    expect(activeProfile(rec)).toEqual({ knee: 'chronic' })
    expect(withdrawHealth()).toBeNull()
  })

  it('keeps known regions and severities only', () => {
    expect(cleanProfile({ knee: 'chronic', hip: 'chronic', wrist: 'sometimes' })).toEqual({ knee: 'chronic' })
    expect(cleanProfile(undefined)).toEqual({})
  })
})
