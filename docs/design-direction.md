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

## Next requirements
- **Hall view movement:** move forward, back, left and right (right-drag or two fingers, arrow keys/WASD, and on-screen arrows on phones), plus orbit, zoom and a reset button. Keep the camera from getting lost outside the hall.
- **Doors:** add, move along any wall, resize, delete and label each as Entrance, Exit, Emergency exit or Service. Warn if there is no entrance or emergency exit, or a door is blocked.
- **Dining rows:** a new seating type: long tables in rows running perpendicular to the stage, so guests eat and see the programme by turning side-on. Options: chairs on one side or both, row length, gap between rows, serving aisle width (at least 4 ft where servers walk), centre aisle. Show seat count, and with a chosen number of sittings, total guests served.
- **Plan from guest count:** in Arrange, the organizer enters guests, event type, seating style (theatre rows, round tables, dining rows, mixed), sittings and food sections. Offer 2 or 3 layouts for the current hall with seat count, aisle widths and warnings; apply one and keep editing. If the guests do not fit, say so and give the maximum. Never overlap items or block doors. A typed sentence such as "600 guests, wedding, dining rows, 2 sittings" may fill the form. Use rules in code first, with no AI service and no API key in the browser.
- Capacity and safety results are planning estimates, not fire or building code approval; say so on screen.

## Dining bench size
- Each side of a dining table or bench holds a multiple of 4 guests (4, 8, 12, ...), each with room to eat. Table length follows from the seat count. The layout planner and editor only offer these sizes.
- A "sitting" is one round of guests eating at the same seats. Label it "Sittings (food rounds)" with a short hint, and show seats × sittings = guests served.

## Stage studio
- A Stage mode with its own front view: backdrops (curtain, floral wall, LED screen, uploaded photo), mandapam, arch, sofa and chairs, nilavilakku, podium, flowers, speakers. Move and resize each.
- Themes: Kerala Hindu wedding, church wedding, reception, conference. Each is a starting point that stays editable.
- Lights: spot, wash, string, chandelier, lamp. Set colour, brightness and position. Scenes: day, ceremony, evening. The look is a preview, not measured light levels.
- Client view: see the stage from any seat, and compare two designs side by side.
- Equipment list: items and lights with quantity, organizer's own prices, total quote, and estimated wattage.

## My catalogue (where this differs from "Stage studio", this wins)
Each event manager shows clients samples of what they actually have, and the client picks. Themes are optional shortcuts; a stage can start blank and hold any mix (a church wedding may be only a sofa and decorations).

- **Add an item:** name, category (backdrop, mandapam, sofa, chair, arch, flowers, lamp, light, other), photo, width, height, depth, price. Edit and delete.
- **How it appears in 3D:**
  - Backdrops: the photo shown on a panel at its real size.
  - Sofas, chairs, arches, mandapams: pick the closest built-in shape, then set size, colour and fabric.
  - Small decor: photo cut-out standing on the stage (transparent PNG works best).
  - Exact look: import a .glb model file.
  Say plainly in the app that shapes and cut-outs are approximate, and show the real photo when an item is tapped.
- **Client picking:** browse the catalogue by category, tap to place or swap, mark favourites, save 2 or 3 options and compare them.
- **Lighting:** the same items under day, ceremony and evening, plus placed coloured lights.
- **Quote:** selected items with quantity and price, and a total.
- **Storage:** keep the catalogue and photos in the browser (IndexedDB) with export and import to a file. Sharing with clients on their own phones needs a backend, later.
