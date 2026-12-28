import type { Pillar, Rect, Zone } from '../blueprint/types'
import { CHAIR_REACH, diningLayout, diningSeatCount } from '../geometry/dining'
import { banquetTables, overlaps, pillarRect, theaterSeats } from '../geometry/seating'
import { MAX_CHAIRS_IN_RUN, MAX_ROWS, TABLE_DIAMETER, type Spacing } from './spacing'

/**
 * Fills free floor with blocks of seats. Everything here works in a hall turned so that the
 * stage is at x = 0 and faces +x: x is the distance from it and z runs across.
 */

export type Kind = 'theater' | 'banquet' | 'dining'

export interface Floor {
  /** Where seats may go. */
  region: Rect
  /** Doors, food and other things to keep clear of, with their walkways added. */
  blocked: Rect[]
  pillars: Pillar[]
  /** Middle of the stage. */
  axis: number
}

export interface Block {
  zone: Zone
  seats: number
}

export const grow = ({ x, z, w, d }: Rect, by: number): Rect => ({ x: x - by, z: z - by, w: w + by * 2, d: d + by * 2 })

let made = 0
const newId = () => `p${Date.now().toString(36)}${(made++).toString(36)}`

function makeZone(kind: Kind, rect: Rect, s: Spacing, center: number): Zone {
  const base = { id: newId(), x: rect.x, z: rect.z, w: rect.w, d: rect.d }
  if (kind === 'banquet') {
    return { ...base, type: 'banquet', tableDiameter: TABLE_DIAMETER, chairsPerTable: s.chairsPerTable, tablePitch: s.tablePitch }
  }
  if (kind === 'dining') {
    return {
      ...base, type: 'dining', facing: '-x', sides: 2, seatsPerSide: s.benches[0], rowGap: s.rowGap,
      serveAisle: s.serveAisle, centerAisle: center, sittings: 1,
    }
  }
  return { ...base, type: 'theater', facing: '-x', seatWidth: s.seatWidth, rowPitch: s.rowPitch, centerAisle: center, sideAisle: 0 }
}

/** Seats from the block's size alone, ignoring pillars. */
function countBySize(zone: Zone): number {
  switch (zone.type) {
    case 'banquet':
      return Math.floor(zone.w / zone.tablePitch) * Math.floor(zone.d / zone.tablePitch) * zone.chairsPerTable
    case 'dining':
      return diningSeatCount(zone)
    case 'theater':
      return Math.floor(zone.w / zone.rowPitch) * Math.max(0, Math.floor((zone.d - zone.centerAisle) / 2 / zone.seatWidth)) * 2
  }
}

/** Real seats, or 0 when a pillar would stand in a table. */
function countSeats(zone: Zone, pillars: Pillar[]): number {
  const near = pillars.map(pillarRect).filter((p) => overlaps(grow(p, 1), zone))
  if (near.length === 0) return countBySize(zone)
  if (zone.type === 'theater') return theaterSeats(zone, near).length
  const footprints: Rect[] =
    zone.type === 'dining'
      ? diningLayout(zone).tables.map((t) => t.footprint)
      : banquetTables(zone).map(({ x, z, radius }) => grow({ x, z, w: 0, d: 0 }, radius + CHAIR_REACH))
  return near.some((p) => footprints.some((f) => overlaps(grow(p, 0.5), f))) ? 0 : countBySize(zone)
}

/** Trims the edges of an area for tables, which shifts them, to find the most that miss the pillars. */
function dodge(kind: Kind, rect: Rect, s: Spacing, center: number, pillars: Pillar[]): Rect {
  const trims = [0, 2, 4, 6, 8]
  const tries: { trimmed: Rect; zone: Zone; seats: number }[] = []
  for (const left of trims) {
    for (const right of trims) {
      for (const top of trims) {
        for (const bottom of trims) {
          const trimmed = { x: rect.x + left, z: rect.z + top, w: rect.w - left - right, d: rect.d - top - bottom }
          if (trimmed.w < 5 || trimmed.d < 5) continue
          const zone = makeZone(kind, trimmed, s, center)
          tries.push({ trimmed, zone, seats: countBySize(zone) })
        }
      }
    }
  }
  // Counting by size is quick; working out where each table stands is not. So start with the most.
  tries.sort((a, b) => b.seats - a.seats)
  return tries.find((t) => t.seats > 0 && countSeats(t.zone, pillars) > 0)?.trimmed ?? rect
}

