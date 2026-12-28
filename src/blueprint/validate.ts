import { BENCH_SIZES, BENCH_STEP, benchFor } from '../geometry/dining'
import type { Blueprint, Zone } from './types'

const WALLS = ['north', 'south', 'east', 'west']
const FACINGS = ['+x', '-x', '+z', '-z']

export const HALL_LIMITS = { minSide: 20, maxSide: 400, minHeight: 10, maxHeight: 60 }

/** Files saved before benches came in fours give a table length instead of a seat count. */
function withBenchSize(zone: Zone): Zone {
  if (zone?.type !== 'dining' || !('rowLength' in zone)) return zone
  const { rowLength, ...rest } = zone as Extract<Zone, { type: 'dining' }> & { rowLength: unknown }
  if (rest.seatsPerSide !== undefined || !Number.isFinite(rowLength)) return rest
  return { ...rest, seatsPerSide: Math.max(BENCH_STEP, benchFor(rowLength as number, BENCH_SIZES.at(-1))) }
}

/**
 * Turns untyped JSON into a Blueprint, throwing a readable error if it cannot be drawn.
 * Items may overlap or stick out of the hall; those are flagged in Arrange mode instead.
 */
export function parseBlueprint(input: unknown): Blueprint {
  const raw = input as Partial<Blueprint> | null
  if (typeof raw !== 'object' || raw?.version !== 1 || raw.unit !== 'ft' || !raw.hall) {
    throw new Error('This is not a hall layout file.')
  }
  // Files saved before single tables and chairs existed do not list them.
  const bp = { ...raw, tables: raw.tables ?? [], chairs: raw.chairs ?? [] } as Blueprint
  const errors: string[] = []
  const check = (ok: boolean, message: string) => {
    if (!ok) errors.push(message)
  }
  const fail = () => {
    if (errors.length) throw new Error(`This layout has a problem: ${errors.slice(0, 3).join('; ')}.`)
  }
  const numbers = (...values: unknown[]) => values.every((v) => Number.isFinite(v))
  const sizes = (...values: unknown[]) => values.every((v) => Number.isFinite(v) && (v as number) > 0)

  const lists = ['pillars', 'exits', 'zones', 'tables', 'chairs', 'counters', 'parking', 'lights'] as const
  for (const key of lists) {
    const list: unknown = bp[key]
    check(
      Array.isArray(list) && list.every((item) => item && typeof item === 'object' && typeof item.id === 'string'),
      `${key} must be a list of items with ids`,
    )
  }
  fail()
  bp.zones = bp.zones.map(withBenchSize)

  const ids = lists.flatMap((key) => bp[key].map((item) => item.id))
  check(new Set(ids).size === ids.length, 'two items share an id')

  const { length, width, height } = bp.hall
  const { minSide, maxSide, minHeight, maxHeight } = HALL_LIMITS
  check(
    [length, width].every((v) => Number.isFinite(v) && v >= minSide && v <= maxSide),
    `hall length and width must be ${minSide} to ${maxSide} ft`,
  )
  check(
    Number.isFinite(height) && height >= minHeight && height <= maxHeight,
    `hall height must be ${minHeight} to ${maxHeight} ft`,
  )

  for (const p of bp.pillars) {
    const sized = p.shape === 'round' ? sizes(p.diameter) : p.shape === 'square' && sizes(p.width, p.depth)
    check(numbers(p.x, p.z) && sized, `pillar ${p.id} needs a position and size`)
  }
  for (const e of bp.exits) {
    const wallLength = e.wall === 'north' || e.wall === 'south' ? length : width
    check(WALLS.includes(e.wall) && ['main', 'exit', 'emergency', 'service'].includes(e.type), `exit ${e.id} needs a wall and type`)
    check(
      numbers(e.offset, e.clearance) && sizes(e.width) && e.offset >= 0 && e.offset + e.width <= wallLength,
      `exit ${e.id} does not fit on its wall`,
    )
  }
  if (bp.stage) {
    const s = bp.stage
    check(
      numbers(s.x, s.z) && s.width >= 12 && s.depth >= 8 && sizes(s.height) && FACINGS.includes(s.facing),
      'the stage needs a position, size and direction',
    )
  }
  for (const z of bp.zones) {
    const placed = numbers(z.x, z.z) && sizes(z.w, z.d)
    const detailed =
      z.type === 'theater'
        ? FACINGS.includes(z.facing) && z.seatWidth >= 1 && z.rowPitch >= 1.5 && numbers(z.centerAisle, z.sideAisle)
        : z.type === 'dining'
          ? FACINGS.includes(z.facing) && [1, 2].includes(z.sides) && BENCH_SIZES.includes(z.seatsPerSide) &&
            [z.rowGap, z.serveAisle, z.centerAisle].every((v) => Number.isFinite(v) && v >= 0) &&
            Number.isInteger(z.sittings) && z.sittings >= 1 && z.sittings <= 20
          : z.type === 'banquet' && z.tableDiameter >= 2 && z.tablePitch >= 4 && z.chairsPerTable > 0 && z.chairsPerTable <= 20
    check(placed && detailed, `seating block ${z.id} is incomplete`)
  }
  for (const t of bp.tables) {
    check(numbers(t.x, t.z, t.chairs) && t.chairs >= 0 && t.chairs <= 20 && sizes(t.diameter), `table ${t.id} is incomplete`)
  }
  for (const c of bp.chairs) check(numbers(c.x, c.z, c.heading), `chair ${c.id} is incomplete`)
  for (const c of bp.counters) {
    const outlined =
      Array.isArray(c.points) && c.points.length >= 3 && c.points.every((p) => Array.isArray(p) && numbers(p[0], p[1]))
    check(
      outlined && numbers(c.x, c.z, c.queueDepth) && sizes(c.height) && FACINGS.includes(c.queueSide),
      `food section ${c.id} is incomplete`,
    )
  }
  for (const p of bp.parking) {
    check(
      sizes(p.w, p.d) && [p.carBays, p.busBays].every((n) => Number.isInteger(n) && n >= 0),
      `parking ${p.id} is incomplete`,
    )
  }
  for (const l of bp.lights) check(numbers(l.x, l.y, l.z), `light ${l.id} needs a position`)

  fail()
  return bp
}
