import { doorLabel } from '../blueprint/doors'
import { OPPOSITE, withSpots } from '../blueprint/edit'
import type { Blueprint, Counter, Exit, Facing, Pillar, Rect, Stage, Zone } from '../blueprint/types'
import { benchLength, diningLayout } from '../geometry/dining'
import { findIssues, HALL_ISSUE, queueRect } from '../geometry/collision'
import { exitClearanceRect } from '../geometry/footprints'
import { hiddenStageShare, layoutSeating, overlaps } from '../geometry/seating'
import { isOnStage, platformRect, stepsRect } from '../geometry/stage'
import { fill, grow, seatsIn, type Block, type Floor } from './fill'
import { usesSittings, type EventType, type PlanRequest, type SeatingStyle } from './request'
import { FOOD_SIZE, spacingsFor, stageSizeFor, type Spacing } from './spacing'

export interface Plan {
  title: string
  blueprint: Blueprint
  /** Chairs for guests. */
  seats: number
  /** Guests it can take, counting sittings. */
  holds: number
  fits: boolean
  facts: string[]
  warnings: string[]
}

export interface PlanResult {
  request: PlanRequest
  /** The layout the plans were made for. */
  base: Blueprint
  plans: Plan[]
  /** The most guests any of the layouts can take in the chosen style. */
  maximum: number
  /** What would work instead, when the guests do not fit. */
  advice: string[]
}

/* The planner turns the hall so the stage is at x = 0 facing +x. Turning twice is no change. */

function turner(facing: Facing, bp: Blueprint) {
  const { length, width } = bp.hall
  const alongX = facing.endsWith('x')
  const far = facing.startsWith('-')
  const deep = alongX ? length : width
  const toLocal = (r: Rect): Rect => {
    const [x, w, z, d] = alongX ? [r.x, r.w, r.z, r.d] : [r.z, r.d, r.x, r.w]
    return { x: far ? deep - x - w : x, z, w, d }
  }
  const toHall = (r: Rect): Rect => {
    const x = far ? deep - r.x - r.w : r.x
    return alongX ? { x, z: r.z, w: r.w, d: r.d } : { x: r.z, z: x, w: r.d, d: r.w }
  }
  const sideToHall = (side: Facing): Facing => {
    if (side === '+x') return facing
    if (side === '-x') return OPPOSITE[facing]
    return alongX ? side : side === '+z' ? '+x' : '-x'
  }
  return { deep, wide: alongX ? width : length, toLocal, toHall, sideToHall }
}

const pillarToLocal = (p: Pillar, toLocal: (r: Rect) => Rect, turned: boolean): Pillar => {
  const { x, z } = toLocal({ x: p.x, z: p.z, w: 0, d: 0 })
  return p.shape === 'square' && turned ? { ...p, x, z, width: p.depth, depth: p.width } : { ...p, x, z }
}

/** A stage in the middle of a wall with no door in the way; the short walls are tried first. */
function placeStage(bp: Blueprint, event: EventType): Stage | undefined {
  const { hall, exits, pillars } = bp
  const { length, width } = hall
  const size = stageSizeFor(event)
  const facings: Facing[] = length >= width ? ['+x', '-x', '+z', '-z'] : ['+z', '-z', '+x', '-x']
  for (const shrink of [1, 0.75, 0.5]) {
    for (const facing of facings) {
      const alongX = facing.endsWith('x')
      const [deep, wide] = alongX ? [length, width] : [width, length]
      const stage: Stage = {
        x: 0, z: 0, facing, height: size.height, decor: 'floral_arch',
        width: Math.max(12, Math.round(Math.min(size.width, wide * 0.55) * shrink)),
        depth: Math.max(8, Math.round(Math.min(size.depth, deep * 0.2) * shrink)),
      }
      const back = 2 + stage.depth / 2
      const room = Math.floor((wide - stage.width) / 2)
      for (let step = 0; step <= room; step++) {
        for (const side of step ? [-1, 1] : [1]) {
          const across = wide / 2 + side * step
          const from = facing.startsWith('+') ? back : deep - back
          const placed = alongX ? { ...stage, x: from, z: across } : { ...stage, x: across, z: from }
          const clear = [...exits.map((e) => exitClearanceRect(e, hall)), ...pillars.map((p) => pillarBox(p))]
          if (![platformRect(placed), stepsRect(placed)].some((r) => clear.some((c) => overlaps(r, c)))) return placed
        }
      }
    }
  }
  return undefined
}

