import type { Exit, Facing, Hall, Stage, Wall } from '../blueprint/types'

export const WALLS: Wall[] = ['north', 'south', 'east', 'west']

/**
 * Each wall is built in its own local frame: x along the wall, y up, z into the hall.
 * On the south and west walls local x runs opposite to the blueprint's offset.
 */
export function wallFrame(wall: Wall, hall: Hall) {
  const { length, width } = hall
  const frames = {
    north: { position: [0, 0, 0], rotation: 0, span: length, flipped: false },
    south: { position: [length, 0, width], rotation: Math.PI, span: length, flipped: true },
    west: { position: [0, 0, width], rotation: Math.PI / 2, span: width, flipped: true },
    east: { position: [length, 0, 0], rotation: -Math.PI / 2, span: width, flipped: false },
  } satisfies Record<Wall, { position: [number, number, number]; rotation: number; span: number; flipped: boolean }>
  return frames[wall]
}

/** Door openings on a wall in its local frame, left to right. */
export function localDoors(wall: Wall, hall: Hall, exits: Exit[]) {
  const { span, flipped } = wallFrame(wall, hall)
  return exits
    .filter((e) => e.wall === wall)
    .map((e) => {
      const from = flipped ? span - e.offset - e.width : e.offset
      return { id: e.id, type: e.type, from, to: from + e.width }
    })
    .sort((a, b) => a.from - b.from)
}

/** Solid wall between doors, divided into panel bays about 10 ft wide. */
export function wallBays(span: number, doors: { from: number; to: number }[]) {
  const bays: { from: number; to: number }[] = []
  let start = 0
  for (const door of [...doors, { from: span, to: span }]) {
    const from = start
    const length = door.from - from
    start = Math.max(start, door.to)
    if (length < 1) continue
    const count = Math.max(1, Math.round(length / 10))
    for (let b = 0; b < count; b++) {
      bays.push({ from: from + (b * length) / count, to: from + ((b + 1) * length) / count })
    }
  }
  return bays
}

/** The wall behind a stage that faces the given way. */
export const wallBehind = (facing: Facing): Wall =>
  ({ '+x': 'west', '-x': 'east', '+z': 'north', '-z': 'south' } as const)[facing]

/** Curtains hang on the wall when the stage stands close to it; otherwise they stand on their own. */
export function stageBacksOnWall({ facing, x, z, depth }: Stage, hall: Hall): boolean {
  const toWall = { '+x': x, '-x': hall.length - x, '+z': z, '-z': hall.width - z }[facing]
  return toWall - depth / 2 <= 6
}
