import { useLayoutEffect, useRef } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import type * as THREE from 'three'

interface Props {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  matrices: THREE.Matrix4[]
  colors?: THREE.Color[]
  shadow?: boolean
  onClick?: (event: ThreeEvent<MouseEvent>) => void
}

/** Many copies of one model in a single draw call. */
export function Instances({ geometry, material, matrices, colors, shadow = false, onClick }: Props) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    invalidate()
  }, [matrices, invalidate])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh || !colors) return
    colors.forEach((c, i) => mesh.setColorAt(i, c))
    mesh.instanceColor!.needsUpdate = true
    invalidate()
  }, [colors, matrices, invalidate])

  if (matrices.length === 0) return null
  return (
    <instancedMesh
      key={matrices.length}
      ref={ref}
      args={[undefined, undefined, matrices.length]}
      geometry={geometry}
      material={material}
      castShadow={shadow}
      receiveShadow={shadow}
      onClick={onClick}
    />
  )
}
