import { BENCH_STEP, benchLength, CHAIR_REACH, DINING_TABLE_WIDTH } from '../geometry/dining'
import type { Blueprint, Counter, Exit, Facing, Hall, Light, Point, Rect, Stage, Zone } from './types'
import { DOOR_WIDTH, placeDoor, wallLength } from './doors'
import { itemBounds, type ItemRef } from './items'
import { findIssues } from '../geometry/collision'
import { facingAngle, turnFacing } from '../geometry/facing'
import { isOnStage, toHall } from '../geometry/stage'

/** Pure edits: each takes a blueprint and returns a changed copy. */

type List = 'zones' | 'tables' | 'chairs' | 'counters' | 'pillars' | 'exits'
const LISTS = { zone: 'zones', table: 'tables', chair: 'chairs', counter: 'counters', pillar: 'pillars', door: 'exits' } as const

const newId = () => `i${Math.random().toString(36).slice(2, 10)}`
const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high))

/** Changes some properties of one item. */
export function patchItem(bp: Blueprint, ref: ItemRef, patch: object): Blueprint {
  if (ref.kind === 'stage') return bp.stage ? withSpots({ ...bp, stage: { ...bp.stage, ...patch } }) : bp
  const key: List = LISTS[ref.kind]
  return { ...bp, [key]: bp[key].map((item) => (item.id === ref.id ? { ...item, ...patch } : item)) }
}

/** Stage spotlights always hang in front of the stage, near the ceiling. */
export function withSpots(bp: Blueprint): Blueprint {
  const { stage, hall } = bp
  const others = bp.lights.filter((l) => l.type !== 'spot')
  if (!stage) return { ...bp, lights: others }
  const [x, z] = toHall(stage, facingAngle(stage.facing), [0, 11])
  const spot: Light = { id: 'stage-spot', type: 'spot', x, y: hall.height - 2, z }
  return { ...bp, lights: [spot, ...others] }
}

/** Chairs standing on the stage are carried along when it moves or turns. */
function carryChairs(bp: Blueprint, before: Stage, move: (x: number, z: number) => Point, turn = 0): Blueprint {
  return {
    ...bp,
    chairs: bp.chairs.map((c) => {
      if (!isOnStage(before, c)) return c
      const [x, z] = move(c.x, c.z)
      return { ...c, x, z, heading: (c.heading + turn + 360) % 360 }
    }),
  }
}

export function shiftItem(bp: Blueprint, ref: ItemRef, dx: number, dz: number): Blueprint {
  if (ref.kind === 'stage') {
    if (!bp.stage) return bp
    const moved = patchItem(bp, ref, { x: bp.stage.x + dx, z: bp.stage.z + dz })
    return carryChairs(moved, bp.stage, (x, z) => [x + dx, z + dz])
  }
  if (ref.kind === 'door') {
    const door = bp.exits.find((e) => e.id === ref.id)
    if (!door) return bp
    const along = door.wall === 'north' || door.wall === 'south' ? dx : dz
    return along ? placeDoor(bp, ref.id, { offset: door.offset + along }) : bp
  }
  const item = bp[LISTS[ref.kind]].find((i) => i.id === ref.id)
  return item ? patchItem(bp, ref, { x: item.x + dx, z: item.z + dz }) : bp
}

/** Blocks turn a quarter clockwise around their middle; a single chair turns an eighth. */
export function rotateItem(bp: Blueprint, ref: ItemRef): Blueprint {
  const bounds = itemBounds(bp, ref)
  if (!bounds) return bp
  const x = Math.round(bounds.x + (bounds.w - bounds.d) / 2)
  const z = Math.round(bounds.z + (bounds.d - bounds.w) / 2)
  switch (ref.kind) {
    case 'zone': {
      const zone = bp.zones.find((i) => i.id === ref.id)!
      const facing = zone.type !== 'banquet' ? { facing: turnFacing(zone.facing) } : {}
      return patchItem(bp, ref, { x, z, w: bounds.d, d: bounds.w, ...facing })
    }
    case 'counter': {
      const counter = bp.counters.find((i) => i.id === ref.id)!
      const points = counter.points.map(([px, pz]): Point => [bounds.d - pz, px])
      return patchItem(bp, ref, { x, z, points, queueSide: turnFacing(counter.queueSide) })
    }
    case 'stage': {
      const stage = bp.stage!
      const turned = patchItem(bp, ref, { facing: turnFacing(stage.facing) })
      return carryChairs(turned, stage, (cx, cz) => [stage.x - (cz - stage.z), stage.z + (cx - stage.x)], -90)
    }
    case 'pillar': {
      const pillar = bp.pillars.find((i) => i.id === ref.id)!
      return pillar.shape === 'square' ? patchItem(bp, ref, { width: pillar.depth, depth: pillar.width }) : bp
    }
    case 'chair': {
      const chair = bp.chairs.find((i) => i.id === ref.id)!
      return patchItem(bp, ref, { heading: (chair.heading + 315) % 360 })
    }
    case 'table':
    case 'door':
      return bp
  }
}

