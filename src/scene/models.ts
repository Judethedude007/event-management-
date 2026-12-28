import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Point } from '../blueprint/types'

/** Furniture models built in code, in feet, standing on y = 0 with the front toward +z. */

type Vec3 = [number, number, number]

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g))
  const merged = mergeGeometries(flat)
  for (const g of [...parts, ...flat]) g.dispose()
  return merged
}

export const box = (w: number, h: number, d: number, [x, y, z]: Vec3) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z)

export const softBox = (w: number, h: number, d: number, r: number, [x, y, z]: Vec3, segments = 1) =>
  new RoundedBoxGeometry(w, h, d, segments, r).translate(x, y, z)

/** A round bar between two points. */
export function rod(from: Vec3, to: Vec3, radius: number, sides = 6): THREE.BufferGeometry {
  const a = new THREE.Vector3(...from)
  const b = new THREE.Vector3(...to)
  const direction = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(radius, radius, direction.length(), sides, 1, true)
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()),
  )
  const middle = a.add(b).multiplyScalar(0.5)
  return g.translate(middle.x, middle.y, middle.z)
}

const lathe = (profile: [number, number][], segments: number) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  )

/** Chiavari-style banquet chair: slim legs, ladder-and-spindle back. */
export function chairFrame() {
  const parts: THREE.BufferGeometry[] = [box(1.36, 0.1, 1.32, [0, 1.46, 0])]
  for (const s of [-1, 1]) {
    parts.push(
      rod([s * 0.62, 0, 0.6], [s * 0.6, 1.46, 0.58], 0.05),
      rod([s * 0.62, 0, -0.68], [s * 0.6, 1.46, -0.6], 0.05),
      rod([s * 0.6, 1.46, -0.6], [s * 0.57, 3.05, -0.8], 0.05),
      rod([s * 0.61, 0.55, 0.6], [s * 0.61, 0.55, -0.64], 0.03, 4),
      rod([s * 0.61, 0.95, 0.59], [s * 0.61, 0.95, -0.62], 0.03, 4),
    )
  }
  for (const [y, z] of [[1.95, -0.66], [2.72, -0.76], [3.03, -0.8]]) {
    parts.push(rod([-0.59, y, z], [0.59, y, z], 0.042))
  }
  for (const y of [0.6, 1]) parts.push(rod([-0.6, y, 0.59], [0.6, y, 0.59], 0.03, 4))
  for (const x of [-0.38, -0.19, 0, 0.19, 0.38]) {
    parts.push(rod([x, 1.95, -0.66], [x, 2.72, -0.76], 0.026, 4))
  }
  return merge(parts)
}

export const chairCushion = () => softBox(1.3, 0.24, 1.26, 0.09, [0, 1.62, 0.02])

/** An invisible, easy-to-tap block around a chair. */
export const chairHitBox = () => box(1.6, 3.1, 1.5, [0, 1.55, -0.05])

/**
 * Hanging or standing cloth that follows a floor path in soft pleats.
 * `gather` is how strongly the pleats show at the top (0 = pulled flat).
 */
