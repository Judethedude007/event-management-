import { create } from 'zustand'
import { planLayouts, type PlanResult } from '../planner/plan'
import type { PlanRequest } from '../planner/request'
import { useLayoutStore } from './layoutStore'

interface PlannerState {
  open: boolean
  request: PlanRequest
  result: PlanResult | null
  working: boolean
  setOpen: (open: boolean) => void
  /** Changes the form. Suggestions made for the old answers are dropped. */
  change: (patch: Partial<PlanRequest>) => void
  suggest: () => void
}

/** Kept outside the panel so the answers survive selecting an item or visiting the 3D view. */
export const usePlannerStore = create<PlannerState>((set, get) => ({
  open: false,
  request: { guests: 150, event: 'wedding', style: 'round', sittings: 1, food: 2 },
  result: null,
  working: false,
  setOpen: (open) => set({ open }),
  change: (patch) => set(({ request }) => ({ request: { ...request, ...patch }, result: null })),
  suggest: () => {
    set({ working: true, result: null })
    // Large halls can take a second or two, so the button gets to say so first.
    setTimeout(() => {
      try {
        set({ result: planLayouts(useLayoutStore.getState().blueprint, get().request) })
      } finally {
        set({ working: false })
      }
    }, 30)
  },
}))
