// Rebuildbody's pain filter: which exercises to leave out for the sore spots a person declared.
//
// Exclusion only, never treatment: the filter removes exercises that load a sore spot and adds
// nothing. The rules are round 1 of the reviewed sheet "Bộ bài tập và bộ lọc bệnh lý" (tab
// "Bộ lọc"), drafted by Claude and not yet checked by an expert; change them there first. Each
// exercise in Rebuildbody's set carries its load tags in the catalogue ("loadTags", EXDB "lt",
// scripts/catalogue/validate.mjs LOAD_TAGS). An exercise outside the set is never offered.
//
// Health data is sensitive (Decree 13/2023/NĐ-CP): it exists only once the person agreed on its
// own screen, stays on the phone, and withdrawing consent deletes it (withdrawHealth).

export type Region =
  | 'neck-shoulder' // Cổ vai gáy
  | 'cervical-disc' // Thoát vị đĩa đệm cổ
  | 'lumbar-disc' // Thoát vị đĩa đệm lưng
  | 'low-back' // Mỏi thắt lưng
  | 'shoulder' // Vai
  | 'knee' // Gối
  | 'wrist' // Cổ tay (ống cổ tay)

export type Severity =
  | 'acute' // Đang đau: only gentle mobility work
  | 'chronic' // Mạn tính, đã ổn định
  | 'healed' // Đã khỏi

export interface RegionRule {
  chronic: readonly string[]
  healed: readonly string[]
  /** Left out at every severity, even among the gentle mobility exercises of a sore day. */
  always: readonly string[]
}

export const REGIONS: readonly Region[] = ['neck-shoulder', 'cervical-disc', 'lumbar-disc', 'low-back', 'shoulder', 'knee', 'wrist']
export const SEVERITIES: readonly Severity[] = ['acute', 'chronic', 'healed']

/** The only exercises kept for a region that hurts today. */
export const GENTLE_TAG = 'low-load-mobility'

export const RULES: Readonly<Record<Region, RegionRule>> = {
  'neck-shoulder': { chronic: ['neck-load'], healed: [], always: [] },
  'cervical-disc': {
    chronic: ['neck-side-bend', 'neck-load', 'axial-spine', 'overhead', 'impact'],
    healed: ['neck-side-bend', 'neck-load', 'axial-spine'],
    always: ['neck-side-bend'],
  },
  'lumbar-disc': {
    chronic: ['flexion-stretch', 'axial-spine', 'loaded-spinal-flexion', 'loaded-rotation', 'loaded-hip-hinge', 'impact'],
    healed: ['flexion-stretch', 'axial-spine', 'loaded-spinal-flexion', 'loaded-rotation'],
    always: ['flexion-stretch'],
  },
  'low-back': { chronic: ['loaded-spinal-flexion', 'loaded-rotation', 'spinal-extension-load'], healed: ['loaded-spinal-flexion'], always: [] },
  shoulder: { chronic: ['overhead'], healed: ['overhead'], always: [] },
  knee: { chronic: ['knee-flexion-load', 'loaded-knee-extension', 'impact'], healed: ['impact'], always: [] },
  wrist: { chronic: ['wrist-load'], healed: [], always: [] },
}

/** Region → severity, only the regions the person declared. */
export type PainProfile = Partial<Record<Region, Severity>>

/** An exercise as the filter sees it: EXDB's id and load tags (absent = not in Rebuildbody's set). */
export interface Tagged { id: string; lt?: readonly string[] }

export interface Exclusion { region: Region; severity: Severity; tags: string[] }

/** Why an exercise is left out for this profile, one entry per region that rules it out; empty =
 *  allowed. A sore region keeps only gentle mobility work without its "always" tags. */
export function exclusions(profile: PainProfile, ex: Tagged): Exclusion[] {
  const lt = ex.lt || []
  const out: Exclusion[] = []
  for (const region of REGIONS) {
    const severity = profile[region]
    if (!severity) continue
    const rule = RULES[region]
    if (severity === 'acute') {
      const tags = lt.filter(t => rule.always.includes(t))
      if (!lt.includes(GENTLE_TAG)) tags.unshift(GENTLE_TAG)
      if (tags.length) out.push({ region, severity, tags })
      continue
    }
    const banned = new Set([...rule[severity], ...rule.always])
    const tags = lt.filter(t => banned.has(t))
    if (tags.length) out.push({ region, severity, tags })
  }
  return out
}

/** In Rebuildbody's set and not ruled out by any declared region. */
export function allowed(profile: PainProfile, ex: Tagged): boolean {
  return Array.isArray(ex.lt) && exclusions(profile, ex).length === 0
}

/** The exercises of the set this profile keeps, in their order. */
export function filterExercises<T extends Tagged>(profile: PainProfile, rows: readonly T[]): T[] {
  return rows.filter(r => allowed(profile, r))
}

// ---- Safety screening (red flags) -------------------------------------------------------------

/** Questions asked before any health profile. A yes to any means: see a doctor before training. */
export const RED_FLAGS = [
  'pregnant', // Đang mang thai
  'heart', // Bệnh tim mạch, huyết áp chưa kiểm soát
  'recent-injury', // Vừa chấn thương hoặc phẫu thuật trong 3 tháng
  'under-treatment', // Đang điều trị một bệnh mà bác sĩ dặn hạn chế vận động
  'nerve-signs', // Tê, yếu tay chân, hoặc đau lan xuống tay, chân
  'warning-signs', // Chóng mặt, khó thở, đau ngực khi gắng sức
] as const
export type RedFlag = typeof RED_FLAGS[number]

export type Screening = Partial<Record<RedFlag, boolean>>

/** 'incomplete' until every question has an answer; 'see-doctor' on any yes. */
export function screeningResult(answers: Screening): 'clear' | 'see-doctor' | 'incomplete' {
  if (RED_FLAGS.some(q => answers[q] === true)) return 'see-doctor'
  return RED_FLAGS.every(q => answers[q] === false) ? 'clear' : 'incomplete'
}

// ---- Consent and the stored health record ------------------------------------------------------

/** Bumped when what the consent screen covers changes: older consent is asked again. */
export const CONSENT_VERSION = 1

export interface HealthRecord {
  consent: { version: number; at: number }
  screening: Screening
  pain: PainProfile
}

/** The record to keep once the person agreed. Nothing is kept without consent. */
export function grantHealth(at: number, screening: Screening = {}, pain: PainProfile = {}): HealthRecord {
  return { consent: { version: CONSENT_VERSION, at }, screening: { ...screening }, pain: cleanProfile(pain) }
}

/** Consent still valid for this version of the screen. */
export function hasConsent(record: HealthRecord | null | undefined): record is HealthRecord {
  return !!record && !!record.consent && record.consent.version === CONSENT_VERSION && record.consent.at > 0
}

/** Withdrawing consent deletes every health answer: nothing is left to keep. */
export function withdrawHealth(): null {
  return null
}

/** The pain profile to filter with: empty without a valid consent. */
export function activeProfile(record: HealthRecord | null | undefined): PainProfile {
  return hasConsent(record) ? cleanProfile(record.pain) : {}
}

/** Known regions and severities only (a backup from a newer build may carry more). */
export function cleanProfile(p: PainProfile | null | undefined): PainProfile {
  const out: PainProfile = {}
  for (const r of REGIONS) {
    const s = p && p[r]
    if (s && SEVERITIES.includes(s)) out[r] = s
  }
  return out
}
