import type { Blueprint, Counter, Rect } from '../blueprint/types'
import { itemName, listItems, type ItemRef } from '../blueprint/items'
import { CHAIR_REACH, diningLayout } from './dining'
import { exitClearanceRect } from './footprints'
import { pointInPolygon } from './polygon'
import { banquetTables, overlaps, pillarRect } from './seating'
import { isOnStage, platformRect, stepsRect } from './stage'

export const MIN_AISLE = 3.5
export const MIN_QUEUE = 6
/** Room for a server carrying dishes. */
export const MIN_SERVING = 4
/** Problems with the hall itself are listed under this id. */
export const HALL_ISSUE = 'hall'

type Shape = Rect | { x: number; z: number; r: number }
const isCircle = (s: Shape): s is { x: number; z: number; r: number } => 'r' in s

function hit(a: Shape, b: Shape): boolean {
  if (isCircle(a) && isCircle(b)) return Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r
  if (isCircle(a)) return hit(b, a)
  if (isCircle(b)) {
    const x = Math.max(a.x, Math.min(b.x, a.x + a.w))
    const z = Math.max(a.z, Math.min(b.z, a.z + a.d))
    return Math.hypot(b.x - x, b.z - z) < b.r
  }
  return overlaps(a, b)
}

/** Splits a counter outline into rectangles, so the inside corner of an L stays free. */
export function counterRects({ x, z, points }: Counter): Rect[] {
  const cuts = (axis: 0 | 1) => [...new Set(points.map((p) => p[axis]))].sort((a, b) => a - b)
  const xs = cuts(0)
  const zs = cuts(1)
  const rects: Rect[] = []
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < zs.length - 1; j++) {
      if (!pointInPolygon([(xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2], points)) continue
      rects.push({ x: x + xs[i], z: z + zs[j], w: xs[i + 1] - xs[i], d: zs[j + 1] - zs[j] })
    }
  }
  return rects
}

/** Floor in front of a food section where guests line up. */
export function queueRect(counter: Counter): Rect {
  const xs = counter.points.map((p) => p[0] + counter.x)
  const zs = counter.points.map((p) => p[1] + counter.z)
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  const depth = counter.queueDepth
  switch (counter.queueSide) {
    case '-x':
      return { x: x0 - depth, z: z0, w: depth, d: z1 - z0 }
    case '+x':
      return { x: x1, z: z0, w: depth, d: z1 - z0 }
    case '-z':
      return { x: x0, z: z0 - depth, w: x1 - x0, d: depth }
    case '+z':
      return { x: x0, z: z1, w: x1 - x0, d: depth }
  }
}

function shapes(bp: Blueprint, ref: ItemRef): Shape[] {
  switch (ref.kind) {
    case 'zone':
      return [bp.zones.find((z) => z.id === ref.id)!]
    case 'counter':
      return counterRects(bp.counters.find((c) => c.id === ref.id)!)
    case 'stage':
      return [platformRect(bp.stage!), stepsRect(bp.stage!)]
    case 'door':
      return [exitClearanceRect(bp.exits.find((e) => e.id === ref.id)!, bp.hall)]
    case 'pillar':
      return [pillarRect(bp.pillars.find((p) => p.id === ref.id)!)]
    case 'table': {
      const t = bp.tables.find((t) => t.id === ref.id)!
      return [{ x: t.x, z: t.z, r: t.diameter / 2 + (t.chairs > 0 ? CHAIR_REACH : 0) }]
    }
    case 'chair': {
      const c = bp.chairs.find((c) => c.id === ref.id)!
      return [{ x: c.x, z: c.z, r: 0.75 }]
    }
  }
}

const isInside = (s: Shape, length: number, width: number) => {
  const slack = 0.01
  return isCircle(s)
    ? s.x - s.r >= -slack && s.z - s.r >= -slack && s.x + s.r <= length + slack && s.z + s.r <= width + slack
    : s.x >= -slack && s.z >= -slack && s.x + s.w <= length + slack && s.z + s.d <= width + slack
}

/** Clear floor between two rectangles that face each other; null when they do not. */
function gapBetween(a: Rect, b: Rect): number | null {
  const dx = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w)
  const dz = Math.max(a.z, b.z) - Math.min(a.z + a.d, b.z + b.d)
  if (dx >= 0 && dz < 0) return dx
  if (dz >= 0 && dx < 0) return dz
  return null
}

const feet = (n: number) => `${Math.round(n * 10) / 10} ft`

