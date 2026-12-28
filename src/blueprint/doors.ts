import type { Blueprint, Exit, Hall, Rect, Wall } from './types'

export const DOOR_TYPES: [Exit['type'], string][] = [
  ['main', 'Entrance'],
  ['exit', 'Exit'],
  ['emergency', 'Emergency exit'],
  ['service', 'Service'],
]
export const DOOR_WIDTH = { min: 3, max: 24 }

export const doorLabel = (type: Exit['type']) => DOOR_TYPES.find(([t]) => t === type)![1]

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high))

export const wallLength = (wall: Wall, hall: Hall) => (wall === 'north' || wall === 'south' ? hall.length : hall.width)

/** The doorway on the plan, as a strip one foot deep just inside the wall. */
export function doorRect({ wall, offset, width }: Exit, hall: Hall): Rect {
  if (wall === 'north' || wall === 'south') return { x: offset, z: wall === 'north' ? 0 : hall.width - 1, w: width, d: 1 }
  return { x: wall === 'west' ? 0 : hall.length - 1, z: offset, w: 1, d: width }
}

/** Puts a door on a wall, kept between the corners. */
export function placeDoor(bp: Blueprint, id: string, to: Partial<Pick<Exit, 'wall' | 'offset' | 'width'>>): Blueprint {
  return {
    ...bp,
    exits: bp.exits.map((exit) => {
      if (exit.id !== id) return exit
      const door = { ...exit, ...to }
      const span = wallLength(door.wall, bp.hall)
      const width = Math.min(door.width, span)
      return { ...door, width, offset: clamp(door.offset, 0, span - width) }
    }),
  }
}

/** The wall nearest a point, and how far along it the point is. */
export function nearestWall({ x, z }: { x: number; z: number }, hall: Hall): { wall: Wall; along: number } {
  const distances: [Wall, number][] = [
    ['north', z],
    ['south', hall.width - z],
    ['west', x],
    ['east', hall.length - x],
  ]
  const [wall] = distances.reduce((a, b) => (b[1] < a[1] ? b : a))
  return { wall, along: wall === 'north' || wall === 'south' ? x : z }
}