const pillarBox = (p: Pillar): Rect => {
  const [w, d] = p.shape === 'round' ? [p.diameter, p.diameter] : [p.width, p.depth]
  return { x: p.x - w / 2, z: p.z - d / 2, w, d }
}

interface Food {
  counter: Rect
  queue: Rect
  side: Facing
}

interface Room {
  deep: number
  wide: number
  /** Distance from the wall behind the stage to where guests may start. */
  front: number
  doors: Rect[]
  pillars: Pillar[]
  /** Other counters, such as gifts, that stay where they are. */
  fixed: Rect[]
  axis: number
}

/** Food sections along the walls, as far from the stage as they will go. */
function placeFood(count: number, room: Room, s: Spacing, backFirst: boolean): Food[] {
  const { deep, wide, front } = room
  const { length, depth, offWall } = FOOD_SIZE
  const back: Food[] = []
  for (let z = 3; z + length <= wide - 3; z++) {
    const x = deep - offWall - depth
    back.push({ counter: { x, z, w: depth, d: length }, queue: { x: x - s.queue, z, w: s.queue, d: length }, side: '-x' })
  }
  // From both corners inward, so the middle of the hall stays open.
  back.sort((a, b) => Math.abs(b.counter.z + length / 2 - wide / 2) - Math.abs(a.counter.z + length / 2 - wide / 2))
  const sides: Food[] = []
  for (let x = Math.floor(deep - length - 3); x >= front; x--) {
    sides.push(
      { counter: { x, z: offWall, w: length, d: depth }, queue: { x, z: offWall + depth, w: length, d: s.queue }, side: '+z' },
      {
        counter: { x, z: wide - offWall - depth, w: length, d: depth },
        queue: { x, z: wide - offWall - depth - s.queue, w: length, d: s.queue },
        side: '-z',
      },
    )
  }
  const placed: Food[] = []
  const solid = [...room.doors, ...room.pillars.map(pillarBox), ...room.fixed]
  for (const slot of backFirst ? [...back, ...sides] : [...sides, ...back]) {
    if (placed.length >= count) break
    if (slot.queue.x < front || slot.queue.z < 0 || slot.queue.z + slot.queue.d > wide) continue
    if ([slot.counter, slot.queue].some((r) => solid.some((o) => overlaps(r, o)))) continue
    const crowded = placed.some(
      (p) =>
        overlaps(grow(p.counter, s.aisle), slot.counter) ||
        overlaps(p.queue, slot.queue) ||
        overlaps(p.queue, slot.counter) ||
        overlaps(p.counter, slot.queue),
    )
    if (!crowded) placed.push(slot)
  }
  return placed
}

/** Share of the guests who need a place at a table at the same time in a mixed layout. */
const tableShare = (sittings: number) => (sittings > 1 ? 1 / sittings : 0.5)

interface Seating {
  blocks: Block[]
  holds: number
}

