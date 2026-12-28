import { create } from 'zustand'
import type { Seat } from '../geometry/seating'
import { useLayoutStore } from './layoutStore'

/** 1 = color-coded zone map, 3 = realistic. Level 2 (amenity spotlight) is not built yet. */
export type ViewMode = 1 | 3

/** Parking stays in the blueprint but is not shown for now. */
export const SHOW_PARKING = false

interface ViewState {
  viewMode: ViewMode
  camera: 'hall' | 'seat' | 'arrange'
  /** The last chair sat in; kept after returning to Hall view so it stays marked. */
  seat: Seat | null
  sitIn: (seat: Seat) => void
  showHall: () => void
  arrange: () => void
  /** Goes up by one each time the Hall view is asked to go back to where it started. */
  resets: number
  resetHall: () => void
}

/** The zone map has no button yet; open it with ?level=1. */
const startLevel = new URLSearchParams(window.location.search).get('level') === '1' ? 1 : 3

export const useViewStore = create<ViewState>((set, get) => {
  // Leaving Arrange mode is when the 3D scene picks up the edited layout.
  const leaveArrange = () => {
    if (get().camera === 'arrange') useLayoutStore.getState().publish()
  }
  return {
    viewMode: startLevel,
    camera: 'hall',
    seat: null,
    resets: 0,
    resetHall: () => set((state) => ({ resets: state.resets + 1 })),
    sitIn: (seat) => {
      leaveArrange()
      set({ seat, camera: 'seat' })
    },
    showHall: () => {
      leaveArrange()
      set({ camera: 'hall' })
    },
    // Chairs may move or disappear while arranging, so forget the chosen one.
    arrange: () => set({ camera: 'arrange', seat: null }),
  }
})
