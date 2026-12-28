import type { Point } from '../blueprint/types'

export function pointInPolygon([x, z]: Point, polygon: Point[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i]
    const [xj, zj] = polygon[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** Distance to the closest edge, and the direction that edge runs in. */
export function nearestEdge([x, z]: Point, polygon: Point[]): { distance: number; angle: number } {
  let best = { distance: Infinity, angle: 0 }
  polygon.forEach(([ax, az], i) => {
    const [bx, bz] = polygon[(i + 1) % polygon.length]
    const dx = bx - ax
    const dz = bz - az
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    const distance = Math.hypot(x - ax - t * dx, z - az - t * dz)
    if (distance < best.distance) best = { distance, angle: Math.atan2(dz, dx) }
  })
  return best
}

/** Evenly spaced places to set things down on a counter, kept `margin` from its edges. */
export function spotsOnPolygon(polygon: Point[], margin: number, spacing: number) {
  const xs = polygon.map((p) => p[0])
  const zs = polygon.map((p) => p[1])
  const spots: { x: number; z: number; angle: number }[] = []
  for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.25) {
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.25) {
      if (!pointInPolygon([x, z], polygon)) continue
      const edge = nearestEdge([x, z], polygon)
      if (edge.distance < margin) continue
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < spacing)) continue
      spots.push({ x, z, angle: edge.angle })
    }
  }
  return spots
}
