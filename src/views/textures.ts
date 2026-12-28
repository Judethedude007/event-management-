import * as THREE from 'three'
import { seededRandom } from '../geometry/random'

type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void

function paint(width: number, height: number, draw: Draw): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

/** Fine light and dark speckle, for fibre and plaster. */
function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number, seed: number) {
  const random = seededRandom(seed)
  const image = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < image.data.length; i += 4) {
    const n = (random() - 0.5) * strength
    image.data[i] += n
    image.data[i + 1] += n
    image.data[i + 2] += n
  }
  ctx.putImageData(image, 0, 0)
}

/** A stylised damask flower, drawn around the current origin. */
function motif(ctx: CanvasRenderingContext2D, size: number) {
  for (let i = 0; i < 8; i++) {
    ctx.save()
    ctx.rotate((i * Math.PI) / 4)
    const long = i % 2 === 0 ? 1 : 0.62
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(size * 0.3, -size * 0.3 * long, size * 0.2, -size * 0.75 * long, 0, -size * long)
    ctx.bezierCurveTo(-size * 0.2, -size * 0.75 * long, -size * 0.3, -size * 0.3 * long, 0, 0)
    ctx.fill()
    ctx.restore()
  }
}

/** Repeats motifs in a half-drop pattern with curved lattice lines; tiles seamlessly. */
function damask(ctx: CanvasRenderingContext2D, w: number, h: number, cells: number, color: string) {
  const cw = w / cells
  const ch = h / cells
  ctx.fillStyle = color
  ctx.strokeStyle = color
  ctx.lineWidth = cw * 0.035
  for (let row = -1; row <= cells * 2; row++) {
    for (let col = -1; col <= cells; col++) {
      const x = (col + (row % 2 === 0 ? 0 : 0.5)) * cw
      const y = (row * ch) / 2
      ctx.save()
      ctx.translate(x, y)
      motif(ctx, cw * 0.27)
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(0, -ch / 2)
        ctx.bezierCurveTo(side * cw * 0.1, -ch * 0.25, side * cw * 0.5, -ch * 0.25, side * cw * 0.5, 0)
        ctx.stroke()
      }
      ctx.restore()
    }
  }
}

export const carpetTexture = () =>
  paint(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#43191f'
    ctx.fillRect(0, 0, w, h)
    damask(ctx, w, h, 3, 'rgba(176, 124, 78, 0.26)')
    speckle(ctx, w, h, 46, 1)
  })

/** Soft patterned wallpaper; one tile is 8 ft wide and 16 ft tall. */
export const wallTexture = () =>
  paint(512, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#b89c7c'
    ctx.fillRect(0, 0, w, h)
    damask(ctx, w, h / 2, 4, 'rgba(235, 212, 176, 0.28)')
    ctx.save()
    ctx.translate(0, h / 2)
    damask(ctx, w, h / 2, 4, 'rgba(235, 212, 176, 0.28)')
    ctx.restore()
    speckle(ctx, w, h, 14, 2)
  })

export const woodTexture = (base: string, seed: number, planks = 8) =>
  paint(1024, 1024, (ctx, w, h) => {
    const random = seededRandom(seed)
    ctx.fillStyle = base
    ctx.fillRect(0, 0, w, h)
    const plank = h / planks
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? '255,220,170' : '20,8,0'}, ${random() * 0.14})`
      ctx.fillRect(0, i * plank, w, plank)
      for (let line = 0; line < 26; line++) {
        const y = (i + random()) * plank
        ctx.strokeStyle = `rgba(30, 12, 2, ${0.05 + random() * 0.16})`
        ctx.lineWidth = 0.5 + random() * 1.8
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.bezierCurveTo(w * 0.3, y + (random() - 0.5) * 9, w * 0.7, y + (random() - 0.5) * 9, w, y)
        ctx.stroke()
      }
      ctx.fillStyle = 'rgba(12, 4, 0, 0.6)'
      ctx.fillRect(0, i * plank, w, 2)
      ctx.fillRect(random() * w, i * plank, 2, plank)
    }
    speckle(ctx, w, h, 12, seed)
  })

/** Ivory runner with a gold border; u runs across the aisle. */
export const runnerTexture = () =>
  paint(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e6d8c0'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#b98f4e'
    for (const x of [8, 22, w - 26, w - 12]) ctx.fillRect(x, 0, x === 8 || x === w - 12 ? 4 : 5, h)
    speckle(ctx, w, h, 22, 5)
  })

/** Warm light rising from a lamp at the bottom centre and fading upward. */
export const uplightTexture = () =>
  paint(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, w, h)
    ctx.translate(w / 2, h)
    ctx.scale(1, 3.4)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.56)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.35, '#8c8c8c')
    g.addColorStop(1, '#000')
    ctx.fillStyle = g
    ctx.fillRect(-w / 2, -h, w, h * 2)
  })

export const glowTexture = () =>
  paint(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.12, 'rgba(255,255,255,0.5)')
    g.addColorStop(0.4, 'rgba(255,255,255,0.12)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, w)
  })

/** Order of the signs on the sheet, top to bottom. */
export const SIGN_ORDER = ['main', 'exit', 'emergency', 'service'] as const

/** A sheet with one sign above another, for each type of door. */
export const doorSignTexture = () =>
  paint(512, 1024, (ctx, w, h) => {
    const words = { main: ['ENTRANCE'], exit: ['EXIT'], emergency: ['EMERGENCY', 'EXIT'], service: ['SERVICE'] }
    const cell = h / SIGN_ORDER.length
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    SIGN_ORDER.forEach((type, i) => {
      ctx.fillStyle = type === 'service' ? '#3a3f4a' : '#0b7a43'
      ctx.fillRect(0, i * cell, w, cell)
      ctx.fillStyle = '#fff'
      const lines = words[type]
      ctx.font = `700 ${{ main: 92, exit: 160, emergency: 80, service: 104 }[type]}px system-ui, sans-serif`
      lines.forEach((line, n) => {
        ctx.fillText(line, w / 2, i * cell + (cell * (n + 1)) / (lines.length + 1) + (lines.length > 1 ? (n - 0.5) * 12 : 0) + 6)
      })
    })
  })

export interface Glow {
  /** Position on the surface in feet, from its top-left corner. */
  x: number
  y: number
  rx: number
  ry: number
  /** 0 to 1 */
  strength: number
}

/**
 * A light map in feet: soft pools of lamp light over a dim base. Used in place of
 * real-time lights so any number of lamps costs one texture lookup.
 */
export function lightMapTexture(width: number, height: number, base: number, glows: Glow[]) {
  const scale = Math.min(12, 1024 / Math.max(width, height))
  const texture = paint(Math.ceil(width * scale), Math.ceil(height * scale), (ctx, w, h) => {
    const level = Math.round(base * 255)
    ctx.fillStyle = `rgb(${level}, ${Math.round(level * 0.8)}, ${Math.round(level * 0.6)})`
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'lighter'
    for (const { x, y, rx, ry, strength } of glows) {
      ctx.save()
      ctx.translate(x * scale, y * scale)
      ctx.scale(rx * scale, ry * scale)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, `rgba(255, 190, 112, ${strength})`)
      g.addColorStop(0.3, `rgba(255, 172, 92, ${strength * 0.5})`)
      g.addColorStop(0.65, `rgba(255, 150, 70, ${strength * 0.14})`)
      g.addColorStop(1, 'rgba(255, 140, 60, 0)')
      ctx.fillStyle = g
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
  })
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  texture.channel = 1
  // Light adds up linearly, so the painted values are used as they are.
  texture.colorSpace = THREE.NoColorSpace
  return texture
}
