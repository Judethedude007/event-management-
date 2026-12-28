# 3D Event Hall & Seating Planner

## Stack & Commands
- Frontend: Vite + TypeScript, React 19, Three.js (`three` r187, pin `~0.187.0`), `@react-three/fiber` v9, `@react-three/drei` v10, `zustand` v5.
- Dev server: `npm run dev` (http://localhost:5173)
- Typecheck: `npx tsc -b` (plain `tsc --noEmit` checks no files with Vite's project references)
- Build: `npm run build`
- Asset compression: `npx @gltf-transform/cli optimize in.glb out.glb --compress draco --texture-compress webp --texture-size 1024` (keep the loader's decoder matched to the compression used).

## Core Architecture (Do Not Duplicate Scenes)
- Store every venue and event layout as one JSON blueprint using feet as the canonical unit (`hall`, `pillars`, `exits`, `parking`, `stage`, `zones`, `counters`, `lights`), so a shared URL reconstructs any hall fast without heavy 3D files.
- Render Level 1 (color-coded zone map + parking), Level 2 (Amenity Spotlight wireframe/emissive filter), and Level 3 (textured decor + Guest POV) from one scene, swapping materials from `viewMode` and `activeAmenity` in Zustand, because separate scenes cause drift and double memory use.
- Level 1 colors: stage `#8B5CF6`, seating `#3B82F6`, food/counters `#F97316`, exits/aisles `#22C55E`, pillars `#EF4444`, parking `#4B5563`.
- Represent rectangular, L-shaped, and U-shaped counters as 2D polygons `[[x, z], ...]`, extrude with `THREE.ExtrudeGeometry`, and compute area from the same vertices (shoelace) so the HUD matches the geometry. Build the shape with `(x, -z)` and then rotate -90° about X, otherwise the counter is mirrored in z.
- Put floor zone planes at small Y offsets (`0.01`–`0.04`) above the slab to prevent Z-fighting.

## 3D Performance & R3F Rules
- Render repeated chairs, banquet tables, and parking bays with `THREE.InstancedMesh` so 500–2,000 seats stay responsive on mid-range phones.
- For Click-Any-Seat POV, read `event.instanceId` and derive the eye-level camera from that instance's world matrix (about 4 ft seated, 5.4 ft standing).
- Never call React `setState` inside `useFrame`; mutate refs so the canvas does not re-render every frame.
- Cap `dpr={[1, 2]}`, use `frameloop="demand"` with `invalidate()` when nothing animates, and dispose manually created geometries, materials and textures on unmount.
- Keep real-time shadows off in Level 1 and Level 2.
- Import addons from `three/addons/...`, set `colorSpace = THREE.SRGBColorSpace` on color textures, and prefer `Timer` over `Clock`.
- Check the `threejsresources` MCP before using Three.js/R3F APIs you are unsure about.

## Safety & Fit Math
- Highlight objects red when their footprint overlaps a pillar, blocks an exit clearance zone, or leaves an aisle narrower than 3.5 ft.
- Food counters need a 6–8 ft queue clearance in front; draw it as a striped zone and include it in collision checks.

## Done Means
- `npm run build` exits 0.
- No WebGL or console errors when loading the sample 120×60 ft wedding hall preset.
- Playwright screenshots show the modified view renders with no clipped pillars, inverted counter faces, or Z-fighting.