export const canResize = (ref: ItemRef) => ref.kind !== 'chair'
export const canRotate = (bp: Blueprint, ref: ItemRef) =>
  ref.kind !== 'table' && ref.kind !== 'door' && !(ref.kind === 'pillar' && bp.pillars.find((p) => p.id === ref.id)?.shape === 'round')

/** Smallest and largest size an item can take, along x and z. */
export function sizeLimits(bp: Blueprint, ref: ItemRef) {
  const same = (min: number, max = 400) => ({ minW: min, minD: min, max })
  switch (ref.kind) {
    case 'zone': {
      const zone = bp.zones.find((z) => z.id === ref.id)
      if (zone?.type === 'dining') {
        // Along the tables there must be room for the smallest one.
        const [along, across] = [benchLength(BENCH_STEP), DINING_TABLE_WIDTH + CHAIR_REACH * zone.sides]
        return zone.facing.endsWith('x') ? { minW: along, minD: across, max: 400 } : { minW: across, minD: along, max: 400 }
      }
      return same(zone?.type === 'banquet' ? zone.tablePitch : 6)
    }
    case 'stage': {
      const alongX = bp.stage?.facing.endsWith('x')
      return { minW: alongX ? 8 : 12, minD: alongX ? 12 : 8, max: 80 }
    }
    case 'counter':
      return same(bp.counters.find((c) => c.id === ref.id)?.shape === 'rect' ? 3 : 10, 100)
    case 'door':
      return same(DOOR_WIDTH.min, DOOR_WIDTH.max)
    case 'pillar':
      return same(1, 10)
    case 'table':
      return same(3, 10)
    case 'chair':
      return same(1.5, 1.5)
  }
}

/**
 * Changes how many guests sit along each side of the tables. A block one table deep takes the
 * new table's length; a deeper one keeps its size and is filled again.
 */
export function setBenchSize(bp: Blueprint, ref: ItemRef, seatsPerSide: number): Blueprint {
  const zone = bp.zones.find((z) => z.id === ref.id)
  if (zone?.type !== 'dining') return bp
  const alongX = zone.facing.endsWith('x')
  const depth = alongX ? zone.w : zone.d
  const room = alongX ? bp.hall.length : bp.hall.width
  const oneDeep = depth < benchLength(zone.seatsPerSide) + zone.serveAisle + benchLength(BENCH_STEP)
  const next = Math.max(oneDeep ? 0 : depth, Math.min(benchLength(seatsPerSide), room))
  // The end nearest the stage stays put unless the table would go through the far wall.
  const start = alongX ? zone.x : zone.z
  const from = Math.min(Math.max(0, zone.facing.startsWith('-') ? start : start + depth - next), Math.max(0, room - next))
  const place = next === depth ? {} : alongX ? { x: from, w: next } : { z: from, d: next }
  return patchItem(bp, ref, { seatsPerSide, ...place })
}

/** Fits an item to a new rectangle. Counters keep the depth of their arms. */
export function resizeItem(bp: Blueprint, ref: ItemRef, to: Rect): Blueprint {
  const from = itemBounds(bp, ref)
  if (!from) return bp
  const middle = { x: to.x + to.w / 2, z: to.z + to.d / 2 }
  switch (ref.kind) {
    case 'zone':
      return patchItem(bp, ref, { ...to })
    case 'stage': {
      const alongX = bp.stage!.facing.endsWith('x')
      return patchItem(bp, ref, { ...middle, width: alongX ? to.d : to.w, depth: alongX ? to.w : to.d })
    }
    case 'pillar': {
      const round = bp.pillars.find((p) => p.id === ref.id)?.shape === 'round'
      return patchItem(bp, ref, round ? { ...middle, diameter: Math.min(to.w, to.d) } : { ...middle, width: to.w, depth: to.d })
    }
    case 'table':
      return patchItem(bp, ref, { ...middle, diameter: Math.min(to.w, to.d) })
    case 'counter': {
      const counter = bp.counters.find((c) => c.id === ref.id)!
      const left = Math.min(...counter.points.map((p) => p[0]))
      const top = Math.min(...counter.points.map((p) => p[1]))
      // Points in the far half follow the far edge; the rest stay where they are.
      const points = counter.points.map(([x, z]): Point => [
        x - left <= from.w / 2 ? x - left : x - left + to.w - from.w,
        z - top <= from.d / 2 ? z - top : z - top + to.d - from.d,
      ])
      return patchItem(bp, ref, { x: to.x, z: to.z, points })
    }
    case 'door': {
      const { wall } = bp.exits.find((e) => e.id === ref.id)!
      const alongX = wall === 'north' || wall === 'south'
      const low = Math.max(0, alongX ? to.x : to.z)
      const high = Math.min(wallLength(wall, bp.hall), alongX ? to.x + to.w : to.z + to.d)
      return placeDoor(bp, ref.id, { offset: low, width: high - low })
    }
    case 'chair':
      return bp
  }
}

