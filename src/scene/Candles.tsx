import { useMemo } from 'react'
import { useMaterials, type Category } from '../views/materials'
import { Glows } from './Glows'
import { place, useOwned } from './helpers'
import { Instances } from './Instances'
import { candle, flame } from './models'

export interface CandleSpot {
  x: number
  y: number
  z: number
  height: number
}

export function Candles({ spots, category }: { spots: CandleSpot[]; category: Category }) {
  const material = useMaterials()
  const models = useOwned(() => ({ candle: candle(), flame: flame() }), [])
  const { sticks, flames, halos } = useMemo(
    () => ({
      sticks: spots.map((s) => place(s.x, s.y, s.z, 0, [1, s.height, 1])),
      flames: spots.map((s) => place(s.x, s.y + s.height + 0.12, s.z)),
      halos: spots.map((s): [number, number, number] => [s.x, s.y + s.height + 0.14, s.z]),
    }),
    [spots],
  )
  return (
    <>
      <Instances geometry={models.candle} material={material('candle', category)} matrices={sticks} />
      <Instances geometry={models.flame} material={material('lamp', category)} matrices={flames} />
      <Glows at={halos} size={1.7} opacity={0.7} />
    </>
  )
}
