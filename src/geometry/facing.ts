import type { Facing } from '../blueprint/types'

/** Rotation about Y that turns +z toward the facing direction. */
export function facingAngle(facing: Facing): number {
  return { '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 }[facing]
}

/** A quarter turn clockwise as seen from above, with north at the top. */
export const turnFacing = (facing: Facing): Facing =>
  ({ '+x': '+z', '+z': '-x', '-x': '-z', '-z': '+x' } as const)[facing]
