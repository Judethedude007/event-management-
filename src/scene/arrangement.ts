import * as THREE from 'three'
import { seededRandom } from '../geometry/random'

const PALETTE = ['#f7e6d4', '#f3dcc8', '#eec4b4', '#e6a99f', '#d98d88', '#b5525a'].map((c) => new THREE.Color(c))

export interface Bouquet {
  blooms: THREE.Matrix4[]
  colors: THREE.Color[]
  leaves: THREE.Matrix4[]
}

/** Collects flowers and leaves so a whole arrangement draws in two calls. */
export function arrangement(seed: number) {
  const random = seededRandom(seed)
  const bouquet: Bouquet = { blooms: [], colors: [], leaves: [] }
  const position = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const scale = new THREE.Vector3()

  const push = (list: THREE.Matrix4[], size: number) => {
    euler.set(random() * Math.PI * 2, random() * Math.PI * 2, random() * Math.PI * 2)
    list.push(
      new THREE.Matrix4().compose(position, rotation.setFromEuler(euler), scale.setScalar(size)),
    )
  }

  /** Flowers over the surface of an ellipsoid, with leaves showing between them. */
  function cluster(x: number, y: number, z: number, rx: number, ry: number, rz: number, count: number, size: number) {
    for (let i = 0; i < count * 2; i++) {
      const isLeaf = i >= count
      const up = random() * 2 - 1
      const around = random() * Math.PI * 2
      const ring = Math.sqrt(1 - up * up)
      const reach = isLeaf ? 0.95 : 0.75 + random() * 0.25
      position.set(
        x + Math.cos(around) * ring * rx * reach,
        y + up * ry * reach,
        z + Math.sin(around) * ring * rz * reach,
      )
      if (isLeaf) {
        push(bouquet.leaves, size * (1.1 + random() * 0.9))
      } else {
        push(bouquet.blooms, size * (0.6 + random() * 0.7))
        bouquet.colors.push(PALETTE[Math.floor(random() * PALETTE.length)])
      }
    }
  }

  /** Flowers strung along a path; `thickness` may vary from start (0) to end (1). */
  function garland(
    path: (t: number) => [number, number, number],
    clusters: number,
    perCluster: number,
    thickness: (t: number) => number,
    size: number,
  ) {
    for (let i = 0; i < clusters; i++) {
      const t = (i + 0.5) / clusters
      const [x, y, z] = path(t)
      const r = thickness(t) * (0.8 + random() * 0.4)
      cluster(x, y, z, r, r, r, perCluster, size)
    }
  }

  return { bouquet, cluster, garland }
}
