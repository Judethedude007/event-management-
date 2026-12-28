export type EventType = 'wedding' | 'reception' | 'conference'
export type SeatingStyle = 'theater' | 'round' | 'dining' | 'mixed'

export interface PlanRequest {
  guests: number
  event: EventType
  style: SeatingStyle
  sittings: number
  food: number
}

export const PLAN_LIMITS = { guests: 5000, sittings: 10, food: 6 }

export const EVENT_NAMES: [EventType, string][] = [
  ['wedding', 'Wedding'],
  ['reception', 'Reception'],
  ['conference', 'Conference'],
]
export const STYLE_NAMES: [SeatingStyle, string][] = [
  ['theater', 'Theatre rows'],
  ['round', 'Round tables'],
  ['dining', 'Dining rows'],
  ['mixed', 'Mixed'],
]

/** Only long tables are cleared and filled again; other seats are used once. */
export const usesSittings = (style: SeatingStyle) => style === 'dining' || style === 'mixed'

const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const NUMBER = `(\\d[\\d,]*|${WORDS.join('|')}|no)`
const toNumber = (text: string) =>
  text === 'no' ? 0 : WORDS.includes(text) ? WORDS.indexOf(text) + 1 : Number(text.replaceAll(',', ''))

/** Picks what it can out of a sentence such as "600 guests, wedding, dining rows, 2 sittings". */
export function readRequest(sentence: string): Partial<PlanRequest> {
  let text = sentence.toLowerCase().replaceAll('-', ' ')
  const found: Partial<PlanRequest> = {}
  /** Numbers are taken out once used, so "2 sittings" is not also read as 2 guests. */
  const take = (pattern: string) => {
    const match = new RegExp(`\\b${NUMBER}\\s+(?:${pattern})\\b`).exec(text)
    if (!match) return undefined
    text = text.replace(match[0], ' ')
    return toNumber(match[1])
  }
  const within = (n: number | undefined, low: number, high: number) =>
    n === undefined ? undefined : Math.min(high, Math.max(low, n))

  const sittings = within(take('sittings?|shifts?|batch(?:es)?|food rounds?|rounds(?: of (?:food|dining|serving))?|round of (?:food|dining|serving)'), 1, PLAN_LIMITS.sittings)
  const food = within(take('(?:food|buffet)(?: (?:sections?|counters?|stations?|stalls?|tables?))?|buffets|counters?'), 0, PLAN_LIMITS.food)
  const named = take('guests?|people|persons?|pax|attendees|delegates|visitors|seats?')
  const alone = /\b\d[\d,]*\b(?!\s*(?:ft|feet|x|×|by)\b)/.exec(text)
  const guests = within(named ?? (alone ? toNumber(alone[0]) : undefined), 1, PLAN_LIMITS.guests)

  if (guests) found.guests = guests
  if (sittings) found.sittings = sittings
  if (food !== undefined) found.food = food

  if (/\breception/.test(text)) found.event = 'reception'
  else if (/\b(wedding|marriage)/.test(text)) found.event = 'wedding'
  else if (/\b(conference|seminar|meeting|lecture)/.test(text)) found.event = 'conference'

  const rows = /\b(theat(?:re|er)|auditorium)/.test(text)
  const dining = /\b(dining|long tables?)/.test(text)
  if (/\b(mixed|mix of)/.test(text) || (rows && dining)) found.style = 'mixed'
  else if (dining) found.style = 'dining'
  else if (/\b(round|banquet)/.test(text)) found.style = 'round'
  else if (rows) found.style = 'theater'
  return found
}
