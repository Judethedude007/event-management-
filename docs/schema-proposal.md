# Proposal: folder layout, blueprint schema, view system

Status: **awaiting approval**. No app code has been scaffolded.

## Folder layout
```
src/
  blueprint/   types.ts, validate.ts
  presets/     wedding-120x60.json
  geometry/    polygon.ts, footprints.ts, seating.ts, collision.ts   (pure functions, testable without WebGL)
  scene/       HallScene, Shell, Pillars, Exits, Stage, TheaterZone, BanquetZone, Counters, Parking, Lights
  views/       materials.ts   (one material set per level)
  camera/      CameraRig, povs.ts
  store/       viewStore.ts
  ui/          ViewSwitcher, SpaceHud
```

## Coordinates
- Feet. Origin at the hall's north-west corner. x runs east (length), z runs south (width), y is up.
- Pillars and stage are placed by center; zones and parking by minimum corner; counters by a local origin plus points.
- Parking sits outside the hall, so negative values are allowed there.

## Types
```ts
type ID = string;
type Point = [x: number, z: number];
type Wall = 'north' | 'south' | 'east' | 'west';
type Facing = '+x' | '-x' | '+z' | '-z';
/** Rectangle by minimum corner: w runs along x, d along z. */
interface Rect { x: number; z: number; w: number; d: number }

interface Blueprint {
  version: 1;
  unit: 'ft';
  hall: { length: number; width: number; height: number };
  /** x,z = center */
  pillars: ({ id: ID; x: number; z: number } &
    ({ shape: 'square'; width: number; depth: number } | { shape: 'round'; diameter: number }))[];
  /** offset = distance along the wall from its low-coordinate end */
  exits: { id: ID; wall: Wall; offset: number; width: number; type: 'main' | 'emergency' | 'service'; clearance: number }[];
  /** x,z = center; width runs across the front */
  stage: { x: number; z: number; width: number; depth: number; height: number; facing: Facing; decor?: 'floral_arch' | 'led_wall' | 'podium' };
  zones: (
    | ({ id: ID; type: 'theater'; facing: Facing; seatWidth: number; rowPitch: number; centerAisle: number; sideAisle: number } & Rect)
    | ({ id: ID; type: 'banquet'; tableDiameter: number; chairsPerTable: 6 | 8 | 10; tablePitch: number } & Rect)
  )[];
  /** points are local to x,z; three or more, not self-intersecting */
  counters: { id: ID; category: 'food' | 'welcome' | 'gift' | 'photo'; shape: 'rect' | 'L' | 'U'; x: number; z: number; points: Point[]; height: number; queueSide: Facing; queueDepth: number }[];
  parking: ({ id: ID; label: 'VIP' | 'General' | 'Bus' | 'Valet'; carBays: number; busBays: number } & Rect)[];
  lights: { id: ID; type: 'spot' | 'chandelier' | 'wash'; x: number; y: number; z: number }[];
}
```
Seat rows and columns are computed from the zone size and spacing, not stored. Seats that collide with a pillar are skipped.

## Sample hall (120×60 ft)
About 424 seats: a 400-position theater block less 8 pillar hits, plus 4 banquet tables of 8. L counter is 120 sq ft. No zone, stage, counter, queue or exit-clearance rectangles overlap.
```json
{
  "version": 1,
  "unit": "ft",
  "hall": { "length": 120, "width": 60, "height": 22 },
  "pillars": [
    { "id": "p1", "shape": "square", "x": 45, "z": 15, "width": 2, "depth": 2 },
    { "id": "p2", "shape": "square", "x": 45, "z": 45, "width": 2, "depth": 2 }
  ],
  "exits": [
    { "id": "e1", "wall": "north", "offset": 60, "width": 8, "type": "emergency", "clearance": 6 },
    { "id": "e2", "wall": "south", "offset": 60, "width": 8, "type": "main", "clearance": 6 },
    { "id": "e3", "wall": "east", "offset": 18, "width": 8, "type": "emergency", "clearance": 6 }
  ],
  "stage": { "x": 9, "z": 30, "width": 32, "depth": 14, "height": 3, "facing": "+x", "decor": "floral_arch" },
  "zones": [
    { "id": "z1", "type": "theater", "x": 24, "z": 6, "w": 60, "d": 48, "facing": "-x", "seatWidth": 1.8, "rowPitch": 3, "centerAisle": 5, "sideAisle": 3.5 },
    { "id": "z2", "type": "banquet", "x": 88, "z": 4, "w": 24, "d": 32, "tableDiameter": 5, "chairsPerTable": 8, "tablePitch": 11 }
  ],
  "counters": [
    { "id": "c1", "category": "food", "shape": "L", "x": 96, "z": 42, "points": [[0,0],[20,0],[20,14],[16,14],[16,4],[0,4]], "height": 3, "queueSide": "-z", "queueDepth": 6 }
  ],
  "parking": [{ "id": "vip", "label": "VIP", "x": -45, "z": 5, "w": 35, "d": 50, "carBays": 18, "busBays": 0 }],
  "lights": [{ "id": "l1", "type": "spot", "x": 20, "y": 20, "z": 30 }]
}
```

## One scene, three levels
- `viewStore` holds `viewMode: 1 | 2 | 3`, `activeAmenity: 'food' | 'lighting' | 'exits' | 'parking' | 'audio' | null` and `pov`.
- Every object declares a `category`. `materials.ts` maps (category, viewMode, activeAmenity) to a shared material, so geometry is never rebuilt on a view change.
- Level 1: flat colors. Level 2: the chosen category glows, the rest drops to 15% ghost. Level 3: textured decor and lighting.
- Audio is in the amenity list but has no schema entry yet; speakers would be added later.

## Click-Any-Seat POV
- Each `InstancedMesh` keeps an array where index = `instanceId` and holds that seat's position and heading.
- On click, read `event.instanceId`, look up the seat, place the camera about 4 ft above its floor position facing the zone's `facing`, and ease there.
- This avoids reading offsets back out of matrices when a chair is built from several meshes.
- Changes to the seat list must rebuild the instances and recompute the bounding sphere, or clicks will miss.

## To decide before scaffolding
1. Approve the layout and schema, or say what to change.
2. Backend (not needed until phase 5): FastAPI or Node.js.
