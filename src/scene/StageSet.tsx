import { useMemo } from 'react'
import * as THREE from 'three'
import type { Hall, Stage } from '../blueprint/types'
import { facingAngle } from '../geometry/facing'
import type { Seat } from '../geometry/seating'
import { stageLayout, STEP_RUN } from '../geometry/stage'
import { stageBacksOnWall } from '../geometry/walls'
import { useViewStore } from '../store/viewStore'
import { useMaterials } from '../views/materials'
import type { CandleSpot } from './Candles'
import { Candles } from './Candles'
import { Florals } from './Florals'
import { arrangement } from './arrangement'
import { isTap, useOwned } from './helpers'
import { box, merge, pleats, rod, sofaCushions, sofaFrame } from './models'
import { StageBackdrop } from './StageBackdrop'

const STEPS = 3

interface Arch {
  radius: number
  /** Height where the straight legs meet the curve. */
  spring: number
  z: number
}

/** A point on the arch, from the foot of one leg (0) over the top to the other (1). */
function archPoint(t: number, { radius, spring, z }: Arch): [number, number, number] {
  const curve = Math.PI * radius
  const s = t * (curve + spring * 2)
  if (s < spring) return [-radius, s, z]
  if (s > spring + curve) return [radius, spring - (s - spring - curve), z]
  const a = Math.PI - (s - spring) / radius
  return [Math.cos(a) * radius, spring + Math.sin(a) * radius, z]
}

/** Scales box and plane texture coordinates to feet, so wood grain keeps one size. */
function feetUv(g: THREE.BufferGeometry, u: number, v: number) {
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v)
  return g
}

