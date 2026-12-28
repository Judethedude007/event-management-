import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

const HEIGHT_PX = 24
const FONT = '600 13px system-ui, sans-serif'
const PADDING_PX = 8
/** Drawn larger than shown so text stays sharp on high-density screens. */
const RESOLUTION = 3

function drawLabel(text: string) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  ctx.font = FONT
  const width = Math.ceil(ctx.measureText(text).width) + PADDING_PX * 2
  canvas.width = width * RESOLUTION
  canvas.height = HEIGHT_PX * RESOLUTION

  // Resizing the canvas resets its state, so the font is set again.
  ctx.scale(RESOLUTION, RESOLUTION)
  ctx.font = FONT
  ctx.fillStyle = '#0F172A'
  ctx.beginPath()
  ctx.roundRect(0, 0, width, HEIGHT_PX, 4)
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, width / 2, HEIGHT_PX / 2 + 1)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return { texture, width }
}

/**
 * Text that always faces the camera at a constant pixel size, on top of the scene.
 * A sprite rather than drei's Html, which logs React unmount errors in StrictMode.
 */
export function Label({ position, text }: { position: [number, number, number]; text: string }) {
  const { texture, width } = useMemo(() => drawLabel(text), [text])
  useEffect(() => () => texture.dispose(), [texture])

  const viewportHeight = useThree((state) => state.size.height)
  const fov = useThree((state) => (state.camera as THREE.PerspectiveCamera).fov)
  const unitsPerPixel = (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2))) / viewportHeight

  return (
    <sprite
      position={position}
      scale={[width * unitsPerPixel, HEIGHT_PX * unitsPerPixel, 1]}
      renderOrder={10}
    >
      <spriteMaterial map={texture} sizeAttenuation={false} depthTest={false} toneMapped={false} transparent />
    </sprite>
  )
}
