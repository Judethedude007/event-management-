import { useMemo } from 'react'
import type { Stage } from '../blueprint/types'
import { seededRandom } from '../geometry/random'
import { useMaterials } from '../views/materials'
import { Glows } from './Glows'
import { useOwned } from './helpers'
import { box, merge, pleats } from './models'

/**
 * Uplit ivory drapes between velvet curtains, in the local frame of the wall behind the stage
 * or, for a stage away from the walls, of the stage's back edge.
 */
export function StageBackdrop({ at, stage, from, to, hallHeight }: {
  /** Middle of the stage along the wall, and how far the curtains may reach to each side. */
  at: number
  from: number
  to: number
  stage: Stage
  hallHeight: number
}) {
  const material = useMaterials()
  const height = hallHeight - 3.2
  const owned = useOwned(() => {
    const clamp = (x: number) => Math.min(to, Math.max(from, x))
    const half = stage.width / 2
    const outer = [clamp(at - half - 7), clamp(at + half + 7)]
    const inner = [clamp(at - half + 0.5), clamp(at + half - 0.5)]
    return {
      drape: pleats([[inner[0] - 0.5, 0.8], [inner[1] + 0.5, 0.8]], height, { pleat: 1, depth: 0.17 }),
      // Each side keeps at least a sliver of curtain, even hard against a corner or door.
      velvet: merge([
        pleats([[outer[0], 1.15], [Math.max(inner[0], outer[0] + 0.5), 1.15]], height, { pleat: 0.8, depth: 0.24, gather: 0.7 }),
        pleats([[Math.min(inner[1], outer[1] - 0.5), 1.15], [outer[1], 1.15]], height, { pleat: 0.8, depth: 0.24, gather: 0.7 }),
      ]),
      valance: pleats([[outer[0], 1.5], [outer[1], 1.5]], 2.3, { pleat: 1.3, depth: 0.2, gather: 0.8 }),
      rail: merge([
        box(outer[1] - outer[0] + 0.6, 0.35, 1.9, [(outer[0] + outer[1]) / 2, height + 0.15, 0.95]),
        box(outer[1] - outer[0], 0.12, 0.08, [(outer[0] + outer[1]) / 2, height - 2.3, 1.76]),
      ]),
    }
  }, [at, stage, from, to, height])

  const fairyLights = useMemo(() => {
    const random = seededRandom(21)
    const lights: [number, number, number][] = []
    const strings = Math.floor(stage.width / 1.6)
    for (let s = 0; s < strings; s++) {
      const x = at - stage.width / 2 + ((s + 0.5) * stage.width) / strings
      if (x < from || x > to) continue
      for (let y = 3.5 + random(); y < height - 2.4; y += 0.9 + random() * 0.5) {
        lights.push([x + (random() - 0.5) * 0.3, y, 1.12])
      }
    }
    return lights
  }, [at, stage, from, to, height])

  return (
    <>
      <mesh geometry={owned.drape} material={material('drape', 'stage')} receiveShadow />
      <mesh geometry={owned.velvet} material={material('velvet', 'stage')} />
      <mesh geometry={owned.valance} material={material('velvet', 'stage')} position={[0, height - 2.3, 0]} />
      <mesh geometry={owned.rail} material={material('moulding', 'stage')} />
      <Glows at={fairyLights} size={0.55} color="#ffdca0" opacity={1} />
    </>
  )
}