/** Every largest free rectangle, on whole feet. */
function freeRects({ x, z, w, d }: Rect, blocked: Rect[]): Rect[] {
  const inside = blocked.filter((b) => overlaps(b, { x, z, w, d }))
  const starts = [...new Set([x, ...inside.map((b) => b.x + b.w)])].filter((v) => v >= x && v < x + w)
  const ends = [...new Set([x + w, ...inside.map((b) => b.x)])].filter((v) => v > x && v <= x + w)
  const rects: Rect[] = []
  for (const from of starts) {
    for (const to of ends) {
      if (to - from < 5) continue
      const across = inside.filter((b) => b.x < to && b.x + b.w > from).sort((a, b) => a.z - b.z)
      let low = z
      for (const next of [...across, { z: z + d, d: 0 }]) {
        const [x0, x1, z0, z1] = [Math.ceil(from), Math.floor(to), Math.ceil(low), Math.floor(Math.min(next.z, z + d))]
        if (z1 - z0 >= 5 && x1 - x0 >= 5) rects.push({ x: x0, z: z0, w: x1 - x0, d: z1 - z0 })
        low = Math.max(low, next.z + next.d)
      }
    }
  }
  return rects
}

/** Big areas of chairs are split by walkways. Tables already have a way round each one. */
function largestBlock(kind: Kind, s: Spacing, center: number) {
  if (kind === 'theater') return { w: Math.floor(MAX_ROWS * s.rowPitch), d: Math.floor(center + MAX_CHAIRS_IN_RUN * 2 * s.seatWidth) }
  return { w: Infinity, d: Infinity }
}

function split(rect: Rect, most: { w: number; d: number }, aisle: number): Rect[] {
  const gap = Math.ceil(aisle)
  const parts = (length: number, largest: number) => {
    const count = Math.max(1, Math.ceil((length + gap) / (largest + gap)))
    return { count, size: Math.floor((length - (count - 1) * gap) / count) }
  }
  const deep = parts(rect.w, most.w)
  const wide = parts(rect.d, most.d)
  const start = rect.z + Math.floor((rect.d - wide.count * wide.size - (wide.count - 1) * gap) / 2)
  const tiles: Rect[] = []
  for (let i = 0; i < deep.count; i++) {
    for (let j = 0; j < wide.count; j++) {
      tiles.push({ x: rect.x + i * (deep.size + gap), z: start + j * (wide.size + gap), w: deep.size, d: wide.size })
    }
  }
  return tiles
}

/** The most compact block inside a rectangle that still has enough seats, near the stage. */
function tighten(kind: Kind, rect: Rect, s: Spacing, center: number, need: number, pillars: Pillar[]): Block | null {
  let best: Block | null = null
  let bestCost = Infinity
  for (let d = rect.d; d >= 5; d -= 2) {
    const at = (w: number) => makeZone(kind, { x: rect.x, z: rect.z + (rect.d - d) / 2, w, d }, s, center)
    if (countBySize(at(rect.w)) < need) break
    let [low, high] = [1, rect.w]
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if (countBySize(at(middle)) >= need) high = middle
      else low = middle + 1
    }
    // Pillars can cost a few chairs, so go deeper until there are enough.
    for (let w = low; w <= rect.w; w++) {
      const cost = Math.hypot(w + 10, d / 2) + w * d * 1e-4
      if (cost >= bestCost) break
      const zone = at(w)
      const seats = countSeats(zone, pillars)
      if (seats < need) continue
      best = { zone, seats }
      bestCost = cost
      break
    }
  }
  return best
}

