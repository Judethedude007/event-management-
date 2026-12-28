import { useMemo } from 'react'
import * as THREE from 'three'
import { useViewStore } from '../store/viewStore'
import { useMaterials } from '../views/materials'
import { Glows } from './Glows'
import { useOwned } from './helpers'
import { box, merge, rod } from './models'

/** Closed double doors with an exit sign, in a wall's local frame. */
export function Doors({ doors, height }: { doors: { id: string; from: number; to: number }[]; height: number }) {
  const material = useMaterials()
  const real = useViewStore((state) => state.viewMode) === 3
  const owned = useOwned(() => {
    const leaves: THREE.BufferGeometry[] = [box(0.001, 0.001, 0.001, [0, 0, 0])]
    const frames: THREE.BufferGeometry[] = [box(0.001, 0.001, 0.001, [0, 0, 0])]
    const brass: THREE.BufferGeometry[] = [box(0.001, 0.001, 0.001, [0, 0, 0])]
    const signs: THREE.BufferGeometry[] = [box(0.001, 0.001, 0.001, [0, 0, 0])]
    for (const { from, to } of doors) {
      const middle = (from + to) / 2
      const leaf = (to - from) / 2
      for (const side of [-1, 1]) {
        const x = middle + (side * leaf) / 2
        leaves.push(box(leaf - 0.06, height - 0.05, 0.16, [x, height / 2, 0.02]))
        for (const [y, h] of [[height * 0.27, height * 0.34], [height * 0.71, height * 0.42]]) {
          leaves.push(box(leaf - 1.1, h, 0.08, [x, y, 0.12]))
        }
        brass.push(rod([middle + side * 0.25, 3, 0.26], [middle + side * 0.25, 4.3, 0.26], 0.05))
        frames.push(box(0.4, height + 0.4, 0.4, [middle + side * (leaf + 0.1), height / 2 + 0.2, 0.15]))
      }
      frames.push(box(to - from + 0.6, 0.45, 0.4, [middle, height + 0.2, 0.15]))
      signs.push(new THREE.PlaneGeometry(1.9, 0.95).translate(middle, height + 1.35, 0.3).toNonIndexed())
    }
    return { leaves: merge(leaves), frames: merge(frames), brass: merge(brass), signs: merge(signs) }
  }, [doors, height])
  const halos = useMemo(
    () => doors.map((d): [number, number, number] => [(d.from + d.to) / 2, height + 1.35, 0.5]),
    [doors, height],
  )
  if (doors.length === 0) return null
  return (
    <>
      <mesh geometry={owned.leaves} material={material('door', 'exits')} />
      <mesh geometry={owned.frames} material={material('moulding', 'exits')} />
      {real && (
        <>
          <mesh geometry={owned.brass} material={material('gold', 'exits')} />
          <mesh geometry={owned.signs} material={material('sign', 'exits')} />
          <Glows at={halos} size={4} color="#2fd07f" opacity={0.3} />
        </>
      )}
    </>
  )
}
