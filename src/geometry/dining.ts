import type { Rect, Zone } from '../blueprint/types'

export type Dining = Extract<Zone, { type: 'dining' }>

export const DINING_TABLE_WIDTH = 3
/** Table edge per guest, enough to eat without bumping elbows. */
const PLACE = 2
/** Benches are filled in groups of this many on each side. */
export const BENCH_STEP = 4
export const BENCH_SIZES = Array.from({ length: 12 }, (_, i) => (i + 1) * BENCH_STEP)
export const benchLength = (seatsPerSide: number) => seatsPerSide * PLACE
/** The largest bench size that fits in a length, up to a limit; 0 if none does. */
export const benchFor = (length: number, most = Infinity) =>
  Math.min(most, Math.floor((length + 0.001) / (BENCH_STEP * PLACE)) * BENCH_STEP)
/** From a table's edge to the back of a chair drawn up to it. */
export const CHAIR_REACH = 1.75
/** From a table's edge to the middle of a chair. */
const CHAIR_CENTER = 1

export interface LongTable {
  id: string
  x: number
  z: number
  length: number
  /** True when the long side runs along x. */
  alongX: boolean
  /** Floor covered by the table and its chairs. */
  footprint: Rect
  chairs: { x: number; z: number; heading: number }[]
}

interface Row {
  /** Distance from the starting edge to the middle of the table. */
  center: number
  /** Sides with chairs: 1 is away from the starting edge. */
  sides: (1 | -1)[]
}

/**
 * Rows side by side from a starting edge. The gaps between them alternate between a serving
 * aisle and a plain gap, so servers can walk along one side of every table without the whole
 * block needing wide gaps. An odd last row gets a serving aisle of its own.
 */
function sideBySide(zone: Dining, space: number) {
  const both = zone.sides === 2
  const unit = DINING_TABLE_WIDTH + CHAIR_REACH * zone.sides
  const isServing = (gap: number, rows: number) => gap % 2 === 0 || gap === rows - 2
  const used = (rows: number) => {
    let total = rows * unit
    for (let gap = 0; gap < rows - 1; gap++) total += isServing(gap, rows) ? zone.serveAisle : zone.rowGap
    return total
  }
  let count = 0
  while (used(count + 1) <= space + 0.001) count++

  const rows: Row[] = []
  const serving: { from: number; to: number }[] = []
  let at = 0
  for (let i = 0; i < count; i++) {
    // With chairs on one side, guests face the serving aisle and are served across the table.
    const facesOut = i < count - 1 && i % 2 === 0
    const chairFirst = both || facesOut
    rows.push({
      center: at + (chairFirst ? CHAIR_REACH : 0) + DINING_TABLE_WIDTH / 2,
      sides: both ? [-1, 1] : [facesOut ? -1 : 1],
    })
    at += unit
    if (i === count - 1) break
    const gap = isServing(i, count) ? zone.serveAisle : zone.rowGap
    if (isServing(i, count)) serving.push({ from: at, to: at + gap })
    at += gap
  }
  return { rows, serving, used: at }
}

/** Tables one behind another, with a serving aisle between them. The last may be a smaller size. */
function oneBehindAnother(zone: Dining, depth: number) {
  const lengths: { from: number; length: number }[] = []
  let from = 0
  while (true) {
    const length = benchLength(benchFor(depth - from, zone.seatsPerSide))
    if (length <= 0) break
    lengths.push({ from, length })
    from += length + zone.serveAisle
  }
  return lengths
}

/** Seats in a block, without working out where each one goes. */
export function diningSeatCount(zone: Dining): number {
  const [depth, across] = zone.facing.endsWith('x') ? [zone.w, zone.d] : [zone.d, zone.w]
  const halves = zone.centerAisle > 0 ? 2 : 1
  const { rows } = sideBySide(zone, (across - zone.centerAisle) / halves)
  const places = oneBehindAnother(zone, depth).reduce((sum, { length }) => sum + Math.floor(length / PLACE), 0)
  return places * rows.length * halves * zone.sides
}

/** Long tables whose ends point at the stage, so guests see it by turning to the side. */
export function diningLayout(zone: Dining): { tables: LongTable[]; serving: Rect[] } {
  const alongX = zone.facing.endsWith('x')
  const towardLow = zone.facing.startsWith('-')
  const depth = alongX ? zone.w : zone.d
  const across = alongX ? zone.d : zone.w

  const lengths = oneBehindAnother(zone, depth)

  // With a center aisle the two halves mirror each other; otherwise the rows sit in the middle.
  const halves: { edge: number; sign: 1 | -1; side: ReturnType<typeof sideBySide> }[] = []
  if (zone.centerAisle > 0) {
    const side = sideBySide(zone, (across - zone.centerAisle) / 2)
    for (const sign of [-1, 1] as const) halves.push({ edge: across / 2 + (sign * zone.centerAisle) / 2, sign, side })
  } else {
    const side = sideBySide(zone, across)
    halves.push({ edge: (across - side.used) / 2, sign: 1, side })
  }

  /** From distances behind the front edge and across the block to a rectangle in the hall. */
  const rect = (a: number, length: number, b0: number, b1: number): Rect => {
    const along = towardLow ? a : depth - a - length
    const [low, wide] = [Math.min(b0, b1), Math.abs(b1 - b0)]
    return alongX
      ? { x: zone.x + along, z: zone.z + low, w: length, d: wide }
      : { x: zone.x + low, z: zone.z + along, w: wide, d: length }
  }

  const tables: LongTable[] = []
  const serving: Rect[] = []
  for (const { from, length } of lengths) {
    for (const { edge, sign, side } of halves) {
      for (const row of side.rows) {
        const b = edge + sign * row.center
        const sides = row.sides.map((s) => s * sign)
        const reach = (s: number) => DINING_TABLE_WIDTH / 2 + (sides.includes(s) ? CHAIR_REACH : 0)
        const top = rect(from, length, b - DINING_TABLE_WIDTH / 2, b + DINING_TABLE_WIDTH / 2)
        const [x, z] = [top.x + top.w / 2, top.z + top.d / 2]
        const places = Math.floor(length / PLACE)
        const chairs = sides.flatMap((s) =>
          Array.from({ length: places }, (_, i) => {
            const a = (i + 0.5 - places / 2) * PLACE * (towardLow ? 1 : -1)
            const out = s * (DINING_TABLE_WIDTH / 2 + CHAIR_CENTER)
            return alongX
              ? { x: x + a, z: z + out, heading: s > 0 ? Math.PI : 0 }
              : { x: x + out, z: z + a, heading: (-s * Math.PI) / 2 }
          }),
        )
        tables.push({
          id: `${zone.id}-t${tables.length + 1}`,
          x, z, length, alongX, chairs,
          footprint: rect(from, length, b - reach(-1), b + reach(1)),
        })
      }
      for (const { from: b0, to: b1 } of side.serving) serving.push(rect(from, length, edge + sign * b0, edge + sign * b1))
    }
  }
  for (const { from } of lengths.slice(1)) serving.push(rect(from - zone.serveAisle, zone.serveAisle, 0, across))
  return { tables, serving }
}
