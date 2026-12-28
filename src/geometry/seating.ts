import type { Blueprint, Pillar, Rect, Stage, Zone } from '../blueprint/types'
import { diningLayout, type Dining, type LongTable } from './dining'
import { facingAngle } from './facing'
import { isOnStage, stageLayout, STEP_RUN, toHall } from './stage'

export interface Seat {
  id: string
  /** The block, table or stage it belongs to. */
  owner: string
  /** Row number within a theater block, counted from the stage. */
  row?: number
  label: string
  x: number
  /** Height of the floor it stands on. */
  y: number
  z: number
  onStage?: boolean
  /** Rotation about Y that turns a model's +z front toward where the seat faces. */
  heading: number
}

export interface Table {
  id: string
  x: number
  z: number
  radius: number
}

type Theater = Extract<Zone, { type: 'theater' }>
type Banquet = Extract<Zone, { type: 'banquet' }>

export function pillarRect(p: Pillar): Rect {
  const w = p.shape === 'round' ? p.diameter : p.width
  const d = p.shape === 'round' ? p.diameter : p.depth
  return { x: p.x - w / 2, z: p.z - d / 2, w, d }
}

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.d && b.z < a.z + a.d

const rowName = (row: number): string =>
  (row >= 26 ? rowName(Math.floor(row / 26) - 1) : '') + String.fromCharCode(65 + (row % 26))

/** Row A is the row nearest the stage. Seats whose space touches a pillar are left out. */
export function theaterSeats(zone: Theater, pillars: Rect[]): Seat[] {
  const alongX = zone.facing.endsWith('x')
  const towardLow = zone.facing.startsWith('-')
  const length = alongX ? zone.w : zone.d
  const across = alongX ? zone.d : zone.w
  const rows = Math.floor(length / zone.rowPitch)
  const perSide = Math.floor((across - zone.centerAisle - zone.sideAisle * 2) / 2 / zone.seatWidth)
  const seats: Seat[] = []

  for (let row = 0; row < rows; row++) {
    const depth = (row + 0.5) * zone.rowPitch
    const a = towardLow ? depth : length - depth
    for (let col = 0; col < perSide * 2; col++) {
      const fromAisle = zone.centerAisle / 2 + (Math.abs(col - perSide + 0.5)) * zone.seatWidth
      const b = across / 2 + (col < perSide ? -fromAisle : fromAisle)
      const x = zone.x + (alongX ? a : b)
      const z = zone.z + (alongX ? b : a)
      const w = alongX ? zone.rowPitch : zone.seatWidth
      const d = alongX ? zone.seatWidth : zone.rowPitch
      if (pillars.some((p) => overlaps(p, { x: x - w / 2, z: z - d / 2, w, d }))) continue
      seats.push({
        id: `${zone.id}-${row}-${col}`,
        owner: zone.id,
        row,
        label: `Row ${rowName(row)}, seat ${col + 1}`,
        x,
        y: 0,
        z,
        heading: facingAngle(zone.facing),
      })
    }
  }
  return seats
}

export function banquetTables(zone: Banquet): Table[] {
  const cols = Math.floor(zone.w / zone.tablePitch)
  const rows = Math.floor(zone.d / zone.tablePitch)
  const x0 = zone.x + (zone.w - (cols - 1) * zone.tablePitch) / 2
  const z0 = zone.z + (zone.d - (rows - 1) * zone.tablePitch) / 2
  return Array.from({ length: cols * rows }, (_, i) => ({
    id: `${zone.id}-t${i + 1}`,
    x: x0 + (i % cols) * zone.tablePitch,
    z: z0 + Math.floor(i / cols) * zone.tablePitch,
    radius: zone.tableDiameter / 2,
  }))
}

/** Every chair and table in the hall, plus the two places on the couple's sofa. */
export function layoutSeating({ zones, pillars, tables: singles, chairs, stage }: Blueprint) {
  const pillarRects = pillars.map(pillarRect)
  const seats: Seat[] = []
  const tables: Table[] = []
  const longTables: LongTable[] = []
  const addTable = (table: Table, places: number) => {
    tables.push(table)
    const number = tables.length + longTables.length
    for (let i = 0; i < places; i++) {
      const angle = ((i + 0.5) / places) * Math.PI * 2
      const reach = table.radius + 1
      seats.push({
        id: `${table.id}-${i}`,
        owner: table.id,
        label: `Table ${number}, seat ${i + 1}`,
        x: table.x + Math.sin(angle) * reach,
        y: 0,
        z: table.z + Math.cos(angle) * reach,
        heading: angle + Math.PI,
      })
    }
  }

  const addLongTable = (table: LongTable) => {
    longTables.push(table)
    const number = tables.length + longTables.length
    table.chairs.forEach((chair, i) => {
      seats.push({ id: `${table.id}-${i}`, owner: table.id, label: `Table ${number}, seat ${i + 1}`, y: 0, ...chair })
    })
  }

  for (const zone of zones) {
    if (zone.type === 'theater') seats.push(...theaterSeats(zone, pillarRects))
    else if (zone.type === 'banquet') for (const table of banquetTables(zone)) addTable(table, zone.chairsPerTable)
    else for (const table of diningLayout(zone).tables) addLongTable(table)
  }
  for (const t of singles) addTable({ id: t.id, x: t.x, z: t.z, radius: t.diameter / 2 }, t.chairs)

  let onStageCount = 0
  let looseCount = 0
  for (const c of chairs) {
    const onStage = isOnStage(stage, c)
    seats.push({
      id: c.id,
      owner: onStage ? 'stage' : c.id,
      label: onStage ? `Stage chair ${++onStageCount}` : `Chair ${++looseCount}`,
      x: c.x,
      y: onStage ? stage!.height : 0,
      z: c.z,
      heading: (c.heading * Math.PI) / 180,
      onStage,
    })
  }
  return { seats, tables, longTables, sofa: stage ? sofaSeats(stage) : [] }
}