interface Option {
  tiles: Rect[]
  /** Spacing with the bench size to use first. */
  s: Spacing
  center: number
  seats: number
  front: number
  offAxis: number
}

/**
 * Adds blocks until there are enough seats or no room is left. A quick fill does not shift
 * tables around pillars, for trying many areas in a row; it never finds more than a full one.
 */
export function fill(kind: Kind, floor: Floor, s: Spacing, need = Infinity, quick = false): Block[] {
  const { region, pillars, axis } = floor
  const blocks: Block[] = []
  const blocked = [...floor.blocked]
  let total = 0
  // Long tables can do without a center aisle where every seat counts.
  const centers = kind === 'dining' && s.center <= 4 ? [s.center, 0] : [s.center]
  const spacings = kind === 'dining' ? s.benches.map((bench) => ({ ...s, benches: [bench] })) : [s]
  const ways = spacings.flatMap((spacing) => centers.map((center) => ({ s: spacing, center })))

  while (total < need && blocks.length < 200) {
    const open = freeRects(region, blocked)
    if (kind !== 'theater' && pillars.length) {
      open.push(...freeRects(region, [...blocked, ...pillars.map((p) => grow(pillarRect(p), 1))]))
    }
    const options: Option[] = []
    for (const rect of open) {
      const half = Math.floor(Math.min(axis - rect.z, rect.z + rect.d - axis))
      const even = half >= 3 ? [{ ...rect, z: axis - half, d: half * 2 }] : []
      for (const shape of [rect, ...even]) {
        for (const { s, center } of ways) {
          const tiles = split(shape, largestBlock(kind, s, center), s.aisle)
          const seats = tiles.reduce((sum, t) => sum + countBySize(makeZone(kind, t, s, center)), 0)
          if (seats) options.push({ tiles, s, center, seats, front: shape.x, offAxis: Math.abs(shape.z + shape.d / 2 - axis) })
        }
      }
    }
    const left = need - total
    const most = Math.max(0, ...options.map((o) => o.seats))
    // Enough in one go: take the one nearest the stage and most centered. Otherwise take the
    // biggest, giving up a few seats for one that lines up with the stage.
    const score = (o: Option) => (o.seats >= left ? 1e6 - o.front * 10 - o.offAxis : o.seats * (o.offAxis < 1 ? 1.06 : 1))
    options.sort((a, b) => score(b) - score(a) || b.seats - a.seats)

    // With pillars, tables may lose seats, so the best few areas are compared by what they really hold.
    if (kind !== 'theater' && pillars.length && !quick && blocks.length < 3) {
      const real = options.slice(0, 4).map((o) => {
        const tiles = o.tiles.map((t) => (countSeats(makeZone(kind, t, o.s, o.center), pillars) ? t : dodge(kind, t, o.s, o.center, pillars)))
        return { ...o, tiles, seats: tiles.reduce((sum, t) => sum + countSeats(makeZone(kind, t, o.s, o.center), pillars), 0) }
      })
      real.sort((a, b) => score(b) - score(a))
      options.splice(0, 4, ...real)
    }

    let added = 0
    for (const option of options) {
      if (option.seats < most * 0.1) continue
      for (const tile of option.tiles) {
        if (total >= need) break
        const full = countSeats(makeZone(kind, tile, option.s, option.center), pillars)
        if (full === 0) continue
        const block = tighten(kind, tile, option.s, option.center, Math.min(full, need - total), pillars)
        if (!block) continue
        blocks.push(block)
        blocked.push(grow(block.zone, s.aisle))
        total += block.seats
        added += block.seats
      }
      if (added) break
    }
    if (!added) break
  }
  return blocks
}

export const seatsIn = (blocks: Block[]) => blocks.reduce((sum, b) => sum + b.seats, 0)