export function pleats(
  path: Point[],
  height: number,
  { pleat = 0.9, depth = 0.16, gather = 0.8 }: { pleat?: number; depth?: number; gather?: number } = {},
) {
  const lengths = path.slice(1).map(([x, z], i) => Math.hypot(x - path[i][0], z - path[i][1]))
  const total = lengths.reduce((a, b) => a + b, 0)
  const columns = Math.max(2, Math.round((total / pleat) * 8))
  const rows = 5
  const folds = Math.max(1, Math.round(total / pleat))
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  let segment = 0
  let before = 0

  for (let c = 0; c <= columns; c++) {
    const s = (c / columns) * total
    while (segment < lengths.length - 1 && s > before + lengths[segment]) before += lengths[segment++]
    const [ax, az] = path[segment]
    const [bx, bz] = path[segment + 1]
    const t = Math.min(1, (s - before) / lengths[segment])
    const nx = (bz - az) / lengths[segment]
    const nz = -(bx - ax) / lengths[segment]
    // Whole numbers of waves, so cloth that wraps around closes without a gap.
    const around = (s / total) * Math.PI * 2
    const wave = Math.sin(around * folds + Math.sin(around * Math.round(folds * 0.31)) * 0.7)
    for (let r = 0; r <= rows; r++) {
      const v = r / rows
      const push = wave * depth * (1 + (gather - 1) * v)
      positions.push(ax + (bx - ax) * t + nx * push, v * height, az + (bz - az) * t + nz * push)
      uvs.push(c / columns, v)
    }
  }
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      const i = c * (rows + 1) + r
      indices.push(i, i + 1, i + rows + 1, i + 1, i + rows + 2, i + rows + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export const TABLE_HEIGHT = 2.5

/** Round table under a floor-length cloth. */
export function tableCloth(radius: number) {
  const circle: Point[] = Array.from({ length: 65 }, (_, i) => {
    const a = (i / 64) * Math.PI * 2
    return [Math.cos(a) * (radius + 0.04), Math.sin(a) * (radius + 0.04)]
  })
  const skirt = pleats(circle, TABLE_HEIGHT, { pleat: 0.95, depth: 0.15, gather: 0.05 })
  const top = new THREE.CircleGeometry(radius + 0.05, 64).rotateX(-Math.PI / 2).translate(0, TABLE_HEIGHT, 0)
  return merge([skirt, top])
}

/** Long table under a floor-length cloth, with its long side along x. */
export function longTableCloth(length: number, width: number) {
  const [x, z] = [length / 2, width / 2]
  const outline: Point[] = [[-x, -z], [x, -z], [x, z], [-x, z], [-x, -z]]
  const skirt = pleats(outline, TABLE_HEIGHT, { pleat: 0.85, depth: 0.1, gather: 0.05 })
  const top = new THREE.PlaneGeometry(length + 0.03, width + 0.03).rotateX(-Math.PI / 2).translate(0, TABLE_HEIGHT, 0)
  return merge([skirt, top])
}

/** Raised enough to sit clear of the charger under it. */
export const plate = () =>
  lathe([[0, 0.06], [0.26, 0.06], [0.4, 0.1], [0.41, 0.08], [0.26, 0.05], [0, 0.05]], 20)

export const charger = () => lathe([[0, 0.02], [0.5, 0.035], [0.52, 0.02], [0.5, 0], [0, 0]], 20)

export const goblet = () =>
  lathe([[0.12, 0], [0.12, 0.015], [0.018, 0.04], [0.018, 0.3], [0.1, 0.38], [0.125, 0.5], [0.105, 0.66]], 10)

export const napkin = () => new THREE.ConeGeometry(0.17, 0.42, 4, 1, true).translate(0, 0.21, 0)

/** A full bloom: a sphere folded into spiralling petals. */
export function bloom() {
  const g = new THREE.SphereGeometry(1, 11, 7)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const around = Math.atan2(v.z, v.x)
    const fold = Math.sin(around * 5 + v.y * 4.5)
    const cup = v.y > 0.8 ? 0.74 : 1
    v.multiplyScalar(cup * (0.88 + 0.16 * fold))
    v.y *= 0.78
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

/** A leaf creased along its middle. */
export function leaf() {
  const g = new THREE.BufferGeometry()
  const points = [[0, 0, 0], [0.32, 0.1, 0.45], [0, 0, 0.5], [-0.32, 0.1, 0.45], [0, 0.05, 1.15]]
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3))
  g.setIndex([0, 2, 1, 0, 3, 2, 2, 4, 1, 2, 3, 4])
  g.computeVertexNormals()
  return g
}

export const candle = () => new THREE.CylinderGeometry(0.09, 0.09, 1, 10).translate(0, 0.5, 0)
export const flame = () => new THREE.SphereGeometry(0.055, 8, 6).scale(1, 2.1, 1)

/** Two-seat sofa for the couple. */
export function sofaCushions() {
  const parts: THREE.BufferGeometry[] = [
    softBox(5.2, 0.6, 2.2, 0.15, [0, 0.95, 0], 3),
    softBox(2.3, 0.42, 1.95, 0.18, [-1.18, 1.42, 0.1], 3),
    softBox(2.3, 0.42, 1.95, 0.18, [1.18, 1.42, 0.1], 3),
  ]
  for (const s of [-1, 1]) {
    parts.push(softBox(0.55, 1.15, 2.2, 0.24, [s * 2.65, 1.45, 0], 3))
    parts.push(softBox(2.55, 2, 0.5, 0.24, [s * 1.27, 2.3, -0.95], 3))
  }
  return merge(parts)
}

export function sofaFrame() {
  const parts: THREE.BufferGeometry[] = [box(5.5, 0.12, 2.3, [0, 0.62, 0])]
  for (const x of [-2.5, 2.5]) for (const z of [-0.95, 0.95]) parts.push(rod([x, 0, z], [x, 0.6, z], 0.09, 8))
  // Gilt rail over the back.
  parts.push(rod([-2.5, 3.34, -0.95], [2.5, 3.34, -0.95], 0.08, 8))
  return merge(parts)
}

/** Roll-top chafing dish. */
export function chafingDish() {
  const parts: THREE.BufferGeometry[] = [
    box(2, 0.3, 1.3, [0, 0.62, 0]),
    box(2.1, 0.06, 1.4, [0, 0.79, 0]),
    new THREE.CylinderGeometry(0.62, 0.62, 1.9, 20, 1, false, 0, Math.PI)
      .rotateZ(Math.PI / 2)
      .scale(1, 0.85, 1)
      .translate(0, 0.82, 0),
    box(1.9, 0.04, 1.2, [0, 0.1, 0]),
  ]
  for (const x of [-0.9, 0.9]) for (const z of [-0.55, 0.55]) parts.push(rod([x, 0, z], [x, 0.5, z], 0.04))
  return merge(parts)
}

export const chafingHandle = () =>
  merge([
    rod([-0.35, 1.28, 0.36], [0.35, 1.28, 0.36], 0.035),
    rod([-0.35, 1.16, 0.32], [-0.35, 1.28, 0.36], 0.03),
    rod([0.35, 1.16, 0.32], [0.35, 1.28, 0.36], 0.03),
  ])

/** Footed serving stand. */
export const servingStand = () =>
  lathe([[0.4, 0], [0.38, 0.05], [0.08, 0.12], [0.08, 0.5], [0.95, 0.56], [1, 0.62], [0, 0.6]], 28)

export const wallLampShade = () => new THREE.CylinderGeometry(0.2, 0.3, 0.85, 12, 1, true)
