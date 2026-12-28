/**
 * Blueprint schema v1. All lengths are feet.
 * Origin is the hall's north-west corner: x runs east, z runs south, y is up.
 */
export type ID = string
export type Point = [x: number, z: number]
export type Wall = 'north' | 'south' | 'east' | 'west'
export type Facing = '+x' | '-x' | '+z' | '-z'

/** Rectangle by minimum corner: w runs along x, d along z. */
export interface Rect {
  x: number
  z: number
  w: number
  d: number
}

export interface Hall {
  length: number
  width: number
  height: number
}

/** x,z = center */
export type Pillar = { id: ID; x: number; z: number } & (
  | { shape: 'square'; width: number; depth: number }
  | { shape: 'round'; diameter: number }
)

export interface Exit {
  id: ID
  wall: Wall
  /** Distance along the wall from its low-coordinate end to the near edge of the opening. */
  offset: number
  width: number
  /** 'main' is an entrance and 'exit' an ordinary way out. */
  type: 'main' | 'exit' | 'emergency' | 'service'
  /** Depth into the hall that must stay clear. */
  clearance: number
}

/** x,z = center; width runs across the front */
export interface Stage {
  x: number
  z: number
  width: number
  depth: number
  height: number
  facing: Facing
  decor?: 'floral_arch' | 'led_wall' | 'podium'
}

export type Zone =
  | ({
      id: ID
      type: 'theater'
      facing: Facing
      seatWidth: number
      rowPitch: number
      centerAisle: number
      sideAisle: number
    } & Rect)
  | ({
      id: ID
      type: 'banquet'
      tableDiameter: number
      chairsPerTable: 6 | 8 | 10
      tablePitch: number
    } & Rect)
  | ({
      id: ID
      type: 'dining'
      /** Toward the stage. Tables run this way, so guests turn to the side to watch. */
      facing: Facing
      /** Chairs along one long side of each table, or both. */
      sides: 1 | 2
      /** Guests along each side of a full table, in fours. The table's length follows from it. */
      seatsPerSide: number
      /** Between the backs of rows where servers do not walk. */
      rowGap: number
      /** Where servers walk: beside every table, and between one table and the next behind it. */
      serveAisle: number
      centerAisle: number
      /** How many times the seats are filled during the meal. */
      sittings: number
    } & Rect)

/** A single round table with chairs around it; x,z = center. */
export interface SingleTable {
  id: ID
  x: number
  z: number
  diameter: number
  chairs: number
}

/** A single chair; x,z = center. One that stands on the stage is raised to stage height. */
export interface SingleChair {
  id: ID
  x: number
  z: number
  /** Degrees; 0 faces +z and 90 faces +x. */
  heading: number
}

export interface Counter {
  id: ID
  name?: string
  category: 'food' | 'welcome' | 'gift' | 'photo'
  shape: 'rect' | 'L' | 'U'
  x: number
  z: number
  /** Local to x,z; three or more, not self-intersecting. */
  points: Point[]
  height: number
  queueSide: Facing
  queueDepth: number
}

/** Sits outside the hall, so x and z may be negative. */
export type Parking = {
  id: ID
  label: 'VIP' | 'General' | 'Bus' | 'Valet'
  carBays: number
  busBays: number
} & Rect

export interface Light {
  id: ID
  type: 'spot' | 'chandelier' | 'wash'
  x: number
  y: number
  z: number
}

export interface Blueprint {
  version: 1
  unit: 'ft'
  hall: Hall
  pillars: Pillar[]
  exits: Exit[]
  /** Left out when the hall has no stage. */
  stage?: Stage
  zones: Zone[]
  tables: SingleTable[]
  chairs: SingleChair[]
  counters: Counter[]
  parking: Parking[]
  lights: Light[]
}
