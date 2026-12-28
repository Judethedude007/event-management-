import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import type { Blueprint } from '../blueprint/types'
import { CameraRig } from '../camera/CameraRig'
import { layoutSeating } from '../geometry/seating'
import { SHOW_PARKING, useViewStore } from '../store/viewStore'
import { LAYER_Y, mapMaterials } from '../views/materials'
import { Counters } from './Counters'
import { ExitZones } from './Exits'
import { FloorRect } from './FloorRect'
import { Chandeliers, Lights } from './Lights'
import { ParkingZones } from './ParkingZones'
import { Pillars } from './Pillars'
import { Aisles, Chairs, DressedTables } from './Seating'
import { Shell } from './Shell'
import { StageSet } from './StageSet'

/** The single scene every view level renders from. */
export function HallScene({ blueprint }: { blueprint: Blueprint }) {
  const { hall, pillars, exits, parking, stage, counters, lights } = blueprint
  const zoneMap = useViewStore((state) => state.viewMode) === 1
  const { seats, tables, longTables, sofa } = useMemo(() => layoutSeating(blueprint), [blueprint])

  return (
    <Canvas
      dpr={[1, 2]}
      frameloop="demand"
      shadows={zoneMap ? false : 'percentage'}
      camera={{ fov: 40, near: 1, far: 900, position: [150, 80, 120] }}
    >
      <color attach="background" args={[zoneMap ? '#D5DAE1' : '#0b0706']} />
      <Lights blueprint={blueprint} />
      <Shell blueprint={blueprint}>
        <Chandeliers lights={lights} ceiling={hall.height} />
      </Shell>
      <Pillars pillars={pillars} height={hall.height} />
      {stage && <StageSet stage={stage} hall={hall} sofa={sofa} />}
      <Aisles blueprint={blueprint} seats={seats} />
      <Chairs seats={seats} />
      <DressedTables tables={tables} longTables={longTables} seats={seats} />
      <Counters counters={counters} />
      {zoneMap && (
        <>
          <FloorRect
            rect={{ x: -hall.length * 4, z: -hall.width * 8, w: hall.length * 9, d: hall.width * 17 }}
            y={LAYER_Y.ground}
            material={mapMaterials.ground}
          />
          <ExitZones exits={exits} hall={hall} />
          {SHOW_PARKING && <ParkingZones parking={parking} />}
        </>
      )}
      <CameraRig blueprint={blueprint} />
    </Canvas>
  )
}
