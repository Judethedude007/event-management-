import { doorLabel, doorRect } from './doors'
import type { Blueprint, Rect, Zone } from './types'
import { pillarRect } from '../geometry/seating'
import { platformRect } from '../geometry/stage'

export type ItemKind = 'zone' | 'table' | 'chair' | 'counter' | 'stage' | 'pillar' | 'door'

/** Points at one thing that can be arranged. The stage's id is always "stage". */
export interface ItemRef {
  kind: ItemKind
  id: string
}

/** In drawing order: large things first, so small ones stay on top and easy to pick. */
export function listItems(bp: Blueprint): ItemRef[] {
  const of = (kind: ItemKind, list: { id: string }[]) => list.map(({ id }) => ({ kind, id }))
  return [
    ...of('door', bp.exits),
    ...of('zone', bp.zones),
    ...of('counter', bp.counters),
    ...(bp.stage ? [{ kind: 'stage', id: 'stage' } as const] : []),
    ...of('table', bp.tables),
    ...of('chair', bp.chairs),
    ...of('pillar', bp.pillars),
  ]
}

const ZONE_NAMES: Record<Zone['type'], string> = {
  theater: 'Seating rows',
  banquet: 'Table group',
  dining: 'Dining rows',
}

/** Items of a kind are numbered only when there are several of them. */
function numbered(name: string, list: { id: string }[], id: string) {
  return list.length > 1 ? `${name} ${list.findIndex((i) => i.id === id) + 1}` : name
}

export function itemName(bp: Blueprint, { kind, id }: ItemRef): string {
  switch (kind) {
    case 'zone': {
      const zone = bp.zones.find((z) => z.id === id)
      const same = bp.zones.filter((z) => z.type === zone?.type)
      return numbered(ZONE_NAMES[zone?.type ?? 'theater'], same, id)
    }
    case 'door': {
      const type = bp.exits.find((e) => e.id === id)?.type ?? 'exit'
      const name = type === 'service' ? 'Service door' : doorLabel(type)
      return numbered(name, bp.exits.filter((e) => e.type === type), id)
    }
    case 'counter':
      return bp.counters.find((c) => c.id === id)?.name || numbered('Food section', bp.counters, id)
    case 'table':
      return numbered('Table', bp.tables, id)
    case 'chair':
      return numbered('Chair', bp.chairs, id)
    case 'pillar':
      return numbered('Pillar', bp.pillars, id)
    case 'stage':
      return 'Stage'
  }
}

/** The rectangle an item is moved and resized by. */
export function itemBounds(bp: Blueprint, { kind, id }: ItemRef): Rect | null {
  switch (kind) {
    case 'zone': {
      const zone = bp.zones.find((z) => z.id === id)
      return zone ? { x: zone.x, z: zone.z, w: zone.w, d: zone.d } : null
    }
    case 'counter': {
      const counter = bp.counters.find((c) => c.id === id)
      if (!counter) return null
      const xs = counter.points.map((p) => p[0])
      const zs = counter.points.map((p) => p[1])
      const [x, z] = [Math.min(...xs), Math.min(...zs)]
      return { x: counter.x + x, z: counter.z + z, w: Math.max(...xs) - x, d: Math.max(...zs) - z }
    }
    case 'door': {
      const door = bp.exits.find((e) => e.id === id)
      return door ? doorRect(door, bp.hall) : null
    }
    case 'stage':
      return bp.stage ? platformRect(bp.stage) : null
    case 'pillar': {
      const pillar = bp.pillars.find((p) => p.id === id)
      return pillar ? pillarRect(pillar) : null
    }
    case 'table': {
      const t = bp.tables.find((t) => t.id === id)
      return t ? { x: t.x - t.diameter / 2, z: t.z - t.diameter / 2, w: t.diameter, d: t.diameter } : null
    }
    case 'chair': {
      const c = bp.chairs.find((c) => c.id === id)
      return c ? { x: c.x - 0.75, z: c.z - 0.75, w: 1.5, d: 1.5 } : null
    }
  }
}