/** Fills the floor for a number of guests, or with as many as possible. */
function seat(style: SeatingStyle, floor: Floor, s: Spacing, sittings: number, guests = Infinity): Seating {
  if (style !== 'mixed') {
    const kind = style === 'round' ? 'banquet' : style
    const times = style === 'dining' ? sittings : 1
    const need = Math.ceil(guests / times)
    let blocks = fill(kind, floor, s, need)
    // Aiming for a number can paint itself into a corner; filling the hall and stopping early cannot.
    if (guests !== Infinity && seatsIn(blocks) < need) blocks = enough(fill(kind, floor, s), need)
    return { blocks, holds: seatsIn(blocks) * times }
  }

  // Rows in front, long tables behind. Try each place to divide the hall between them.
  const { region } = floor
  const share = tableShare(sittings)
  const part = (from: number, to: number): Floor => ({ ...floor, region: { ...region, x: from, w: to - from } })
  const end = region.x + region.w
  const holdsOf = (rows: number, tables: number) => Math.min(rows + tables, Math.floor(tables / share + 1e-6))
  let best: { at: number; rows: Block[]; tables: Block[]; holds: number } | null = null
  for (let at = region.x + 6; at <= end - 8; at += Math.max(2, Math.round(region.w / 40))) {
    const rows = fill('theater', part(region.x, at), s, Infinity, true)
    const tables = fill('dining', part(at + s.aisle, end), s, Infinity, true)
    const holds = holdsOf(seatsIn(rows), seatsIn(tables))
    if (!best || holds > best.holds) best = { at, rows, tables, holds }
  }
  if (!best || best.holds === 0) return { blocks: [], holds: 0 }

  const target = Math.min(guests, best.holds)
  // Where the rows run out, the rest sit at the tables.
  const inRows = Math.min(seatsIn(best.rows), target - Math.ceil(target * share - 1e-6))
  const atTables = target - inRows
  let rows = fill('theater', part(region.x, best.at), s, inRows)
  if (seatsIn(rows) < inRows) rows = enough(best.rows, inRows)
  const behind = Math.max(region.x, ...rows.map((b) => b.zone.x + b.zone.w + s.aisle))
  let tables = fill('dining', part(behind, end), s, atTables)
  if (seatsIn(tables) < atTables) tables = enough(best.tables, atTables)
  return { blocks: [...rows, ...tables], holds: holdsOf(seatsIn(rows), seatsIn(tables)) }
}

/** The first blocks that together have enough seats. */
function enough(blocks: Block[], need: number): Block[] {
  let total = 0
  return blocks.filter((b) => {
    if (total >= need) return false
    total += b.seats
    return true
  })
}

interface Draft extends Seating {
  food: Food[]
}

/** Prepares the hall once; the result can then be filled with any spacing and style. */
function prepare(base: Blueprint, event: EventType) {
  const stage = base.stage ?? placeStage(base, event)
  const facing = stage?.facing ?? '+x'
  const turn = turner(facing, base)
  const stageRects = stage ? [platformRect(stage), stepsRect(stage)].map(turn.toLocal) : []
  const kept = base.counters.filter((c) => c.category !== 'food')
  const platform = stageRects[0]
  const room = (s: Spacing): Room => ({
    deep: turn.deep,
    wide: turn.wide,
    front: Math.max(s.wall, ...stageRects.map((r) => r.x + r.w + s.front)),
    doors: base.exits.map((e) => turn.toLocal(exitClearanceRect(e, base.hall))),
    pillars: base.pillars.map((p) => pillarToLocal(p, turn.toLocal, facing.endsWith('z'))),
    fixed: kept.flatMap((c) => [turn.toLocal(counterBox(c)), turn.toLocal(queueRect(c))]),
    axis: platform ? platform.z + platform.d / 2 : turn.wide / 2,
  })

  function draft(style: SeatingStyle, s: Spacing, sittings: number, foodCount: number, guests: number): { most: number; draft: Draft } {
    const r = room(s)
    let best: { most: number; food: Food[]; floor: Floor } | null = null
    let limit = 0
    for (const backFirst of foodCount ? [true, false] : [true]) {
      const food = placeFood(foodCount, r, s, backFirst)
      const floor: Floor = {
        region: { x: r.front, z: s.wall, w: r.deep - s.wall - r.front, d: r.wide - s.wall * 2 },
        blocked: [...r.doors, ...r.fixed.map((f) => grow(f, s.aisle)), ...food.flatMap((f) => [grow(f.counter, s.aisle), f.queue])],
        pillars: r.pillars,
        axis: r.axis,
      }
      const most = floor.region.w > 5 && floor.region.d > 5 ? seat(style, floor, s, sittings).holds : 0
      // All the food sections come first; then the back wall, unless the guests only fit the other way.
      const better =
        !best || food.length > best.food.length || (food.length === best.food.length && best.most < guests && most > best.most)
      if (!best || food.length > best.food.length) limit = most
      else if (food.length === best.food.length) limit = Math.max(limit, most)
      if (better) best = { most, food, floor }
    }
    const { most, food, floor } = best!
    return { most: limit, draft: { food, ...(most ? seat(style, floor, s, sittings, Math.min(guests, most)) : { blocks: [], holds: 0 }) } }
  }

  function build({ blocks, food }: Draft, sittings: number): Blueprint {
    const zones = blocks.map(({ zone }): Zone => {
      const placed = { ...zone, ...turn.toHall(zone) }
      if (placed.type === 'banquet') return placed
      const turned = { ...placed, facing: turn.sideToHall('-x') }
      return turned.type === 'dining' ? { ...turned, sittings } : turned
    })
    const counters = food.map(({ counter, queue, side }, i): Counter => {
      const { x, z, w, d } = turn.toHall(counter)
      return {
        id: `${zones[0]?.id ?? 'p'}-food${i + 1}`, name: `Food ${i + 1}`, category: 'food', shape: 'rect', x, z,
        points: [[0, 0], [w, 0], [w, d], [0, d]], height: 3,
        queueSide: turn.sideToHall(side), queueDepth: side.endsWith('x') ? queue.w : queue.d,
      }
    })
    const next: Blueprint = {
      ...base,
      zones,
      tables: [],
      chairs: base.chairs.filter((c) => isOnStage(base.stage, c)),
      counters: [...kept, ...counters],
    }
    return stage && !base.stage ? withSpots({ ...next, stage }) : next
  }
  return { draft, build }
}

