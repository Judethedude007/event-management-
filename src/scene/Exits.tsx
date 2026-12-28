import type { Exit, Hall } from '../blueprint/types'
import { DOOR_HEIGHT, exitClearanceRect } from '../geometry/footprints'
import { LAYER_Y, mapMaterials } from '../views/materials'
import { FloorRect } from './FloorRect'
import { Label } from './Label'

const LABELS: Record<Exit['type'], string> = {
  main: 'Main exit',
  emergency: 'Emergency exit',
  service: 'Service exit',
}

/** Zone-map overlay: the clearance area in front of each exit, with its name. */
export function ExitZones({ exits, hall }: { exits: Exit[]; hall: Hall }) {
  return exits.map((exit) => {
    const middle = exit.offset + exit.width / 2
    const alongX = exit.wall === 'north' || exit.wall === 'south'
    const x = alongX ? middle : exit.wall === 'west' ? 0 : hall.length
    const z = alongX ? (exit.wall === 'north' ? 0 : hall.width) : middle
    return (
      <group key={exit.id}>
        <FloorRect rect={exitClearanceRect(exit, hall)} y={LAYER_Y.exitZone} material={mapMaterials.exitZone} />
        <Label position={[x, DOOR_HEIGHT + 2, z]} text={LABELS[exit.type]} />
      </group>
    )
  })
}
