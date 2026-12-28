import * as THREE from 'three'
import { useViewStore } from '../store/viewStore'
import * as tex from './textures'

/** What an object is, which decides its color on the Level 1 zone map. */
export type Category = 'shell' | 'pillars' | 'exits' | 'stage' | 'seating' | 'counters'

const standard = (params: THREE.MeshStandardMaterialParameters) =>
  new THREE.MeshStandardMaterial(params)

const repeated = (texture: THREE.Texture, x: number, y: number) => {
  texture.repeat.set(x, y)
  return texture
}

/** Level 3 materials, shared by the whole scene for the life of the app. */
const realistic = {
  carpet: standard({ map: tex.carpetTexture(), roughness: 1 }),
  wall: standard({ map: tex.wallTexture(), roughness: 0.85 }),
  wainscot: standard({ map: tex.woodTexture('#6b4328', 11, 1), roughness: 0.5 }),
  moulding: standard({ color: '#a98452', roughness: 0.45, metalness: 0.25 }),
  ceiling: standard({ color: '#b39a7c', roughness: 0.95 }),
  plaster: standard({
    color: '#d9c6a8',
    roughness: 0.75,
    emissive: '#ffa050',
    emissiveMap: tex.uplightTexture(),
    emissiveIntensity: 0.4,
  }),
  velvet: standard({
    color: '#5c1522',
    roughness: 0.8,
    side: THREE.DoubleSide,
    emissive: '#8a2416',
    emissiveMap: repeated(tex.uplightTexture(), 2, 1),
    emissiveIntensity: 0.5,
  }),
  drape: standard({
    color: '#e9dcc6',
    roughness: 0.85,
    side: THREE.DoubleSide,
    emissive: '#ff9a4a',
    emissiveMap: repeated(tex.uplightTexture(), 6, 1),
    emissiveIntensity: 1.1,
  }),
  stageFloor: standard({ map: repeated(tex.woodTexture('#94633c', 7), 0.125, 0.125), roughness: 0.35 }),
  door: standard({ map: tex.woodTexture('#9a6440', 13, 1), roughness: 0.45 }),
  runner: standard({ map: tex.runnerTexture(), roughness: 0.95 }),
  cloth: standard({ color: '#efe6d6', roughness: 0.9, side: THREE.DoubleSide }),
  upholstery: standard({ color: '#c78f86', roughness: 0.8 }),
  /** White, because each chair cushion carries its own color. */
  cushion: standard({ color: '#ffffff', roughness: 0.85 }),
  gold: standard({ color: '#c9964a', roughness: 0.32, metalness: 0.75 }),
  silver: standard({ color: '#cfcac2', roughness: 0.3, metalness: 0.55 }),
  china: standard({ color: '#f7f2ea', roughness: 0.25 }),
  glass: standard({ color: '#fff4e2', roughness: 0.05, transparent: true, opacity: 0.5 }),
  crystal: standard({
    color: '#fff1da',
    roughness: 0.05,
    metalness: 0.2,
    emissive: '#ffbf78',
    emissiveIntensity: 0.55,
    flatShading: true,
  }),
  marble: standard({ color: '#e9e2d6', roughness: 0.25 }),
  bloom: standard({ color: '#ffffff', roughness: 0.75 }),
  leaf: standard({ color: '#7d9560', roughness: 0.8, side: THREE.DoubleSide }),
  sweet: standard({ color: '#ffffff', roughness: 0.55 }),
  candle: standard({ color: '#f6ead2', roughness: 0.6, emissive: '#ff9c42', emissiveIntensity: 0.35 }),
  lamp: new THREE.MeshBasicMaterial({ color: '#ffe0a8', toneMapped: false }),
  sign: new THREE.MeshBasicMaterial({ map: tex.exitSignTexture(), toneMapped: false }),
}

export type MaterialName = keyof typeof realistic

const flat = (color: string) => new THREE.MeshLambertMaterial({ color, toneMapped: false })

/** Level 1 materials: one flat color per category. */
const zoneMap: Record<Category, THREE.Material> = {
  shell: new THREE.MeshLambertMaterial({
    color: '#94A3B8',
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    toneMapped: false,
  }),
  pillars: flat('#EF4444'),
  exits: flat('#22C55E'),
  stage: flat('#8B5CF6'),
  seating: flat('#3B82F6'),
  counters: flat('#F97316'),
}
for (const m of Object.values(zoneMap)) m.side = THREE.DoubleSide
zoneMap.shell.side = THREE.FrontSide

/** Unlit floor layers that only the zone map shows. */
const unlit = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false })
export const mapMaterials = {
  ground: unlit('#D5DAE1'),
  floor: unlit('#F8FAFC'),
  exitZone: unlit('#22C55E'),
  parkingLine: unlit('#F8FAFC'),
  parkingBay: unlit('#4B5563'),
}

/** Picks the material for an object from its category and the current view level. */
export function useMaterials() {
  const viewMode = useViewStore((state) => state.viewMode)
  return (name: MaterialName, category: Category): THREE.Material =>
    viewMode === 1 ? zoneMap[category] : realistic[name]
}

/** A copy of a surface material lit by its own light map. The caller disposes both. */
export function withLightMap(name: 'carpet' | 'wall' | 'wainscot' | 'moulding' | 'ceiling', lightMap: THREE.Texture) {
  const material = realistic[name].clone()
  material.lightMap = lightMap
  material.lightMapIntensity = 3.4
  return material
}

/** Heights of stacked floor layers, spaced to avoid Z-fighting. */
export const LAYER_Y = {
  ground: -0.05,
  floor: 0,
  parkingLine: 0.01,
  runner: 0.02,
  parkingBay: 0.03,
  exitZone: 0.04,
}
