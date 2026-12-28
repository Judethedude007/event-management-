import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Blueprint, Wall } from '../blueprint/types'
import { DOOR_HEIGHT, wallPanels } from '../geometry/footprints'
import { localDoors, wallBays, stageBacksOnWall, wallBehind, wallFrame, WALLS } from '../geometry/walls'
import { useViewStore } from '../store/viewStore'
import { LAYER_Y, mapMaterials, useMaterials, withLightMap } from '../views/materials'
import { lightMapTexture, type Glow } from '../views/textures'
import { Doors } from './Doors'
import { Glows } from './Glows'
import { MIN_CHANDELIER_CEILING, place, useOwned } from './helpers'
import { Instances } from './Instances'
import { box, merge, wallLampShade } from './models'
import { StageBackdrop } from './StageBackdrop'

const WAINSCOT = 4
const LAMP_Y = 8.5
/** How far the stage curtains reach past each end of the stage. */
const CURTAIN_OVERHANG = 8

/** Texture coordinates in tiles, plus a second 0..1 set across the surface for its light map. */
function mapSurface(g: THREE.BufferGeometry, tileX: number, tileY: number, width: number, height: number) {
  const p = g.attributes.position
  const uv = new Float32Array(p.count * 2)
  const uv1 = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    uv.set([p.getX(i) / tileX, p.getY(i) / tileY], i * 2)
    uv1.set([p.getX(i) / width, p.getY(i) / height], i * 2)
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2))
  return g
}

const panel = (from: number, to: number, bottom: number, top: number, z = 0) =>
  new THREE.PlaneGeometry(to - from, top - bottom).translate((from + to) / 2, (bottom + top) / 2, z)

function pictureFrame(from: number, to: number, bottom: number, top: number) {
  const t = 0.16
  const x = (from + to) / 2
  const y = (bottom + top) / 2
  return [
    box(to - from, t, 0.12, [x, bottom, 0.06]),
    box(to - from, t, 0.12, [x, top, 0.06]),
    box(t, top - bottom, 0.12, [from, y, 0.06]),
    box(t, top - bottom, 0.12, [to, y, 0.06]),
  ]
}

