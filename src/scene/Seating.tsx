import { useMemo } from 'react'
import * as THREE from 'three'
import type { Blueprint } from '../blueprint/types'
import { facingAngle } from '../geometry/facing'
import { aisleRect, type Seat, type Table } from '../geometry/seating'
import { useViewStore } from '../store/viewStore'
import { LAYER_Y, useMaterials } from '../views/materials'
import { arrangement } from './arrangement'
import { Candles, type CandleSpot } from './Candles'
import { Florals } from './Florals'
import { isTap, place, useOwned } from './helpers'
import { Instances } from './Instances'
import * as models from './models'

const CUSHION = new THREE.Color('#e9d9c0')
const CHOSEN = new THREE.Color('#d2452f')
/** Cloths are modelled at this radius and scaled to each table. */
const CLOTH_RADIUS = 2.5

/** Every chair in the hall. Tapping one sits you in it. */
export function Chairs({ seats }: { seats: Seat[] }) {
  const material = useMaterials()
  const chosen = useViewStore((state) => state.seat)
  const sitIn = useViewStore((state) => state.sitIn)
  const owned = useOwned(
    () => ({
      frame: models.chairFrame(),
      cushion: models.chairCushion(),
      hitBox: models.chairHitBox(),
      // Never drawn; it only gives taps a solid target.
      hidden: new THREE.MeshBasicMaterial({ visible: false }),
    }),
    [],
  )
  const matrices = useMemo(() => seats.map((s) => place(s.x, s.y, s.z, s.heading)), [seats])
  const colors = useMemo(() => seats.map((s) => (s.id === chosen?.id ? CHOSEN : CUSHION)), [seats, chosen])
  return (
    <>
      <Instances geometry={owned.frame} material={material('gold', 'seating')} matrices={matrices} shadow />
      <Instances geometry={owned.cushion} material={material('cushion', 'seating')} matrices={matrices} colors={colors} shadow />
      <Instances
        geometry={owned.hitBox}
        material={owned.hidden}
        matrices={matrices}
        onClick={(event) => {
          if (!isTap(event) || event.instanceId === undefined) return
          event.stopPropagation()
          sitIn(seats[event.instanceId])
        }}
      />
    </>
  )
}

/** Dressed round tables: cloth, place settings, low flowers and candles. */
export function BanquetTables({ tables, seats }: { tables: Table[]; seats: Seat[] }) {
  const material = useMaterials()
  const owned = useOwned(
    () => ({
      cloth: models.tableCloth(CLOTH_RADIUS),
      charger: models.charger(),
      plate: models.plate(),
      napkin: models.napkin(),
      goblet: models.goblet(),
    }),
    [],
  )
  const layout = useMemo(() => {
    const top = models.TABLE_HEIGHT
    const cloths = tables.map((t) => place(t.x, 0, t.z, 0, [t.radius / CLOTH_RADIUS, 1, t.radius / CLOTH_RADIUS]))
    const settings: THREE.Matrix4[] = []
    const napkins: THREE.Matrix4[] = []
    const goblets: THREE.Matrix4[] = []
    const candles: CandleSpot[] = []
    const { bouquet, cluster } = arrangement(9)
    for (const table of tables) {
      for (const seat of seats.filter((s) => s.owner === table.id)) {
        const angle = seat.heading - Math.PI
        const reach = table.radius - 0.62
        const at = (turn: number, r: number) => [table.x + Math.sin(angle + turn) * r, table.z + Math.cos(angle + turn) * r]
        const [px, pz] = at(0, reach)
        settings.push(place(px, top + 0.005, pz))
        napkins.push(place(px, top + 0.035, pz, angle))
        for (const [turn, r] of [[0.33, reach - 0.42], [0.2, reach - 0.62]]) {
          const [gx, gz] = at(turn, r)
          goblets.push(place(gx, top, gz))
        }
      }
      const middle = Math.min(1, table.radius / CLOTH_RADIUS)
      cluster(table.x, top + 0.3, table.z, 0.72 * middle, 0.5, 0.72 * middle, 46, 0.19 * middle)
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4
        candles.push({ x: table.x + Math.sin(a) * 0.98 * middle, y: top, z: table.z + Math.cos(a) * 0.98 * middle, height: i % 2 ? 0.5 : 0.8 })
      }
    }
    return { cloths, settings, napkins, goblets, candles, bouquet }
  }, [tables, seats])
  if (tables.length === 0) return null
  return (
    <>
      <Instances geometry={owned.cloth} material={material('cloth', 'seating')} matrices={layout.cloths} shadow />
      <Instances geometry={owned.charger} material={material('gold', 'seating')} matrices={layout.settings} />
      <Instances geometry={owned.plate} material={material('china', 'seating')} matrices={layout.settings} />
      <Instances geometry={owned.napkin} material={material('upholstery', 'seating')} matrices={layout.napkins} />
      <Instances geometry={owned.goblet} material={material('glass', 'seating')} matrices={layout.goblets} />
      <Florals bouquet={layout.bouquet} category="seating" shadow />
      <Candles spots={layout.candles} category="seating" />
    </>
  )
}

/** Runner down the center aisle, with posies on every second aisle chair. */
export function Aisles({ blueprint, seats }: { blueprint: Blueprint; seats: Seat[] }) {
  const material = useMaterials()
  const theaters = useMemo(() => blueprint.zones.filter((z) => z.type === 'theater').filter((z) => z.centerAisle >= 3), [blueprint.zones])
  const runners = useMemo(
    () =>
      theaters.map((zone) => {
        const rect = aisleRect(zone, blueprint.stage)
        const length = zone.facing.endsWith('x') ? rect.w : rect.d
        return { zone, rect, length }
      }),
    [theaters, blueprint.stage],
  )
  const bouquet = useMemo(() => {
    const { bouquet, cluster } = arrangement(17)
    for (const { zone } of runners) {
      const alongX = zone.facing.endsWith('x')
      const middle = alongX ? zone.z + zone.d / 2 : zone.x + zone.w / 2
      const edge = zone.centerAisle / 2
      for (const seat of seats) {
        if (seat.owner !== zone.id || seat.row! % 2) continue
        const offset = (alongX ? seat.z : seat.x) - middle
        if (Math.abs(offset) > edge + zone.seatWidth) continue
        // On the aisle side of the chair, against its back.
        const side = middle + Math.sign(offset) * (edge + 0.2)
        const back = 0.62
        const x = alongX ? seat.x - Math.sin(seat.heading) * back : side
        const z = alongX ? side : seat.z - Math.cos(seat.heading) * back
        cluster(x, 2.35, z, 0.26, 0.42, 0.26, 9, 0.16)
      }
    }
    return bouquet
  }, [runners, seats])
  return (
    <>
      {runners.map(({ zone, rect, length }) => (
        <mesh
          key={zone.id}
          position={[rect.x + rect.w / 2, LAYER_Y.runner, rect.z + rect.d / 2]}
          rotation={[0, facingAngle(zone.facing), 0]}
          material={material('runner', 'exits')}
          receiveShadow
        >
          <Strip width={zone.centerAisle - 1.2} length={length} />
        </mesh>
      ))}
      <Florals bouquet={bouquet} category="seating" shadow />
    </>
  )
}

/** A floor strip whose texture repeats along its length. */
function Strip({ width, length }: { width: number; length: number }) {
  const { strip } = useOwned(() => {
    const strip = new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2)
    const uv = strip.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * length) / width)
    return { strip }
  }, [width, length])
  return <primitive object={strip} attach="geometry" />
}
