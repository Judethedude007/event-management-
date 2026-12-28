import type { Material } from 'three'
import type { Rect } from '../blueprint/types'

/** A flat, upward-facing rectangle at height y. */
export function FloorRect({ rect, y, material }: { rect: Rect; y: number; material: Material }) {
  return (
    <mesh
      position={[rect.x + rect.w / 2, y, rect.z + rect.d / 2]}
      rotation={[-Math.PI / 2, 0, 0]}
      material={material}
    >
      <planeGeometry args={[rect.w, rect.d]} />
    </mesh>
  )
}