function counterBox({ x, z, points }: Counter): Rect {
  const xs = points.map((p) => p[0])
  const zs = points.map((p) => p[1])
  const [left, top] = [Math.min(...xs), Math.min(...zs)]
  return { x: x + left, z: z + top, w: Math.max(...xs) - left, d: Math.max(...zs) - top }
}

const feet = (n: number) => `${Math.round(n * 100) / 100} ft`
const many = (n: number) => n.toLocaleString('en-US')

function describe({ style, sittings }: PlanRequest, s: Spacing, bp: Blueprint, seats: number): string[] {
  const has = (type: Zone['type']) => bp.zones.some((z) => z.type === type)
  const facts: string[] = [`Walkways at least ${feet(s.aisle)}`]
  if (bp.counters.some((c) => c.category === 'food')) facts[0] += '; food queues can stand next to seats'
  if (bp.zones.some((z) => z.type !== 'banquet' && z.centerAisle > 0)) facts.push(`Center aisle ${feet(s.center)}`)
  if (has('theater')) facts.push(`Rows every ${feet(s.rowPitch)}, chairs every ${feet(s.seatWidth)}`)
  const benches = bp.zones.flatMap((z) => (z.type === 'dining' ? diningLayout(z).tables.map((t) => t.chairs.length / z.sides) : []))
  if (benches.length) {
    const sizes = [...new Set(benches)].sort((a, b) => b - a)
    facts.push(`Tables for ${sizes.map((n) => `${n} on each side (${benchLength(n)} ft)`).join(' or ')}`)
  }
  if (has('dining')) facts.push(`Serving aisles ${feet(s.serveAisle)}, other gaps ${feet(s.rowGap)}`)
  if (has('banquet')) {
    facts.push(`${s.chairsPerTable} guests to a table, ${feet(s.tablePitch - 8.5)} between chair backs`)
  }
  if (style === 'mixed') {
    const tables = layoutSeating({ ...bp, zones: bp.zones.filter((z) => z.type === 'dining'), tables: [], chairs: [] }).seats.length
    facts.push(`${many(seats - tables)} seats in rows, ${many(tables)} at tables`)
    facts.push(`${many(tables)} table seats × ${sittings} ${sittings === 1 ? 'sitting' : 'sittings'} = ${many(tables * sittings)} guests served`)
  }
  return facts
}

/** Guests one food section can serve before the queue gets long. */
const GUESTS_PER_FOOD = 150
/** Beyond this, faces on stage are hard to make out. */
const FAR = 80

