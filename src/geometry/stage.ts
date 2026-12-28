import type { Point, Rect, Stage } from '../blueprint/types'
import { facingAngle } from './facing'

/** How far the stage steps come out from its front edge. */
export const STEP_RUN = 3

/** Where things stand on a stage of any size, in its local frame (+z is the front). */
export function stageLayout({ width, depth }: Stage) {
  const half = width / 2
  const archZ = -Math.min(2.6, depth / 2 - 1.2)
  return {
    stepWidth: Math.min(10, width * 0.4),
    archRadius: Math.min(4.4, half - 1.4),
    archZ,
    sofaZ: archZ + 1.4,
    /** Flower stands to each side, dropped when the stage is too narrow for them. */
    tallUrnX: half >= 10.5 ? 8.6 : null,
    shortUrnX: half >= 13 ? 11 : null,
  }
}

/** Converts a point in a frame rotated by `heading` to hall coordinates. */
export function toHall(origin: { x: number; z: number }, heading: number, [x, z]: Point): Point {
  const sin = Math.sin(heading)
  const cos = Math.cos(heading)
  return [origin.x + x * cos + z * sin, origin.z - x * sin + z * cos]
}

export function platformRect(stage: Stage): Rect {
  const alongX = stage.facing.endsWith('x')
  const w = alongX ? stage.depth : stage.width
  const d = alongX ? stage.width : stage.depth
  return { x: stage.x - w / 2, z: stage.z - d / 2, w, d }
}

export function stepsRect(stage: Stage): Rect {
  const [x, z] = toHall(stage, facingAngle(stage.facing), [0, stage.depth / 2 + STEP_RUN / 2])
  const alongX = stage.facing.endsWith('x')
  const across = stageLayout(stage).stepWidth
  const w = alongX ? STEP_RUN : across
  const d = alongX ? across : STEP_RUN
  return { x: x - w / 2, z: z - d / 2, w, d }
}

export const isOnStage = (stage: Stage | undefined, { x, z }: { x: number; z: number }): boolean => {
  if (!stage) return false
  const p = platformRect(stage)
  return x > p.x && x < p.x + p.w && z > p.z && z < p.z + p.d
}