export function deleteItem(bp: Blueprint, ref: ItemRef): Blueprint {
  if (ref.kind !== 'stage') {
    const key: List = LISTS[ref.kind]
    return { ...bp, [key]: (bp[key] as { id: string }[]).filter((i) => i.id !== ref.id) }
  }
  const { stage, ...rest } = bp
  // Chairs that stood on the stage go with it, rather than dropping to the floor.
  return withSpots({ ...rest, chairs: bp.chairs.filter((c) => !isOnStage(stage, c)) })
}

export type NewItem = 'rows' | 'dining' | 'door' | 'tables' | 'table' | 'chair' | 'food' | 'stage' | 'pillar'

const COUNTER_DEPTH = 3

/** Outline of a food section with 3 ft deep arms, open toward +z. */
export function counterPoints(shape: Counter['shape'], w: number, d: number): Point[] {
  const a = COUNTER_DEPTH
  if (shape === 'L') return [[0, 0], [w, 0], [w, d], [w - a, d], [w - a, a], [0, a]]
  if (shape === 'U') return [[0, 0], [w, 0], [w, d], [w - a, d], [w - a, a], [a, a], [a, d], [0, d]]
  return [[0, 0], [w, 0], [w, d], [0, d]]
}

/** Changes a food section's shape, facing the default way again. */
export function reshapeCounter(bp: Blueprint, ref: ItemRef, shape: Counter['shape']): Blueprint {
  const bounds = itemBounds(bp, ref)
  if (!bounds) return bp
  const w = Math.max(bounds.w, shape === 'rect' ? 6 : 12)
  const d = shape === 'rect' ? COUNTER_DEPTH : Math.max(bounds.d, 10)
  return patchItem(bp, ref, { x: bounds.x, z: bounds.z, shape, points: counterPoints(shape, w, d), queueSide: '-z' })
}

export const OPPOSITE: Record<Facing, Facing> = { '+x': '-x', '-x': '+x', '+z': '-z', '-z': '+z' }

function create(bp: Blueprint, type: Exclude<NewItem, 'door'>): { ref: ItemRef; bp: Blueprint } {
  const id = newId()
  const { hall } = bp
  const x = hall.length / 2
  const z = hall.width / 2
  const facing = bp.stage ? OPPOSITE[bp.stage.facing] : '-x'
  switch (type) {
    case 'rows': {
      const alongX = facing.endsWith('x')
      const size = alongX ? { w: 15, d: 22 } : { w: 22, d: 15 }
      const zone: Zone = {
        id, type: 'theater', x, z, ...size, facing, seatWidth: 1.8, rowPitch: 3, centerAisle: 4, sideAisle: 0,
      }
      return { ref: { kind: 'zone', id }, bp: { ...bp, zones: [...bp.zones, zone] } }
    }
    case 'dining': {
      const alongX = facing.endsWith('x')
      // Two rows each side of a center aisle, or a single pair where the hall is narrow.
      const wide = (alongX ? hall.width : hall.length) >= 48
      const across = wide ? 39 : 17
      const size = alongX ? { w: 16, d: across } : { w: across, d: 16 }
      const zone: Zone = {
        id, type: 'dining', x, z, ...size, facing, sides: 2, seatsPerSide: 8, rowGap: 3.5, serveAisle: 4,
        centerAisle: wide ? 5 : 0, sittings: 1,
      }
      return { ref: { kind: 'zone', id }, bp: { ...bp, zones: [...bp.zones, zone] } }
    }
    case 'tables': {
      const zone: Zone = { id, type: 'banquet', x, z, w: 22, d: 22, tableDiameter: 5, chairsPerTable: 8, tablePitch: 11 }
      return { ref: { kind: 'zone', id }, bp: { ...bp, zones: [...bp.zones, zone] } }
    }
    case 'table':
      return { ref: { kind: 'table', id }, bp: { ...bp, tables: [...bp.tables, { id, x, z, diameter: 5, chairs: 8 }] } }
    case 'chair': {
      const chair = { id, x, z, heading: Math.round((facingAngle(facing) * 180) / Math.PI + 360) % 360 }
      return { ref: { kind: 'chair', id }, bp: { ...bp, chairs: [...bp.chairs, chair] } }
    }
    case 'pillar': {
      const pillar = { id, shape: 'square' as const, x, z, width: 2, depth: 2 }
      return { ref: { kind: 'pillar', id }, bp: { ...bp, pillars: [...bp.pillars, pillar] } }
    }
    case 'food': {
      const taken = new Set(bp.counters.map((c) => c.name))
      let n = 1
      while (taken.has(`Food ${n}`)) n++
      const counter: Counter = {
        id, name: `Food ${n}`, category: 'food', shape: 'rect', x, z,
        points: counterPoints('rect', 14, COUNTER_DEPTH), height: 3, queueSide: '-z', queueDepth: 6,
      }
      return { ref: { kind: 'counter', id }, bp: { ...bp, counters: [...bp.counters, counter] } }
    }
    case 'stage': {
      const width = clamp(Math.round(hall.width * 0.5), 12, 32)
      const stage: Stage = { x: 8, z: Math.round(z), width, depth: 12, height: 3, facing: '+x', decor: 'floral_arch' }
      return { ref: { kind: 'stage', id: 'stage' }, bp: withSpots({ ...bp, stage }) }
    }
  }
}

