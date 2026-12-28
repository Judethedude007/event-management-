# Design direction

Goal: the hall should look like a believable event venue, and a user should be able to arrange it.
Reference for feel: seats.movie's 3D cinema view (Hall / Seat toggle, shaped chairs, warm lighting, tap a seat to sit in it). Take the ideas, not its branding, assets or layout.
This changes the build order: realism and arranging come before more view modes.

## Look (evening wedding reception first)
- Floor: carpet or wood with visible texture, and an aisle runner to the stage.
- Walls: panelled, with curtains behind the stage, wall lamps and exit signs. Ceiling with downlights. Hide walls and ceiling that block the camera in Hall view.
- Stage: raised platform with steps, backdrop, floral arch, couple's seating.
- Chairs: seat, back and legs (not a box), instanced. Round banquet tables with cloths and chairs. Buffet counter with cloth and dishes.
- Lighting: warm and soft, with fake glows for lamps. Keep it fast on a mid-range phone; no per-lamp real-time lights.
- Build furniture in code first. Any downloaded model or texture must be CC0 or licensed for commercial use, and listed in docs/assets.md.

## Arrange mode
- Top-down 2D with 1 ft snap: add, move, rotate, duplicate and delete stage, seating blocks, banquet tables, counters and pillars. Undo and redo.
- Presets: Wedding, Reception, Conference.
- Live seat count; red highlight for pillar overlap, blocked exit, aisle under 3.5 ft, or missing buffet queue space.
- Save and load the blueprint JSON.
- The same blueprint drives 2D and 3D.

## Views
- Hall: orbit and zoom.
- Seat: tap any chair to sit at eye level and look around. Show whether a pillar blocks the stage.

## Organizer requirements (from the first realistic build)
Users are venue organizers planning an event before setting it up. Where this section differs from the text above, this section wins.

- **Stage seat:** the couple's sofa and any stage chair can be tapped, giving the view from the stage over the guests.
- **Any hall:** set length, width and height; place doors on any wall; start from a blank hall or a preset. Changing the size keeps items inside or flags them.
- **Pillars are optional:** none by default in a new hall; add them only if the real venue has them.
- **Food:** any number of food sections, each with a name, shape, size and queue side; a kitchen or service door.
- **Arrange from above:** add, move, rotate, resize, duplicate and delete stage, seating blocks, single tables and chairs, food sections, pillars and lights.
- **Lighting:** place wall lamps, downlights, stage spots and string lights; switch day and evening. Cheap fake glows, not one real light per lamp.
- **Comfort check:** space per guest, chair spacing, aisle width, distance and view to the stage, walking distance to food, and estimated queue wait (show the assumptions; these are estimates).
- **Food delivery:** show the service route from the kitchen door to each food section and table area, and flag routes that are blocked or too narrow (under 4 ft).
- **Stage planning:** move and resize stage items (arch, sofa, podium, flowers, screen).
- **Parking:** hide it for now. Keep it in the schema.
