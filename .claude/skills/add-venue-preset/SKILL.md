---
name: add-venue-preset
description: Turn raw venue measurements into a validated JSON blueprint preset. Use when adding a real hall or auditorium.
---

Given raw measurements (hall L×W×H in ft, pillar coordinates, exit doors, counter corners, parking dimensions), write a JSON blueprint preset under `src/presets/`.

- Verify no counter, queue clearance or seating polygon overlaps a pillar or exit clearance zone.
- Compute aisle widths and flag any below 3.5 ft.
- Estimate car and bus bays for parking.
- List any measurement you had to assume, so it can be checked on site.
- Do not change renderer code.