/** Moves a new item to the free spot nearest a point; leaves it in place if there is none. */
function settle(bp: Blueprint, ref: ItemRef, near: { x: number; z: number }): Blueprint {
  const bounds = itemBounds(bp, ref)!
  const known = findIssues(deleteItem(bp, ref))
  const spots: { x: number; z: number; distance: number }[] = []
  for (let x = 0; x + bounds.w <= bp.hall.length; x += 2) {
    for (let z = 0; z + bounds.d <= bp.hall.width; z += 2) {
      spots.push({ x, z, distance: Math.hypot(x + bounds.w / 2 - near.x, z + bounds.d / 2 - near.z) })
    }
  }
  spots.sort((a, b) => a.distance - b.distance)
  const total = (issues: Map<string, string[]>) => [...issues.values()].reduce((n, list) => n + list.length, 0)
  const before = total(known)
  for (const spot of spots) {
    const moved = shiftItem(bp, ref, spot.x - bounds.x, spot.z - bounds.z)
    if (total(findIssues(moved)) <= before) return moved
  }
  return bp
}

/** Solid wall kept between a new door and its neighbours. */
const DOOR_SPACING = 4

/** Moves a new door to the nearest clear stretch of wall, trying its own wall first. */
function settleDoor(bp: Blueprint, id: string): Blueprint {
  const door = bp.exits.find((e) => e.id === id)!
  const walls: Exit['wall'][] = ['south', 'north', 'east', 'west']
  for (const wall of [door.wall, ...walls.filter((w) => w !== door.wall)]) {
    const span = wallLength(wall, bp.hall)
    const near = wall === door.wall ? door.offset : Math.round((span - door.width) / 2)
    const offsets = Array.from({ length: Math.floor(span - door.width) + 1 }, (_, i) => i)
    offsets.sort((a, b) => Math.abs(a - near) - Math.abs(b - near))
    for (const offset of offsets) {
      const moved = placeDoor(bp, id, { wall, offset })
      const crowded = bp.exits.some(
        (e) =>
          e.id !== id && e.wall === wall &&
          offset < e.offset + e.width + DOOR_SPACING && e.offset < offset + door.width + DOOR_SPACING,
      )
      if (!crowded && !findIssues(moved).has(id)) return moved
    }
  }
  return bp
}

/** The first doors added are the ones every hall needs. */
function addDoor(bp: Blueprint): { bp: Blueprint; ref: ItemRef } {
  const missing = (['main', 'emergency'] as const).find((type) => !bp.exits.some((e) => e.type === type))
  const width = 6
  // The entrance and emergency exit go on opposite sides; further doors go where there are fewest.
  const busy = (wall: Exit['wall']) => bp.exits.filter((e) => e.wall === wall).length
  const quietest = (['east', 'west', 'north', 'south'] as const).reduce((a, b) => (busy(b) < busy(a) ? b : a))
  const wall = missing === 'main' ? 'south' : missing === 'emergency' ? 'north' : quietest
  const offset = Math.round((wallLength(wall, bp.hall) - width) / 2)
  const door: Exit = { id: newId(), wall, offset, width, type: missing ?? 'exit', clearance: 6 }
  return { ref: { kind: 'door', id: door.id }, bp: settleDoor({ ...bp, exits: [...bp.exits, door] }, door.id) }
}