/** Everything wrong with a layout, by item id. */
export function findIssues(bp: Blueprint): Map<string, string[]> {
  const issues = new Map<string, string[]>()
  const report = (id: string, text: string) => {
    const list = issues.get(id) ?? []
    if (!list.includes(text)) issues.set(id, [...list, text])
  }
  const { hall, stage } = bp
  const all = listItems(bp).map((ref) => ({ ref, name: itemName(bp, ref), shapes: shapes(bp, ref) }))
  const items = all.filter(({ ref }) => ref.kind !== 'door')
  const doors = all.filter(({ ref }) => ref.kind === 'door')
  const standsOnStage = (ref: ItemRef) =>
    ref.kind === 'chair' && isOnStage(stage, bp.chairs.find((c) => c.id === ref.id)!)

  if (!bp.exits.some((e) => e.type === 'main')) report(HALL_ISSUE, 'No entrance')
  if (!bp.exits.some((e) => e.type === 'emergency')) report(HALL_ISSUE, 'No emergency exit')
  bp.exits.forEach((a, i) => {
    for (const b of bp.exits.slice(i + 1)) {
      if (a.wall !== b.wall || a.offset >= b.offset + b.width || b.offset >= a.offset + a.width) continue
      report(a.id, `Overlaps ${itemName(bp, { kind: 'door', id: b.id })}`)
      report(b.id, `Overlaps ${itemName(bp, { kind: 'door', id: a.id })}`)
    }
  })

  for (const { ref, name, shapes } of items) {
    if (!shapes.every((s) => isInside(s, hall.length, hall.width))) report(ref.id, 'Outside the hall')
    if (standsOnStage(ref)) continue
    for (const door of doors) {
      if (!shapes.some((s) => door.shapes.some((clear) => hit(s, clear)))) continue
      report(ref.id, `Blocks ${door.name}`)
      report(door.ref.id, `Blocked by ${name}`)
    }
  }

  items.forEach((a, i) => {
    for (const b of items.slice(i + 1)) {
      if ((standsOnStage(a.ref) && b.ref.kind === 'stage') || (standsOnStage(b.ref) && a.ref.kind === 'stage')) continue
      let [left, right] = [a.shapes, b.shapes]
      const pillar = a.ref.kind === 'pillar' ? a : b.ref.kind === 'pillar' ? b : null
      const zone = bp.zones.find((z) => z.id === a.ref.id || z.id === b.ref.id)
      if (pillar && zone) {
        // Rows leave out the chairs a pillar would hit. Table groups only clash at a table.
        if (zone.type === 'theater') continue
        left = pillar.shapes
        right =
          zone.type === 'dining'
            ? diningLayout(zone).tables.map((t) => t.footprint)
            : banquetTables(zone).map((t) => ({ x: t.x, z: t.z, r: t.radius + CHAIR_REACH }))
      }
      if (left.some((s) => right.some((t) => hit(s, t)))) {
        report(a.ref.id, `Overlaps ${b.name}`)
        report(b.ref.id, `Overlaps ${a.name}`)
        continue
      }
      const isBlock = (ref: ItemRef) => ref.kind === 'zone' || ref.kind === 'counter' || ref.kind === 'stage'
      if (!isBlock(a.ref) || !isBlock(b.ref)) continue
      const gaps = (a.shapes as Rect[]).flatMap((s) => (b.shapes as Rect[]).map((t) => gapBetween(s, t)))
      const narrow = Math.min(...gaps.filter((g) => g !== null))
      if (narrow < MIN_AISLE) {
        report(a.ref.id, `Only ${feet(narrow)} from ${b.name}; an aisle needs ${MIN_AISLE} ft`)
        report(b.ref.id, `Only ${feet(narrow)} from ${a.name}; an aisle needs ${MIN_AISLE} ft`)
      }
    }
  })

  for (const zone of bp.zones) {
    if (zone.type === 'dining') {
      if (diningLayout(zone).tables.length === 0) report(zone.id, 'Too small for one table with chairs')
      if (zone.serveAisle < MIN_SERVING) report(zone.id, `Serving aisle is ${feet(zone.serveAisle)}; servers need ${MIN_SERVING} ft`)
      if (zone.rowGap < MIN_AISLE) report(zone.id, `Gap between rows is ${feet(zone.rowGap)}; it needs ${MIN_AISLE} ft`)
      if (zone.centerAisle > 0 && zone.centerAisle < MIN_AISLE) {
        report(zone.id, `Center aisle is ${feet(zone.centerAisle)}; it needs ${MIN_AISLE} ft`)
      }
    }
    if (zone.type !== 'theater') continue
    for (const [name, size] of [['Center', zone.centerAisle], ['Side', zone.sideAisle]] as const) {
      if (size > 0 && size < MIN_AISLE) report(zone.id, `${name} aisle is ${feet(size)}; it needs ${MIN_AISLE} ft`)
    }
  }

  for (const counter of bp.counters) {
    if (counter.queueDepth < MIN_QUEUE) report(counter.id, `Queue space is ${feet(counter.queueDepth)}; it needs ${MIN_QUEUE} ft`)
    const queue = queueRect(counter)
    for (const door of doors) {
      if (!door.shapes.some((clear) => hit(clear, queue))) continue
      report(counter.id, `Queue stands in front of ${door.name}`)
      report(door.ref.id, `Blocked by the queue for ${itemName(bp, { kind: 'counter', id: counter.id })}`)
    }
    if (!isInside(queue, hall.length, hall.width)) report(counter.id, 'Queue space runs into a wall')
    for (const other of items) {
      if (other.ref.id === counter.id || standsOnStage(other.ref)) continue
      if (other.shapes.some((s) => hit(s, queue))) report(counter.id, `Queue space blocked by ${other.name}`)
    }
  }
  return issues
}
