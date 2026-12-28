import { useMemo } from 'react'
import * as THREE from 'three'
import type { Counter, Point } from '../blueprint/types'
import { spotsOnPolygon } from '../geometry/polygon'
import { seededRandom } from '../geometry/random'
import { useMaterials } from '../views/materials'
import { arrangement } from './arrangement'
import { Candles, type CandleSpot } from './Candles'
import { Florals } from './Florals'
import { place, useOwned } from './helpers'
import { Instances } from './Instances'
import * as models from './models'

const TOP = 0.16
const SWEETS = ['#d9791e', '#e8b34a', '#f3e3c3', '#9c4a24'].map((c) => new THREE.Color(c))

/** Built with (x, -z) and laid flat, otherwise the counter comes out mirrored in z. */
function slab(points: Point[], thickness: number) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))
  return new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false }).rotateX(-Math.PI / 2)
}

/** Keeps dishes in the middle of the counter, moving closer to the edge on narrow ones. */
function counterSpots(points: Point[]) {
  for (const margin of [1.8, 1.4, 0.9]) {
    const spots = spotsOnPolygon(points, margin, 2.7)
    if (spots.length) return spots
  }
  return []
}

function CounterUnit({ counter }: { counter: Counter }) {
  const { points, height, category } = counter
  const material = useMaterials()
  const owned = useOwned(
    () => ({
      top: slab(points, TOP),
      body: slab(points, height - TOP),
      skirt: models.pleats([...points, points[0]], height - TOP, { pleat: 0.75, depth: 0.09, gather: 0.3 }),
      dish: models.chafingDish(),
      handle: models.chafingHandle(),
      stand: models.servingStand(),
      sweet: new THREE.SphereGeometry(0.15, 10, 8),
      plate: models.plate(),
    }),
    [points, height],
  )

  const setting = useMemo(() => {
    const random = seededRandom(31)
    const { bouquet, cluster } = arrangement(33)
    const dishes: THREE.Matrix4[] = []
    const stands: THREE.Matrix4[] = []
    const sweets: THREE.Matrix4[] = []
    const colors: THREE.Color[] = []
    const plates: THREE.Matrix4[] = []
    const candles: CandleSpot[] = []
    const spots = category === 'food' ? counterSpots(points) : []
    spots.forEach(({ x, z, angle }, i) => {
      if (i === 0) {
        for (const side of [-0.5, 0.5]) {
          for (let p = 0; p < 12; p++) plates.push(place(x + side * Math.cos(angle), height + p * 0.045, z + side * Math.sin(angle)))
        }
      } else if (i % 4 === 3) {
        cluster(x, height + 0.55, z, 0.75, 0.65, 0.75, 46, 0.2)
        for (const s of [-1, 1]) {
          candles.push({ x: x + s * 1.05 * Math.cos(angle), y: height, z: z + s * 1.05 * Math.sin(angle), height: 0.7 })
        }
      } else if (i % 4 === 2) {
        stands.push(place(x, height, z))
        const color = SWEETS[Math.floor(random() * SWEETS.length)]
        // A stacked pyramid of sweets.
        for (let layer = 0; layer < 4; layer++) {
          const ring = [12, 8, 4, 1][layer]
          const r = [0.68, 0.44, 0.22, 0][layer]
          for (let k = 0; k < ring; k++) {
            const a = (k / ring) * Math.PI * 2 + layer * 0.4
            sweets.push(place(x + Math.cos(a) * r, height + 0.76 + layer * 0.23, z + Math.sin(a) * r))
            colors.push(color)
          }
        }
      } else {
        dishes.push(place(x, height, z, -angle))
      }
    })
    return { dishes, stands, sweets, colors, plates, candles, bouquet }
  }, [points, height, category])

  return (
    <group position={[counter.x, 0, counter.z]}>
      <mesh geometry={owned.body} material={material('cloth', 'counters')} castShadow />
      <mesh geometry={owned.skirt} material={material('cloth', 'counters')} receiveShadow />
      <mesh geometry={owned.top} material={material('marble', 'counters')} position={[0, height - TOP, 0]} receiveShadow />
      <Instances geometry={owned.dish} material={material('silver', 'counters')} matrices={setting.dishes} shadow />
      <Instances geometry={owned.handle} material={material('gold', 'counters')} matrices={setting.dishes} />
      <Instances geometry={owned.stand} material={material('gold', 'counters')} matrices={setting.stands} shadow />
      <Instances geometry={owned.sweet} material={material('sweet', 'counters')} matrices={setting.sweets} colors={setting.colors} shadow />
      <Instances geometry={owned.plate} material={material('china', 'counters')} matrices={setting.plates} shadow />
      <Florals bouquet={setting.bouquet} category="counters" shadow />
      <Candles spots={setting.candles} category="counters" />
    </group>
  )
}

export function Counters({ counters }: { counters: Counter[] }) {
  return counters.map((counter) => <CounterUnit key={counter.id} counter={counter} />)
}
