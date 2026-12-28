import { useEffect, useRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type { Blueprint } from '../blueprint/types'
import type { Seat } from '../geometry/seating'
import type { Hall } from '../blueprint/types'
import { directionForKey, movement } from './movement'
import { SHOW_PARKING, useViewStore } from '../store/viewStore'

const EYE_HEIGHT = 4
const HALL_FOV = 40
const SEAT_FOV = 62
const MOVE_SECONDS = 1.3

interface Shot {
  position: THREE.Vector3
  lookAt: THREE.Vector3
  fov: number
}

/** How much of the screen the hall may fill in Hall view. */
const FILL = 0.94

/** Looks over the hall from the corner opposite the stage, just far enough back to see all of it. */
function hallShot({ hall, stage, parking }: Blueprint, aspect: number, viewMode: number): Shot {
  const facing = stage?.facing ?? '+x'
  // Stand in front of the stage, whichever wall it backs on.
  const towardX = facing === '-x' ? -1 : 1
  const towardZ = facing === '-z' ? -1 : 1
  const tall = aspect < 1 && viewMode === 3
  // On a tall screen, look down the aisle at the stage so the hall fills the height.
  const direction = !tall
    ? new THREE.Vector3(towardX * 0.8, 0.72, towardZ * 0.6)
    : facing.endsWith('x')
      ? new THREE.Vector3(towardX, 1, 0.22)
      : new THREE.Vector3(0.22, 1, towardZ)

  // Everything that must be in view: the floor, and the walls except at the open corner nearest the camera.
  const points: THREE.Vector3[] = []
  for (const x of [0, hall.length]) {
    for (const z of [0, hall.width]) {
      points.push(new THREE.Vector3(x, 0, z))
      const nearest = x > 0 === direction.x > 0 && z > 0 === direction.z > 0
      if (!nearest) points.push(new THREE.Vector3(x, hall.height, z))
    }
  }
  if (viewMode === 1 && SHOW_PARKING) {
    for (const { x, z, w, d } of parking) points.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + w, 0, z + d))
  }

  const forward = direction.normalize().negate()
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()
  const up = new THREE.Vector3().crossVectors(right, forward)
  const slope = Math.tan(THREE.MathUtils.degToRad(HALL_FOV / 2)) * FILL
  // For each screen direction, the closest position where every point fits between the two edges.
  const fit = (axis: THREE.Vector3, slope: number) => {
    const low = Math.max(...points.map((p) => p.dot(axis) - slope * p.dot(forward)))
    const high = Math.min(...points.map((p) => p.dot(axis) + slope * p.dot(forward)))
    return { offset: (low + high) / 2, depth: (high - low) / (2 * slope) }
  }
  const across = fit(right, slope * aspect)
  const vertical = fit(up, slope)
  const depth = Math.min(across.depth, vertical.depth)
  const position = new THREE.Vector3()
    .addScaledVector(right, across.offset)
    .addScaledVector(up, vertical.offset)
    .addScaledVector(forward, depth)
  // Turn around the spot on the floor in the middle of the picture.
  const lookAt = position.clone().addScaledVector(forward, -position.y / forward.y)
  return { position, lookAt, fov: HALL_FOV }
}

/** Eye level in a chair: guests look at the stage, and people on it look out over the guests. */
function seatShot(seat: Seat, { stage }: Blueprint): Shot {
  const position = new THREE.Vector3(seat.x, seat.y + EYE_HEIGHT, seat.z)
  const ahead = new THREE.Vector3(Math.sin(seat.heading), 0, Math.cos(seat.heading))
  const lookAt =
    stage && !seat.onStage
      ? new THREE.Vector3(stage.x, stage.height + 3.5, stage.z)
      : position.clone().addScaledVector(ahead, 40).setY(seat.onStage ? 2 : EYE_HEIGHT)
  return { position, lookAt, fov: SEAT_FOV }
}

/** Shifts the view so the point it turns around stays on the hall floor. */
function keepInHall(controls: OrbitControlsImpl, hall: Hall) {
  const { target, object } = controls
  const dx = THREE.MathUtils.clamp(target.x, 0, hall.length) - target.x
  const dz = THREE.MathUtils.clamp(target.z, 0, hall.width) - target.z
  if (dx === 0 && dz === 0) return
  target.x += dx
  target.z += dz
  object.position.x += dx
  object.position.z += dz
}

/** Share of the distance to the floor covered in a second, so movement feels the same at any zoom. */
const MOVE_SPEED = 0.6

