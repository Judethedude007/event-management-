export type Direction = 'forward' | 'back' | 'left' | 'right'

const KEYS: Record<string, Direction> = {
  ArrowUp: 'forward', KeyW: 'forward',
  ArrowDown: 'back', KeyS: 'back',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
}
export const directionForKey = (event: KeyboardEvent): Direction | undefined => KEYS[event.code]

/** A quick tap still moves for this long, so it is never too short to see. */
const SHORTEST_MOVE = 0.18

/** Directions being held. Kept outside React, because it is read on every frame. */
const held = new Map<Direction, { seconds: number; released: boolean }>()
let wake = () => {}

export const movement = {
  /** Calls back when moving starts, so a paused canvas can begin drawing. */
  onStart(callback: () => void) {
    wake = callback
    return () => {
      wake = () => {}
      held.clear()
    }
  },
  press(direction: Direction) {
    const current = held.get(direction)
    if (!current || current.released) held.set(direction, { seconds: 0, released: false })
    wake()
  },
  release(direction: Direction) {
    const current = held.get(direction)
    if (current) current.released = true
  },
  releaseAll() {
    for (const current of held.values()) current.released = true
  },
  clear: () => held.clear(),
  /** Moves time on and gives the direction to go, or null when nothing is held. */
  step(seconds: number): { right: number; forward: number } | null {
    if (held.size === 0) return null
    const has = (direction: Direction) => (held.has(direction) ? 1 : 0)
    const right = has('right') - has('left')
    const forward = has('forward') - has('back')
    for (const [direction, current] of held) {
      current.seconds += seconds
      if (current.released && current.seconds >= SHORTEST_MOVE) held.delete(direction)
    }
    const length = Math.hypot(right, forward) || 1
    return { right: right / length, forward: forward / length }
  },
}
