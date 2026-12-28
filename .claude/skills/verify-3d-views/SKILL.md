---
name: verify-3d-views
description: Screenshot and check the 3D hall views with Playwright. Use after any visual feature.
---

Make sure the dev server is running (`npm run dev`). Open http://localhost:5173 with Playwright, load the 120×60 ft sample wedding hall preset (2 interior pillars, L-shaped buffet counter, parking zone), check console logs for WebGL/JS errors, and capture 5 screenshots:

1. Level 1 top-down with color-coded zones and parking.
2. Level 2 Food spotlight: glowing L-shaped counter, rest faded.
3. Level 2 Lighting spotlight.
4. Stage POV looking out at the seating.
5. Back-row seated POV (about 4 ft eye level), checking whether a pillar blocks the stage.

Report any Z-fighting, floating or sunk meshes, mirrored counters, clipped exits, or unreadable labels. Say which views do not exist yet instead of skipping them silently.
