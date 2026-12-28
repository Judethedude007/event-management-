import { useLayoutEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Parking, Rect } from '../blueprint/types'
import { parkingBays } from '../geometry/footprints'
import { LAYER_Y, mapMaterials } from '../views/materials'
import { FloorRect } from './FloorRect'
import { Label } from './Label'

/** Gap between bays that shows the painted line underneath. */
const LINE = 0.4

function Bays({ bays }: { bays: Rect[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    dummy.rotation.x = -Math.PI / 2
    bays.forEach((bay, i) => {
      dummy.position.set(bay.x + bay.w / 2, LAYER_Y.parkingBay, bay.z + bay.d / 2)
      dummy.scale.set(bay.w - LINE, bay.d - LINE, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    invalidate()
  }, [bays, invalidate])

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, bays.length]} material={mapMaterials.parkingBay}>
      <planeGeometry />
    </instancedMesh>
  )
}

export function ParkingZones({ parking }: { parking: Parking[] }) {
  const bays = useMemo(() => parking.flatMap(parkingBays), [parking])
  return (
    <group>
      {parking.map((zone) => (
        <group key={zone.id}>
          <FloorRect rect={zone} y={LAYER_Y.parkingLine} material={mapMaterials.parkingLine} />
          <Label
            position={[zone.x + zone.w / 2, 2, zone.z + zone.d / 2]}
            text={`${zone.label} parking · ${zone.carBays + zone.busBays} bays`}
          />
        </group>
      ))}
      {bays.length > 0 && <Bays bays={bays} />}
    </group>
  )
}
