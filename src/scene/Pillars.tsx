import { useMemo } from 'react'
import * as THREE from 'three'
import type { Pillar } from '../blueprint/types'
import { useMaterials } from '../views/materials'
import { useOwned } from './helpers'
import { box, merge } from './models'

/** Floor-to-ceiling pillars with a base, a capital and a warm uplight at the foot. */
export function Pillars({ pillars, height }: { pillars: Pillar[]; height: number }) {
  return pillars.map((p) => <PillarModel key={p.id} pillar={p} height={height} />)
}

function PillarModel({ pillar, height }: { pillar: Pillar; height: number }) {
  const material = useMaterials()
  const size = useMemo(
    () => (pillar.shape === 'round' ? [pillar.diameter, pillar.diameter] : [pillar.width, pillar.depth]),
    [pillar],
  )
  const owned = useOwned(() => {
    const [w, d] = size
    // Bands stay inside the pillar's declared footprint, so the shaft is slightly slimmer.
    const band = (grow: number, h: number, y: number) =>
      pillar.shape === 'round'
        ? new THREE.CylinderGeometry(w / 2 - grow, w / 2 - grow, h, 32).translate(0, y, 0)
        : box(w - grow * 2, h, d - grow * 2, [0, y, 0])
    return {
      shaft: band(0.18, height, height / 2),
      trim: merge([
        band(0, 0.7, 0.35),
        band(0.08, 0.25, 0.82),
        band(0.08, 0.2, height - 2.4),
        band(0.08, 0.3, height - 1.1),
        band(0, 0.8, height - 0.5),
      ]),
    }
  }, [pillar.shape, size, height])
  return (
    <group position={[pillar.x, 0, pillar.z]}>
      <mesh geometry={owned.shaft} material={material('plaster', 'pillars')} castShadow receiveShadow />
      <mesh geometry={owned.trim} material={material('moulding', 'pillars')} />
    </group>
  )
}
