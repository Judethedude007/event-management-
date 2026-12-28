import type { Exit, Hall, Parking, Rect, Wall } from '../blueprint/types'

export const DOOR_HEIGHT = 8

/** Floor area that must stay clear in front of an exit, inside the hall. */
export function exitClearanceRect(exit: Exit, hall: Hall): Rect {
  const { offset, width, clearance } = exit
  switch (exit.wall) {
    case 'north':
      return { x: offset, z: 0, w: width, d: clearance }
    case 'south':
      return { x: offset, z: hall.width - clearance, w: width, d: clearance }
    case 'west':
      return { x: 0, z: offset, w: clearance, d: width }
    case 'east':
      return { x: hall.length - clearance, z: offset, w: clearance, d: width }
  }
}

/** A solid piece of wall: from..to along the wall, bottom..top in height. */
export interface WallPanel {
  from: number
  to: number
  bottom: number
  top: number
}

/** Splits a wall into solid panels, leaving a door-height gap at each exit. */
export function wallPanels(wall: Wall, hall: Hall, exits: Exit[]): WallPanel[] {
  const wallLength = wall === 'north' || wall === 'south' ? hall.length : hall.width
  const doorTop = Math.min(DOOR_HEIGHT, hall.height)
  const panels: WallPanel[] = []
  let cursor = 0
  const openings = exits.filter((e) => e.wall === wall).sort((a, b) => a.offset - b.offset)
  for (const { offset, width } of openings) {
    if (offset > cursor) panels.push({ from: cursor, to: offset, bottom: 0, top: hall.height })
    if (doorTop < hall.height) {
      panels.push({ from: offset, to: offset + width, bottom: doorTop, top: hall.height })
    }
    cursor = Math.max(cursor, offset + width)
  }
  if (cursor < wallLength) {
    panels.push({ from: cursor, to: wallLength, bottom: 0, top: hall.height })
  }
  return panels
}

const CAR_BAY = { width: 9, length: 18 }
const BUS_BAY = { width: 12, length: 40 }

/**
 * Divides a parking zone into its declared number of bays.
 * Bays are stretched to fill the zone, so a crowded zone yields undersized bays.
 */
export function parkingBays(zone: Parking): Rect[] {
  const carArea = zone.carBays * CAR_BAY.width * CAR_BAY.length
  const busArea = zone.busBays * BUS_BAY.width * BUS_BAY.length
  if (carArea + busArea === 0) return []

  // Cars and buses share the zone along its longer side, in proportion to the area they need.
  const carShare = carArea / (carArea + busArea)
  const alongX = zone.w >= zone.d
  const cars: Rect = alongX
    ? { x: zone.x, z: zone.z, w: zone.w * carShare, d: zone.d }
    : { x: zone.x, z: zone.z, w: zone.w, d: zone.d * carShare }
  const buses: Rect = alongX
    ? { x: zone.x + cars.w, z: zone.z, w: zone.w - cars.w, d: zone.d }
    : { x: zone.x, z: zone.z + cars.d, w: zone.w, d: zone.d - cars.d }

  return [
    ...divide(cars, zone.carBays, CAR_BAY.length / CAR_BAY.width),
    ...divide(buses, zone.busBays, BUS_BAY.length / BUS_BAY.width),
  ]
}

/** One or two rows of bays, so every bay opens onto an edge of the zone. */
function divide(area: Rect, count: number, idealRatio: number): Rect[] {
  if (count === 0) return []
  const alongX = area.w >= area.d
  const long = alongX ? area.w : area.d
  const short = alongX ? area.d : area.w

  const layout = (rows: number) => {
    const perRow = Math.ceil(count / rows)
    const bayWidth = long / perRow
    const bayLength = short / rows
    return { perRow, bayWidth, bayLength, error: Math.abs(Math.log(bayLength / bayWidth / idealRatio)) }
  }
  const one = layout(1)
  const two = layout(2)
  const { perRow, bayWidth, bayLength } = two.error < one.error ? two : one

  return Array.from({ length: count }, (_, i) => {
    const along = (i % perRow) * bayWidth
    const across = Math.floor(i / perRow) * bayLength
    return alongX
      ? { x: area.x + along, z: area.z + across, w: bayWidth, d: bayLength }
      : { x: area.x + across, z: area.z + along, w: bayLength, d: bayWidth }
  })
}
