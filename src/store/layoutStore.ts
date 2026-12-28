import { create } from 'zustand'
import type { ItemRef } from '../blueprint/items'
import type { Blueprint } from '../blueprint/types'
import { parseBlueprint } from '../blueprint/validate'
import weddingHall from '../presets/wedding-120x60.json'

const STORAGE_KEY = 'event-hall-layout'
const HISTORY_LIMIT = 100

export const weddingSample = (): Blueprint => parseBlueprint(weddingHall)

interface LayoutState {
  blueprint: Blueprint
  /** The layout the 3D scene shows. It catches up when Arrange mode closes. */
  shown: Blueprint
  past: Blueprint[]
  future: Blueprint[]
  selected: ItemRef | null
  select: (ref: ItemRef | null) => void
  /** Shows a change in progress, such as a drag, without adding an undo step. */
  preview: (blueprint: Blueprint) => void
  /** Makes a change that can be undone. `from` is the layout before a previewed change. */
  commit: (blueprint: Blueprint, from?: Blueprint) => void
  undo: () => void
  redo: () => void
  publish: () => void
}

/** The layout from the last visit, or the wedding sample. */
function startLayout(): Blueprint {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return parseBlueprint(JSON.parse(saved))
  } catch {
    // An unreadable saved layout should not stop the app from opening.
  }
  return weddingSample()
}

function remember(blueprint: Blueprint) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(blueprint))
  } catch {
    // Storage can be full or switched off; saving to a file still works.
  }
}

const start = startLayout()

export const useLayoutStore = create<LayoutState>((set, get) => ({
  blueprint: start,
  shown: start,
  past: [],
  future: [],
  selected: null,
  select: (selected) => set({ selected }),
  preview: (blueprint) => set({ blueprint }),
  commit: (blueprint, from = get().blueprint) => {
    if (blueprint === from) return
    set(({ past }) => ({ blueprint, past: [...past, from].slice(-HISTORY_LIMIT), future: [] }))
    remember(blueprint)
  },
  undo: () => {
    const { past, future, blueprint } = get()
    const previous = past.at(-1)
    if (!previous) return
    set({ blueprint: previous, past: past.slice(0, -1), future: [blueprint, ...future] })
    remember(previous)
  },
  redo: () => {
    const { past, future, blueprint } = get()
    if (!future.length) return
    set({ blueprint: future[0], past: [...past, blueprint], future: future.slice(1) })
    remember(future[0])
  },
  publish: () => set(({ blueprint }) => ({ shown: blueprint })),
}))