export function addItem(bp: Blueprint, type: NewItem): { bp: Blueprint; ref: ItemRef } {
  if (type === 'stage' && bp.stage) return { bp, ref: { kind: 'stage', id: 'stage' } }
  if (type === 'door') return addDoor(bp)
  const made = create(bp, type)
  if (type === 'stage') return made
  return { ref: made.ref, bp: settle(made.bp, made.ref, { x: bp.hall.length / 2, z: bp.hall.width / 2 }) }
}

/** A hall has one stage, so that is the one thing that cannot be duplicated. */
export function duplicateItem(bp: Blueprint, ref: ItemRef): { bp: Blueprint; ref: ItemRef } {
  if (ref.kind === 'stage') return { bp, ref }
  const key: List = LISTS[ref.kind]
  const item = bp[key].find((i) => i.id === ref.id)
  const bounds = itemBounds(bp, ref)
  if (!item || !bounds) return { bp, ref }
  const copy = { ...item, id: newId() }
  if ('name' in copy && copy.name) copy.name = `${copy.name} copy`
  const copied = { kind: ref.kind, id: copy.id }
  const added = { ...bp, [key]: [...bp[key], copy] } as Blueprint
  if (ref.kind === 'door') return { ref: copied, bp: settleDoor(added, copy.id) }
  return { ref: copied, bp: settle(added, copied, { x: bounds.x + bounds.w / 2, z: bounds.z + bounds.d / 2 }) }
}

/**
 * Changes the room's size. Doors and lamps keep their relative places, the stage keeps its
 * distance from the wall behind it, and anything left outside is pulled in if it fits.
 */
export function resizeHall(bp: Blueprint, hall: Hall): Blueprint {
  const sx = hall.length / bp.hall.length
  const sz = hall.width / bp.hall.width
  let next: Blueprint = {
    ...bp,
    hall,
    exits: bp.exits.map((e) => {
      const width = Math.min(e.width, wallLength(e.wall, hall))
      const middle = ((e.offset + e.width / 2) * wallLength(e.wall, hall)) / wallLength(e.wall, bp.hall)
      return { ...e, width, offset: clamp(Math.round(middle - width / 2), 0, wallLength(e.wall, hall) - width) }
    }),
    lights: bp.lights.map((l) => ({ ...l, x: l.x * sx, z: l.z * sz, y: l.y + hall.height - bp.hall.height })),
  }
  if (bp.stage) {
    const { facing, x, z } = bp.stage
    const dx = facing === '-x' ? hall.length - bp.hall.length : facing.endsWith('z') ? Math.round(x * sx) - x : 0
    const dz = facing === '-z' ? hall.width - bp.hall.width : facing.endsWith('x') ? Math.round(z * sz) - z : 0
    next = shiftItem(next, { kind: 'stage', id: 'stage' }, dx, dz)
  }
  const pullIn = (ref: ItemRef) => {
    const b = itemBounds(next, ref)!
    const dx = b.w <= hall.length ? clamp(b.x, 0, hall.length - b.w) - b.x : 0
    const dz = b.d <= hall.width ? clamp(b.z, 0, hall.width - b.d) - b.z : 0
    if (dx || dz) next = shiftItem(next, ref, dx, dz)
  }
  if (next.stage) pullIn({ kind: 'stage', id: 'stage' })
  for (const [kind, key] of Object.entries(LISTS) as [ItemRef['kind'], List][]) {
    // Doors were fitted to their walls above.
    if (kind === 'door') continue
    for (const { id } of next[key]) pullIn({ kind, id })
  }
  return withSpots(next)
}

/** An empty room with a main entrance, an emergency exit and chandeliers down the middle. */
export function blankHall(hall: Hall): Blueprint {
  const door = (id: string, wall: 'north' | 'south', type: Exit['type']): Exit => ({
    id, wall, offset: Math.round(hall.length / 2 - 4), width: 8, type, clearance: 6,
  })
  const count = Math.max(1, Math.round(hall.length / 32))
  return {
    version: 1,
    unit: 'ft',
    hall,
    pillars: [],
    exits: [door('e1', 'north', 'emergency'), door('e2', 'south', 'main')],
    zones: [],
    tables: [],
    chairs: [],
    counters: [],
    parking: [],
    lights: Array.from({ length: count }, (_, i) => ({
      id: `l${i + 1}`, type: 'chandelier', x: ((i + 0.5) * hall.length) / count, y: hall.height - 5.5, z: hall.width / 2,
    })),
  }
}