export function CameraRig({ blueprint }: { blueprint: Blueprint }) {
  const mode = useViewStore((state) => state.camera)
  const seat = useViewStore((state) => state.seat)
  const viewMode = useViewStore((state) => state.viewMode)
  const resets = useViewStore((state) => state.resets)
  const get = useThree((state) => state.get)
  const invalidate = useThree((state) => state.invalidate)
  const canvas = useThree((state) => state.gl.domElement)
  const controls = useRef<OrbitControlsImpl>(null)
  const move = useRef<{ from: Shot; to: Shot; progress: number } | null>(null)
  const placed = useRef(false)

  useEffect(() => {
    if (mode === 'arrange') return
    // Use up any spin left over from the last drag, or it would be added to the next view.
    controls.current!.enableDamping = false
    controls.current!.update()
    const { camera, size } = get()
    const lens = camera as THREE.PerspectiveCamera
    const to =
      mode === 'seat' && seat ? seatShot(seat, blueprint) : hallShot(blueprint, size.width / size.height, viewMode)
    const ahead = lens.getWorldDirection(new THREE.Vector3())
    const from: Shot = {
      position: lens.position.clone(),
      lookAt: lens.position.clone().addScaledVector(ahead, lens.position.distanceTo(to.lookAt)),
      fov: lens.fov,
    }
    const instant = !placed.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    placed.current = true
    controls.current!.enabled = false
    movement.clear()
    move.current = { from, to, progress: instant ? 1 : 0 }
    invalidate()
  }, [mode, seat, blueprint, viewMode, resets, get, invalidate])

  // Arrow keys and WASD walk the Hall view over the floor.
  useEffect(() => {
    if (mode !== 'hall') return
    const stop = movement.onStart(invalidate)
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof Element && event.target.closest('input, select, textarea')) return
      const direction = directionForKey(event)
      if (!direction) return
      event.preventDefault()
      movement.press(direction)
    }
    const up = (event: KeyboardEvent) => {
      const direction = directionForKey(event)
      if (direction) movement.release(direction)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', movement.releaseAll)
    return () => {
      stop()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', movement.releaseAll)
    }
  }, [mode, invalidate])

  // In a chair the wheel zooms the lens, because the head stays put.
  useEffect(() => {
    if (mode !== 'seat') return
    const zoom = (event: WheelEvent) => {
      event.preventDefault()
      const lens = get().camera as THREE.PerspectiveCamera
      lens.fov = THREE.MathUtils.clamp(lens.fov + event.deltaY * 0.03, 25, 75)
      lens.updateProjectionMatrix()
      invalidate()
    }
    canvas.addEventListener('wheel', zoom, { passive: false })
    return () => canvas.removeEventListener('wheel', zoom)
  }, [mode, canvas, get, invalidate])

  useFrame((state, delta) => {
    const current = move.current
    const lens = state.camera as THREE.PerspectiveCamera
    if (!current) {
      if (mode !== 'hall') return
      const seconds = Math.min(delta, 1 / 20)
      const go = movement.step(seconds)
      if (!go) return
      const { target } = controls.current!
      const ahead = lens.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
      const reach = lens.position.distanceTo(target) * MOVE_SPEED * seconds
      const shift = ahead.clone().multiplyScalar(go.forward * reach)
      shift.x -= ahead.z * go.right * reach
      shift.z += ahead.x * go.right * reach
      target.add(shift)
      lens.position.add(shift)
      keepInHall(controls.current!, blueprint.hall)
      controls.current!.update()
      state.invalidate()
      return
    }
    // The first frame after a pause reports a long delta; cap it so the move never skips.
    current.progress = Math.min(1, current.progress + Math.min(delta, 1 / 20) / MOVE_SECONDS)
    const t = THREE.MathUtils.smootherstep(current.progress, 0, 1)
    const { from, to } = current
    lens.position.lerpVectors(from.position, to.position, t)
    lens.lookAt(new THREE.Vector3().lerpVectors(from.lookAt, to.lookAt, t))
    lens.fov = THREE.MathUtils.lerp(from.fov, to.fov, t)
    lens.near = 0.2
    if (current.progress === 1) {
      move.current = null
      settle(controls.current!, lens, to, mode === 'seat')
    }
    lens.updateProjectionMatrix()
    state.invalidate()
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      // Dragging with the right button or two fingers slides over the floor, not up into the air.
      screenSpacePanning={false}
      onChange={() => {
        if (mode === 'hall' && !move.current) keepInHall(controls.current!, blueprint.hall)
      }}
    />
  )
}

/** Hands the camera back to the user once it has arrived. */
function settle(controls: OrbitControlsImpl, lens: THREE.PerspectiveCamera, shot: Shot, seated: boolean) {
  if (seated) {
    // Orbiting a point just in front of the eyes feels like turning your head.
    const ahead = shot.lookAt.clone().sub(shot.position).normalize()
    controls.target.copy(shot.position).addScaledVector(ahead, 0.1)
    controls.minDistance = 0.1
    controls.maxDistance = 0.1
    controls.minPolarAngle = 0.9
    controls.maxPolarAngle = 2.3
    controls.rotateSpeed = -0.35
  } else {
    lens.near = 1
    controls.target.copy(shot.lookAt)
    controls.minDistance = 15
    controls.maxDistance = Math.max(260, shot.position.distanceTo(shot.lookAt) * 1.3)
    controls.minPolarAngle = 0
    controls.maxPolarAngle = Math.PI / 2 - 0.04
    controls.rotateSpeed = 0.7
  }
  controls.enableZoom = !seated
  controls.enablePan = !seated
  controls.enabled = true
  controls.update()
  controls.enableDamping = true
}
