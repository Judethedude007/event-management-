import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Blueprint, Light } from '../blueprint/types'
import { useViewStore } from '../store/viewStore'
import { useMaterials } from '../views/materials'
import { Glows } from './Glows'
import { MIN_CHANDELIER_CEILING, place, useOwned } from './helpers'
import { Instances } from './Instances'
import { box, merge, rod } from './models'

/** Soft reflections for metal, glass and china. */
function Reflections() {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  useEffect(() => {
    const generator = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const target = generator.fromScene(room, 0.04)
    // R3F hands out the scene to be configured like this.
    // oxlint-disable-next-line react-hooks/immutability
    scene.environment = target.texture
    scene.environmentIntensity = 0.13
    return () => {
      scene.environment = null
      target.dispose()
      room.dispose()
      generator.dispose()
    }
  }, [gl, scene])
  return null
}

/**
 * Evening light: one overhead light whose shadows are rendered once, a stage spot,
 * and a warm fill. Every visible lamp is painted into light maps instead.
 */
function EveningLight({ blueprint }: { blueprint: Blueprint }) {
  const { hall, stage, lights } = blueprint
  const key = useRef<THREE.DirectionalLight>(null)
  const center = useMemo(() => {
    const target = new THREE.Object3D()
    target.position.set(hall.length / 2, 0, hall.width / 2)
    return target
  }, [hall])
  const stageTarget = useMemo(() => {
    const target = new THREE.Object3D()
    if (stage) target.position.set(stage.x, stage.height + 3, stage.z)
    return target
  }, [stage])

  useEffect(() => {
    const shadow = key.current!.shadow
    shadow.autoUpdate = false
    shadow.needsUpdate = true
  }, [blueprint])

  const reach = Math.hypot(hall.length, hall.width) / 2 + 2
  return (
    <>
      <Reflections />
      <primitive object={center} />
      <primitive object={stageTarget} />
      <hemisphereLight args={['#ffd3a0', '#7a4630', 0.6]} />
      <directionalLight
        ref={key}
        target={center}
        position={[hall.length / 2 + 12, 70, hall.width / 2 + 16]}
        color="#ffcf96"
        intensity={1.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-near={10}
        shadow-camera-far={110}
        shadow-normalBias={0.06}
      />
      {lights
        .filter((l) => stage && l.type === 'spot')
        .map((l) => (
          <spotLight
            key={l.id}
            target={stageTarget}
            position={[l.x, l.y, l.z]}
            color="#ffd9ae"
            intensity={1.7}
            decay={0}
            angle={0.95}
            penumbra={0.9}
          />
        ))}
    </>
  )
}

/** Even daylight for the zone map. */
const MapLight = () => (
  <>
    <ambientLight intensity={1.8} />
    <directionalLight position={[60, 120, 90]} intensity={1.6} />
  </>
)

export function Lights({ blueprint }: { blueprint: Blueprint }) {
  const viewMode = useViewStore((state) => state.viewMode)
  return viewMode === 1 ? <MapLight /> : <EveningLight blueprint={blueprint} />
}

const RINGS = [
  { radius: 2.6, y: 0, lamps: 14 },
  { radius: 1.5, y: 1.3, lamps: 8 },
]

/** Two-tier chandeliers hung from the ceiling. */
export function Chandeliers({ lights, ceiling }: { lights: Light[]; ceiling: number }) {
  const material = useMaterials()
  const hung = useMemo(
    () => (ceiling >= MIN_CHANDELIER_CEILING ? lights.filter((l) => l.type === 'chandelier') : []),
    [lights, ceiling],
  )
  const model = useOwned(() => {
    const metal = [new THREE.SphereGeometry(0.28, 12, 8).translate(0, 1.9, 0), rod([0, -0.4, 0], [0, 2.4, 0], 0.09, 8)]
    for (const { radius, y, lamps } of RINGS) {
      metal.push(new THREE.TorusGeometry(radius, 0.07, 6, 40).rotateX(Math.PI / 2).translate(0, y, 0))
      for (let i = 0; i < lamps; i += 2) {
        const a = (i / lamps) * Math.PI * 2
        metal.push(rod([0, 2, 0], [Math.cos(a) * radius, y, Math.sin(a) * radius], 0.035, 5))
      }
    }
    return {
      metal: merge(metal),
      crystal: new THREE.OctahedronGeometry(0.13).scale(0.7, 1.5, 0.7),
      bulb: new THREE.SphereGeometry(0.1, 8, 6).scale(1, 1.8, 1),
      cord: merge([box(0.06, 1, 0.06, [0, 0.5, 0])]),
    }
  }, [])
  const parts = useMemo(() => {
    const metal: THREE.Matrix4[] = []
    const cords: THREE.Matrix4[] = []
    const crystals: THREE.Matrix4[] = []
    const bulbs: THREE.Matrix4[] = []
    const halos: [number, number, number][] = []
    for (const l of hung) {
      metal.push(place(l.x, l.y, l.z))
      cords.push(place(l.x, l.y + 2.3, l.z, 0, [1, Math.max(0.1, ceiling - l.y - 2.3), 1]))
      for (const { radius, y, lamps } of RINGS) {
        for (let i = 0; i < lamps; i++) {
          const a = (i / lamps) * Math.PI * 2
          const x = l.x + Math.cos(a) * radius
          const z = l.z + Math.sin(a) * radius
          bulbs.push(place(x, l.y + y + 0.3, z))
          halos.push([x, l.y + y + 0.3, z])
        }
        const strands = lamps * 3
        for (let i = 0; i < strands; i++) {
          const a = (i / strands) * Math.PI * 2
          for (let drop = 0; drop < 3; drop++) {
            crystals.push(place(l.x + Math.cos(a) * radius, l.y + y - 0.25 - drop * 0.36, l.z + Math.sin(a) * radius, a))
          }
        }
      }
      // Tapering basket of crystals underneath.
      for (let ring = 0; ring < 5; ring++) {
        const r = 1.9 - ring * 0.42
        const count = Math.max(3, Math.round(r * 11))
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2
          crystals.push(place(l.x + Math.cos(a) * r, l.y - 0.5 - ring * 0.36, l.z + Math.sin(a) * r, a))
        }
      }
    }
    return { metal, cords, crystals, bulbs, halos }
  }, [hung, ceiling])
  return (
    <>
      <Instances geometry={model.metal} material={material('gold', 'shell')} matrices={parts.metal} />
      <Instances geometry={model.cord} material={material('gold', 'shell')} matrices={parts.cords} />
      <Instances geometry={model.crystal} material={material('crystal', 'shell')} matrices={parts.crystals} />
      <Instances geometry={model.bulb} material={material('lamp', 'shell')} matrices={parts.bulbs} />
      <Glows at={parts.halos} size={2.2} opacity={0.45} />
    </>
  )
}