function WallSection({ wall, blueprint }: { wall: Wall; blueprint: Blueprint }) {
  const { hall, exits, stage } = blueprint
  const real = useViewStore((state) => state.viewMode) === 3
  const material = useMaterials()
  const { span } = wallFrame(wall, hall)
  const height = hall.height
  const hasStage = stage !== undefined && wallBehind(stage.facing) === wall && stageBacksOnWall(stage, hall)

  const layout = useMemo(() => {
    const { flipped } = wallFrame(wall, hall)
    const doors = localDoors(wall, hall, exits)
    const bays = wallBays(span, doors)
    const along = wall === 'north' || wall === 'south' ? (stage?.x ?? 0) : (stage?.z ?? 0)
    const stageAt = flipped ? span - along : along
    const covered = (x: number) => hasStage && Math.abs(x - stageAt) < (stage?.width ?? 0) / 2 + CURTAIN_OVERHANG
    // A lamp sits wherever two bays meet, unless the stage curtains cover it.
    const lamps = bays
      .slice(1)
      .filter((bay, i) => bay.from === bays[i].to && !covered(bay.from))
      .map((bay): [number, number, number] => [bay.from, Math.min(LAMP_Y, hall.height * 0.6), 0.6])
    // Curtains stop short of any door beside the stage.
    const curtainFrom = Math.max(0.3, ...doors.filter((d) => d.to <= stageAt).map((d) => d.to + 0.6))
    const curtainTo = Math.min(span - 0.3, ...doors.filter((d) => d.from >= stageAt).map((d) => d.from - 0.6))
    return { doors, bays, lamps, stageAt, curtainFrom, curtainTo }
  }, [wall, hall, exits, stage, span, hasStage])

  const owned = useOwned(() => {
    const { flipped } = wallFrame(wall, hall)
    const panels = wallPanels(wall, hall, exits).map((p) =>
      flipped ? { ...p, from: span - p.to, to: span - p.from } : p,
    )
    const trim = [
      box(span, 0.9, 0.75, [span / 2, height - 0.45, 0.375]),
      box(span, 0.4, 0.45, [span / 2, height - 1.1, 0.225]),
    ]
    for (const { from, to } of layout.bays) {
      const middle = (from + to) / 2
      const width = to - from
      trim.push(
        box(width, 0.6, 0.16, [middle, 0.3, 0.08]),
        box(width, 0.22, 0.24, [middle, WAINSCOT, 0.12]),
        ...pictureFrame(from + 1.1, to - 1.1, 1.15, WAINSCOT - 0.6),
        ...pictureFrame(from + 1.1, to - 1.1, WAINSCOT + 1, height - 2.4),
      )
      for (const x of [from + 0.4, to - 0.4]) trim.push(box(0.8, height, 0.26, [x, height / 2, 0.13]))
    }
    const glows: Glow[] = layout.lamps.flatMap(([x, y]) => [
      { x, y: height - y, rx: 5, ry: 9, strength: 0.75 },
      { x, y: height - y, rx: 2.2, ry: 4, strength: 0.5 },
    ])
    const lightMap = lightMapTexture(span, height, 0.05, glows)
    return {
      lightMap,
      wall: mapSurface(merge(panels.map((p) => panel(p.from, p.to, p.bottom, p.top))), 8, 16, span, height),
      wainscot: mapSurface(
        merge(layout.bays.map((b) => panel(b.from, b.to, 0, WAINSCOT, 0.03))),
        8,
        4,
        span,
        height,
      ),
      trim: mapSurface(merge(trim), 8, 8, span, height),
      wallMaterial: withLightMap('wall', lightMap),
      wainscotMaterial: withLightMap('wainscot', lightMap),
      trimMaterial: withLightMap('moulding', lightMap),
      shade: wallLampShade(),
      bracket: merge([box(0.12, 1.3, 0.1, [0, -0.1, -0.3]), box(0.1, 0.1, 0.35, [0, -0.45, -0.17])]),
    }
  }, [wall, hall, exits, layout, span, height])

  const lampMatrices = useMemo(() => layout.lamps.map(([x, y, z]) => place(x, y, z)), [layout])

  return (
    <>
      <mesh geometry={owned.wall} material={real ? owned.wallMaterial : material('wall', 'shell')} />
      <Doors doors={layout.doors} height={Math.min(DOOR_HEIGHT, height)} />
      {real && (
        <>
          <mesh geometry={owned.wainscot} material={owned.wainscotMaterial} />
          <mesh geometry={owned.trim} material={owned.trimMaterial} />
          <Instances geometry={owned.shade} material={material('lamp', 'shell')} matrices={lampMatrices} />
          <Instances geometry={owned.bracket} material={material('gold', 'shell')} matrices={lampMatrices} />
          <Glows at={layout.lamps} size={5} opacity={0.55} />
          {hasStage && (
            <StageBackdrop at={layout.stageAt} stage={stage} from={layout.curtainFrom} to={layout.curtainTo} hallHeight={height} />
          )}
        </>
      )}
    </>
  )
}

function downlightGrid(length: number, width: number) {
  const cols = Math.max(1, Math.round(length / 12))
  const rows = Math.max(1, Math.round(width / 12))
  return Array.from({ length: cols * rows }, (_, i) => ({
    x: (((i % cols) + 0.5) * length) / cols,
    z: ((Math.floor(i / cols) + 0.5) * width) / rows,
  }))
}

