import { useMemo } from 'react'
import * as THREE from 'three'
import { glowTexture } from '../views/textures'
import { useOwned } from './helpers'

type Vec3 = [number, number, number]

/** Soft halos that stand in for real lights; all of them are one draw call. */
export function Glows({ at, size, color = '#ffb35c', opacity = 0.8 }: { at: Vec3[]; size: number; color?: string; opacity?: number }) {
  const positions = useMemo(() => new Float32Array(at.flat()), [at])
  const { texture } = useOwned(() => ({ texture: glowTexture() }), [])
  if (at.length === 0) return null
  return (
    <points key={at.length}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={texture}
        size={size}
        color={color}
        opacity={opacity}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}