function findWarnings(request: PlanRequest, s: Spacing, bp: Blueprint, holds: number, issues: Map<string, string[]>): string[] {
  const warnings: string[] = []
  const { guests, food, style, sittings } = request
  const here = Math.min(guests, holds)
  const { stage } = bp
  const foodPlaced = bp.counters.filter((c) => c.category === 'food').length
  if (foodPlaced < food) warnings.push(`Only ${foodPlaced} of ${food} food sections fit.`)

  const eatingAtOnce = usesSittings(style) ? here / sittings : here
  if (foodPlaced && eatingAtOnce / foodPlaced > GUESTS_PER_FOOD) {
    warnings.push(`About ${many(Math.round(eatingAtOnce / foodPlaced))} guests per food section; expect long queues above ${GUESTS_PER_FOOD}.`)
  }
  const waysOut = bp.exits.filter((e: Exit) => e.type !== 'service').length
  const wanted = here > 1000 ? 4 : here > 500 ? 3 : 2
  if (waysOut < wanted) {
    warnings.push(`${many(here)} people in the hall at once usually need at least ${wanted} ways out; this hall has ${waysOut}. Check your local rules.`)
  }
  for (const text of issues.get(HALL_ISSUE) ?? []) warnings.push(`${text}.`)
  if (usesSittings(style) && !bp.exits.some((e) => e.type === 'service')) {
    warnings.push(`No ${doorLabel('service').toLowerCase()} door for bringing out food.`)
  }
  if (s.chairsPerTable === 10 && style === 'round') warnings.push('Ten chairs at a 5 ft table is a tight squeeze.')

  if (stage) {
    const { seats } = layoutSeating(bp)
    const guestsSeats = seats.filter((seat) => !seat.onStage)
    const hidden = bp.pillars.length ? guestsSeats.filter((seat) => hiddenStageShare(seat, stage, bp.pillars) > 0.25).length : 0
    if (hidden) warnings.push(`Pillars hide part of the stage from ${many(hidden)} seats.`)
    const farthest = Math.max(0, ...guestsSeats.map((seat) => Math.hypot(seat.x - stage.x, seat.z - stage.z)))
    if (farthest > FAR) warnings.push(`The farthest guest sits ${Math.round(farthest)} ft from the stage; consider a screen.`)
  } else {
    warnings.push('There is no clear wall for a stage, so none was added.')
  }
  return warnings
}

/** Suggests up to three layouts for the current hall. Doors, pillars and an existing stage stay put. */
export function planLayouts(base: Blueprint, request: PlanRequest): PlanResult {
  const { guests, event, style, food } = request
  const sittings = usesSittings(style) ? request.sittings : 1
  const spacings = spacingsFor(event)
  const { draft, build } = prepare(base, event)
  const existing = findIssues({ ...base, zones: [], tables: [], counters: [], chairs: [] })

  let maximum = 0
  const plans: Plan[] = []
  for (const s of spacings) {
    const made = draft(style, s, sittings, food, guests)
    const blueprint = build(made.draft, sittings)
    const issues = findIssues(blueprint)
    // Every layout goes through the same checks as Arrange, and is dropped if it adds a problem.
    const added = [...issues].some(([id, list]) => id !== HALL_ISSUE && list.some((text) => !existing.get(id)?.includes(text)))
    if (added || made.draft.blocks.length === 0) continue
    const seats = seatsIn(made.draft.blocks)
    const { holds } = made.draft
    maximum = Math.max(maximum, made.most, holds)
    plans.push({
      title: s.title,
      blueprint,
      seats,
      holds,
      fits: holds >= guests,
      facts: describe({ ...request, sittings }, s, blueprint, seats),
      warnings: findWarnings({ ...request, sittings }, s, blueprint, holds, issues),
    })
  }
  plans.sort((a, b) => Number(b.fits) - Number(a.fits) || (a.fits ? 0 : b.holds - a.holds))

  const advice: string[] = []
  if (maximum < guests) {
    const tight = spacings[spacings.length - 1]
    const most = (other: SeatingStyle, times: number) => draft(other, tight, times, food, guests).most
    const atOnce = most('dining', 1)
    const needed = atOnce ? Math.ceil(guests / atOnce) : Infinity
    if (style !== 'theater') {
      const rows = most('theater', 1)
      if (rows >= guests) advice.push(`Theatre rows would fit them: up to ${many(rows)}.`)
    }
    if (needed <= 10) advice.push(`Dining rows would need ${needed} sittings (food rounds) of up to ${many(atOnce)} guests.`)
    if (advice.length === 0) advice.push('No seating style here fits that many. Use a larger hall or fewer guests.')
  }
  return { request, base, plans, maximum, advice }
}