function Ceiling({ blueprint }: { blueprint: Blueprint }) {
  const { length, width, height } = blueprint.hall
  const material = useMaterials()
  const spots = useMemo(() => downlightGrid(length, width), [length, width])
  const owned = useOwned(() => {
    const cols = Math.max(1, Math.round(length / 12))
    const rows = Math.max(1, Math.round(width / 12))
    const beams: THREE.BufferGeometry[] = []
    for (let i = 1; i < cols; i++) beams.push(box(0.7, 0.8, width, [(i * length) / cols, height - 0.4, width / 2]))
    for (let i = 1; i < rows; i++) beams.push(box(length, 0.6, 0.7, [length / 2, height - 0.3, (i * width) / rows]))
    const glows: Glow[] = spots.map((s) => ({ x: s.x, y: width - s.z, rx: 4, ry: 4, strength: 0.18 }))
    for (const l of blueprint.lights) {
      if (l.type === 'chandelier' && height >= MIN_CHANDELIER_CEILING) glows.push({ x: l.x, y: width - l.z, rx: 18, ry: 18, strength: 0.55 })
    }
    const lightMap = lightMapTexture(length, width, 0.05, glows)
    return {
      lightMap,
      plane: mapSurface(new THREE.PlaneGeometry(length, width).translate(length / 2, width / 2, 0), 8, 8, length, width),
      beams: merge(beams.length ? beams : [box(0.01, 0.01, 0.01, [0, height, 0])]),
      disc: new THREE.CircleGeometry(0.32, 20).rotateX(Math.PI / 2),
      material: withLightMap('ceiling', lightMap),
    }
  }, [length, width, height, spots, blueprint.lights])
  const discs = useMemo(() => spots.map((s) => place(s.x, height - 0.05, s.z)), [spots, height])
  const halos = useMemo(() => spots.map((s): [number, number, number] => [s.x, height - 0.3, s.z]), [spots, height])

  return (
    <>
      <mesh geometry={owned.plane} material={owned.material} position={[0, height, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={owned.beams} material={material('ceiling', 'shell')} />
      <Instances geometry={owned.disc} material={material('lamp', 'shell')} matrices={discs} />
      <Glows at={halos} size={2.4} opacity={0.5} />
    </>
  )
}

function Floor({ blueprint }: { blueprint: Blueprint }) {
  const { hall, stage } = blueprint
  const { length, width } = hall
  const real = useViewStore((state) => state.viewMode) === 3
  const owned = useOwned(() => {
    const glows: Glow[] = downlightGrid(length, width).map((s) => ({ x: s.x, y: s.z, rx: 7.5, ry: 7.5, strength: 0.34 }))
    const deep = stage?.facing.endsWith('x')
    if (stage) glows.push({
      x: stage.x,
      y: stage.z,
      rx: deep ? stage.depth * 1.7 : stage.width * 0.8,
      ry: deep ? stage.width * 0.8 : stage.depth * 1.7,
      strength: 0.6,
    })
    const lightMap = lightMapTexture(length, width, 0.03, glows)
    return {
      lightMap,
      plane: mapSurface(new THREE.PlaneGeometry(length, width).translate(length / 2, width / 2, 0), 8, 8, length, width),
      material: withLightMap('carpet', lightMap),
    }
  }, [length, width, stage])
  return (
    <mesh
      geometry={owned.plane}
      material={real ? owned.material : mapMaterials.floor}
      position={[0, LAYER_Y.floor, width]}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow={real}
    />
  )
}

/** Floor, walls and ceiling. Whatever stands between the camera and the hall is hidden. */
export function Shell({ blueprint, children }: { blueprint: Blueprint; children?: React.ReactNode }) {
  const { hall } = blueprint
  const walls = useRef<Partial<Record<Wall, THREE.Group | null>>>({})
  const ceiling = useRef<THREE.Group>(null)
  const real = useViewStore((state) => state.viewMode) === 3

  useFrame(({ camera }) => {
    const { x, y, z } = camera.position
    // From above, a wall the camera is nearly over would only show as a thin slice, so it is hidden too.
    const margin = Math.max(0, y - hall.height) * 0.35
    const inside = {
      north: z > margin,
      south: hall.width - z > margin,
      west: x > margin,
      east: hall.length - x > margin,
    }
    for (const wall of WALLS) {
      const group = walls.current[wall]
      if (group) group.visible = inside[wall]
    }
    if (ceiling.current) ceiling.current.visible = y < hall.height
  })

  return (
    <>
      <Floor blueprint={blueprint} />
      {WALLS.map((wall) => {
        const { position, rotation } = wallFrame(wall, hall)
        return (
          <group
            key={wall}
            ref={(group) => {
              walls.current[wall] = group
            }}
            position={position}
            rotation={[0, rotation, 0]}
          >
            <WallSection wall={wall} blueprint={blueprint} />
          </group>
        )
      })}
      {real && (
        <group ref={ceiling}>
          <Ceiling blueprint={blueprint} />
          {children}
        </group>
      )}
    </>
  )
}