/** Raised platform, steps, floral arch and couple's seating. Local +z is the front. */
export function StageSet({ stage, hall, sofa }: { stage: Stage; hall: Hall; sofa: Seat[] }) {
  const { width, depth, height, decor } = stage
  const material = useMaterials()
  const zoneMap = useViewStore((state) => state.viewMode) === 1
  const sitIn = useViewStore((state) => state.sitIn)
  const { stepWidth, sofaZ, tallUrnX, shortUrnX, archRadius, archZ } = stageLayout(stage)
  const arch = useMemo<Arch>(
    // A low ceiling shortens the legs of the arch.
    () => ({
      radius: archRadius,
      z: archZ,
      spring: Math.max(1.5, Math.min(5.6, hall.height - height - archRadius - 1.2)),
    }),
    [archRadius, archZ, hall.height, height],
  )

  const owned = useOwned(() => {
    const front = depth / 2
    const wood = [feetUv(box(width, 0.2, depth, [0, height - 0.1, 0]), width, depth)]
    const run = STEP_RUN / STEPS
    const risers = STEPS + 1
    const edging = [box(width + 0.1, 0.16, 0.12, [0, height - 0.1, front + 0.02])]
    for (let i = 0; i < STEPS; i++) {
      const top = (height * (risers - 1 - i)) / risers
      const z = front + (i + 0.5) * run
      wood.push(feetUv(box(stepWidth, top, run, [0, top / 2, z]), stepWidth, run))
      edging.push(box(stepWidth, 0.07, 0.07, [0, top - 0.03, z + run / 2]))
    }
    const w = width / 2 - 0.1
    const d = depth / 2 - 0.1
    const { radius, spring, z } = arch
    const archFrame = [-0.4, 0.4].flatMap((offset) => [
      new THREE.TorusGeometry(radius, 0.08, 6, 40, Math.PI).translate(0, spring, z + offset),
      rod([-radius, 0, z + offset], [-radius, spring, z + offset], 0.08, 8),
      rod([radius, 0, z + offset], [radius, spring, z + offset], 0.08, 8),
    ])
    const urns: THREE.BufferGeometry[] = [box(0.001, 0.001, 0.001, [0, 0, 0])]
    for (const s of [-1, 1]) {
      if (tallUrnX) urns.push(new THREE.CylinderGeometry(0.42, 0.55, 3, 20).translate(s * tallUrnX, 1.5, -1.6))
      if (shortUrnX) urns.push(new THREE.CylinderGeometry(0.35, 0.45, 2.1, 20).translate(s * shortUrnX, 1.05, 0.2))
    }
    return {
      wood: merge(wood),
      edging: merge(edging),
      skirt: pleats([[-w, -d], [-w, d], [w, d], [w, -d]], height - 0.2, { pleat: 0.7, depth: 0.08, gather: 0.5 }),
      arch: merge(archFrame),
      urns: merge(urns),
      cushions: sofaCushions(),
      frame: sofaFrame(),
      sofaHitBox: box(6, 3.6, 2.6, [0, 1.8, 0]),
      hidden: new THREE.MeshBasicMaterial({ visible: false }),
    }
  }, [width, depth, height, arch, stepWidth, tallUrnX, shortUrnX])

  const bouquet = useMemo(() => {
    const { bouquet, cluster, garland } = arrangement(3)
    if (decor === 'floral_arch') {
      // Fullest at the shoulders and feet, so it reads as arranged rather than uniform.
      garland((t) => archPoint(t, arch), 46, 15, (t) => 0.5 + 0.3 * Math.abs(Math.cos(t * Math.PI * 2.5)), 0.25)
      for (const s of [-1, 1]) cluster(s * arch.radius, 0.5, arch.z + 0.3, 1.2, 0.75, 0.9, 40, 0.28)
    }
    for (const s of [-1, 1]) {
      if (tallUrnX) cluster(s * tallUrnX, 3.7, -1.6, 1.15, 0.95, 1.15, 60, 0.27)
      if (shortUrnX) cluster(s * shortUrnX, 2.7, 0.2, 0.9, 0.75, 0.9, 40, 0.24)
      const from = stepWidth / 2 + 0.6
      const to = width / 2 - 0.6
      garland((t) => [s * (from + (to - from) * t), 0.18, depth / 2 - 0.55], Math.ceil((to - from) * 1.6), 8, () => 0.36, 0.2)
    }
    return bouquet
  }, [decor, width, depth, arch, stepWidth, tallUrnX, shortUrnX])

  const candles = useMemo(() => {
    const spots: CandleSpot[] = []
    for (const s of [-1, 1]) {
      for (let i = 0, x = stepWidth / 2 + 1.4; x < width / 2 - 0.6; i++, x += 1.6) {
        spots.push({ x: s * x, y: 0, z: depth / 2 - 1.35, height: i % 2 ? 0.55 : 0.95 })
      }
      for (let i = 0; i < STEPS; i++) {
        const y = (height * (STEPS - i)) / (STEPS + 1) - height
        spots.push({ x: s * (stepWidth / 2 - 0.4), y, z: depth / 2 + i + 0.5, height: 0.6 })
      }
    }
    return spots
  }, [width, depth, height, stepWidth])

  return (
    <group position={[stage.x, 0, stage.z]} rotation={[0, facingAngle(stage.facing), 0]}>
      <mesh geometry={owned.wood} material={material('stageFloor', 'stage')} castShadow receiveShadow />
      <mesh geometry={owned.edging} material={material('gold', 'stage')} />
      <mesh geometry={owned.skirt} material={material('cloth', 'stage')} receiveShadow />
      <group position={[0, height, 0]}>
        {decor === 'floral_arch' && <mesh geometry={owned.arch} material={material('gold', 'stage')} castShadow />}
        <mesh geometry={owned.urns} material={material('gold', 'stage')} castShadow />
        <group position={[0, 0, sofaZ]}>
          <mesh geometry={owned.cushions} material={material('upholstery', 'stage')} castShadow receiveShadow />
          <mesh geometry={owned.frame} material={material('gold', 'stage')} castShadow />
          <mesh
            geometry={owned.sofaHitBox}
            material={owned.hidden}
            onClick={(event) => {
              if (!isTap(event)) return
              event.stopPropagation()
              // Sit on whichever side was tapped.
              const near = (seat: Seat) => Math.hypot(seat.x - event.point.x, seat.z - event.point.z)
              sitIn(sofa.reduce((a, b) => (near(b) < near(a) ? b : a)))
            }}
          />
        </group>
        <Florals bouquet={bouquet} category="stage" shadow />
        <Candles spots={candles} category="stage" />
      </group>
      {!zoneMap && !stageBacksOnWall(stage, hall) && (
        <group position={[0, 0, -depth / 2 - 1.9]}>
          <StageBackdrop at={0} stage={stage} from={-width / 2 - 4} to={width / 2 + 4} hallHeight={Math.min(hall.height, 20)} />
        </group>
      )}
    </group>
  )
}