/** Left and right are the sitter's own, looking out at the guests. */
function sofaSeats(stage: Stage): Seat[] {
  const heading = facingAngle(stage.facing)
  const { sofaZ } = stageLayout(stage)
  return [1, -1].map((side) => {
    const [x, z] = toHall(stage, heading, [side * 1.18, sofaZ + 0.1])
    const name = side === 1 ? 'left' : 'right'
    return { id: `sofa-${name}`, owner: 'stage', label: `Couple's sofa, ${name} side`, x, y: stage.height, z, heading, onStage: true }
  })
}

/** Gaps wider than this in front of a block are open floor, not an aisle to the stage. */
const MAX_AISLE_REACH = 12

/** The center aisle of a block of rows, stretched to the stage steps when they are straight ahead. */
export function aisleRect(zone: Theater | Dining, stage: Stage | undefined): Rect {
  const alongX = zone.facing.endsWith('x')
  const toLow = zone.facing.startsWith('-')
  const across = alongX ? zone.z + zone.d / 2 : zone.x + zone.w / 2
  let low = alongX ? zone.x : zone.z
  let high = low + (alongX ? zone.w : zone.d)

  if (stage && Math.abs(facingAngle(stage.facing) - facingAngle(zone.facing)) === Math.PI) {
    const center = alongX ? stage.x : stage.z
    const sideways = Math.abs((alongX ? stage.z : stage.x) - across)
    const front = center + (toLow ? 1 : -1) * (stage.depth / 2 + STEP_RUN)
    const gap = toLow ? low - front : front - high
    if (sideways < 2 && gap > 0 && gap <= MAX_AISLE_REACH) {
      if (toLow) low = front
      else high = front
    }
  }
  const start = across - zone.centerAisle / 2
  return alongX
    ? { x: low, z: start, w: high - low, d: zone.centerAisle }
    : { x: start, z: low, w: zone.centerAisle, d: high - low }
}

/** How far a guest turns from facing straight ahead to look at the stage, in degrees. */
export function turnToStage(seat: Seat, stage: Stage): number {
  const toward = Math.atan2(stage.x - seat.x, stage.z - seat.z) - seat.heading
  return Math.abs((Math.atan2(Math.sin(toward), Math.cos(toward)) * 180) / Math.PI)
}

/** Share of the stage front (0 to 1) that pillars hide from a seat. */
export function hiddenStageShare(seat: Seat, stage: Stage, pillars: Pillar[]): number {
  const rects = pillars.map(pillarRect)
  const acrossX = stage.facing.endsWith('z')
  const samples = 40
  let hidden = 0
  for (let i = 0; i < samples; i++) {
    const t = ((i + 0.5) / samples - 0.5) * stage.width
    const tx = stage.x + (acrossX ? t : 0)
    const tz = stage.z + (acrossX ? 0 : t)
    if (rects.some((r) => segmentHitsRect(seat.x, seat.z, tx, tz, r))) hidden++
  }
  return hidden / samples
}

/** A chair to start in: the clearest view, about a third of the way back and near the middle. */
export function bestSeat(seats: Seat[], { stage, pillars }: Blueprint): Seat | undefined {
  if (!stage) return seats[0]
  const distances = seats.map((s) => Math.hypot(s.x - stage.x, s.z - stage.z))
  const ideal = Math.min(...distances) + (Math.max(...distances) - Math.min(...distances)) / 4
  const alongX = stage.facing.endsWith('x')
  let best: Seat | undefined
  let bestScore = Infinity
  seats.forEach((seat, i) => {
    if (seat.onStage) return
    const sideways = Math.abs(alongX ? seat.z - stage.z : seat.x - stage.x)
    const score = Math.abs(distances[i] - ideal) + sideways + hiddenStageShare(seat, stage, pillars) * 200
    if (score < bestScore) [best, bestScore] = [seat, score]
  })
  return best
}

function segmentHitsRect(ax: number, az: number, bx: number, bz: number, r: Rect): boolean {
  let enter = 0
  let exit = 1
  for (const [start, delta, low, high] of [
    [ax, bx - ax, r.x, r.x + r.w],
    [az, bz - az, r.z, r.z + r.d],
  ]) {
    if (delta === 0) {
      if (start < low || start > high) return false
      continue
    }
    const t1 = (low - start) / delta
    const t2 = (high - start) / delta
    enter = Math.max(enter, Math.min(t1, t2))
    exit = Math.min(exit, Math.max(t1, t2))
  }
  return enter <= exit
}
