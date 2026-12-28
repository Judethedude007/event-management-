import { useMemo } from 'react'
import * as THREE from 'three'
import type { Exit } from '../blueprint/types'
import { useViewStore } from '../store/viewStore'
import { useMaterials } from '../views/materials'
import { SIGN_ORDER } from '../views/textures'
import { Glows } from './Glows'
import { useOwned } from './helpers'
import { box, merge, rod } from './models'

/** Narrower doorways get a single door. */
const DOUBLE_FROM = 5

interface Door {
  id: string
  type: Exit['type']
  from: number
  to: number
}

/** One sign from the sheet that holds a sign for each door type. */
function sign(type: Exit['type'], x: number, y: number) {
  const g = new THREE.PlaneGeometry(1.9, 0.95).translate(x, y, 0.3)
  const row = SIGN_ORDER.length - 1 - SIGN_ORDER.indexOf(type)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) + row) / SIGN_ORDER.length)
  return g
}

/** Closed doors with a sign above, in a wall's local frame. */
export function Doors({ doors, height }: { doors: Door[]; height: number }) {
  const material = useMaterials()
  const real = useViewStore((state) => state.viewMode) === 3
  const owned = useOwned(() => {
    const leaves: THREE.BufferGeometry[] = [box(0.001, 0.001, 0.001, [0, 0, 0])]
    const frames: THREE.BufferGeometry[] = [box(0.001, 0.001, 0.001, [0, 0, 0])]
    const brass: THREE.BufferGeometry[] = [box(0.001, 0.001, 0.001, [0, 0, 0])]
    const signs: THREE.BufferGeometry[] = [box(0.001, 0.001, 0.001, [0, 0, 0])]
    for (const { type, from, to } of doors) {
      const middle = (from + to) / 2
      const half = (to - from) / 2
      const double = to - from >= DOUBLE_FROM
      const leaf = double ? half : half * 2
      for (const side of double ? [-1, 1] : [0]) {
        const x = middle + (side * leaf) / 2
        leaves.push(box(leaf - 0.06, height - 0.05, 0.16, [x, height / 2, 0.02]))
        for (const [y, h] of [[height * 0.27, height * 0.34], [height * 0.71, height * 0.42]]) {
          leaves.push(box(Math.max(0.4, leaf - 1.1), h, 0.08, [x, y, 0.12]))
        }
        const handle = middle + (double ? side * 0.25 : half - 0.3)
        brass.push(rod([handle, 3, 0.26], [handle, 4.3, 0.26], 0.05))
      }
      for (const side of [-1, 1]) {
        frames.push(box(0.4, height + 0.4, 0.4, [middle + side * (half + 0.1), height / 2 + 0.2, 0.15]))
      }
      frames.push(box(to - from + 0.6, 0.45, 0.4, [middle, height + 0.2, 0.15]))
      signs.push(sign(type, middle, height + 1.35))
    }
    return { leaves: merge(leaves), frames: merge(frames), brass: merge(brass), signs: merge(signs) }
  }, [doors, height])
  const halos = useMemo(
    () => doors.filter((d) => d.type !== 'service').map((d): [number, number, number] => [(d.from + d.to) / 2, height + 1.35, 0.5]),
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
