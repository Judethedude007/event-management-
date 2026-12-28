import type { EventType } from './request'

/** Distances in feet that one suggested layout is built with. */
export interface Spacing {
  title: string
  /** Walkway along the walls. */
  wall: number
  /** Walkway between blocks of seats, and between seats and food. */
  aisle: number
  /** From the stage steps to the first guests. */
  front: number
  center: number
  seatWidth: number
  rowPitch: number
  /** Between the middles of round tables. */
  tablePitch: number
  chairsPerTable: 8 | 10
  serveAisle: number
  rowGap: number
  /** Guests along each side of a dining table; the first is preferred. */
  benches: number[]
  queue: number
}

/** Roomiest first. None goes below the limits that Arrange marks in red. */
const SPACINGS: Spacing[] = [
  {
    title: 'Roomy', wall: 5, aisle: 5, front: 6, center: 6, seatWidth: 2, rowPitch: 3.5,
    tablePitch: 13, chairsPerTable: 8, serveAisle: 5, rowGap: 4.5, benches: [8, 4], queue: 8,
  },
  {
    title: 'Standard', wall: 4, aisle: 4, front: 5, center: 5, seatWidth: 1.8, rowPitch: 3,
    tablePitch: 12, chairsPerTable: 8, serveAisle: 4.5, rowGap: 4, benches: [8, 12], queue: 7,
  },
  {
    title: 'Most seats', wall: 3.5, aisle: 3.5, front: 4, center: 4, seatWidth: 1.7, rowPitch: 2.75,
    tablePitch: 12, chairsPerTable: 10, serveAisle: 4, rowGap: 3.5, benches: [12, 8, 16], queue: 6,
  },
]

/** Weddings get the widest center aisle, for the walk to the stage. */
export const spacingsFor = (event: EventType): Spacing[] =>
  SPACINGS.map((s) => ({ ...s, center: event === 'wedding' ? s.center : Math.max(4, s.center - 1) }))

export const TABLE_DIAMETER = 5
/** Longest run of chairs between two aisles, so nobody has to pass more than half of them. */
export const MAX_CHAIRS_IN_RUN = 14
/** Rows before a walkway crosses the block. */
export const MAX_ROWS = 20

export const FOOD_SIZE = { length: 14, depth: 3, offWall: 1 }

export const stageSizeFor = (event: EventType) =>
  ({
    wedding: { width: 32, depth: 14, height: 3 },
    reception: { width: 26, depth: 12, height: 2.5 },
    conference: { width: 24, depth: 10, height: 2 },
  })[event]
