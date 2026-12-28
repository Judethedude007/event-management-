import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

/** Chandeliers would hang into people's way under a lower ceiling than this. */
export const MIN_CHANDELIER_CEILING = 14

const dummy = new THREE.Object3D()

/** A position, heading and scale as an instance matrix. */
export function place(x: number, y: number, z: number, heading = 0, scale: number | [number, number, number] = 1) {
  dummy.position.set(x, y, z)
  dummy.rotation.set(0, heading, 0)
  if (typeof scale === 'number') dummy.scale.setScalar(scale)
  else dummy.scale.set(...scale)
  dummy.updateMatrix()
  return dummy.matrix.clone()
}

/** Creates geometries, materials or textures once and frees them on unmount. */
export function useOwned<T extends Record<string, { dispose: () => void }>>(create: () => T, deps: unknown[]): T {
  // The caller lists what its models are built from.
  // oxlint-disable-next-line react/use-memo, react-hooks/exhaustive-deps
  const owned = useMemo(create, deps)
  useEffect(
    () => () => {
      for (const item of Object.values(owned)) item.dispose()
    },
    [owned],
  )
  return owned
}

/** Tells a tap from the end of a drag, by how far the pointer moved in pixels. */
export const isTap = (event: { delta: number }) => event.delta <= 6
