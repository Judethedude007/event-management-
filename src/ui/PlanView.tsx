import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { doorLabel, nearestWall, placeDoor } from '../blueprint/doors'
import { canResize, resizeItem, shiftItem, sizeLimits } from '../blueprint/edit'
import { itemBounds, itemName, listItems, type ItemRef } from '../blueprint/items'
import type { Blueprint, Rect } from '../blueprint/types'
import { queueRect } from '../geometry/collision'
import { DINING_TABLE_WIDTH, diningLayout } from '../geometry/dining'
import { exitClearanceRect } from '../geometry/footprints'
import { layoutSeating, type Seat } from '../geometry/seating'
import { stepsRect } from '../geometry/stage'
import { useLayoutStore } from '../store/layoutStore'

/** Blank space around the hall, in feet. */
const MARGIN = 5

type Corner = readonly [0 | 1, 0 | 1]
const CORNERS: Corner[] = [[0, 0], [1, 0], [1, 1], [0, 1]]
/** A door only gets wider or narrower, so it has a handle at each end. */
const endsOf = (b: Rect): Corner[] => (b.w > b.d ? [[0, 0], [1, 0]] : [[0, 0], [0, 1]])

interface Drag {
  ref: ItemRef
  /** The layout when the drag began; every step is worked out from it. */
  base: Blueprint
  bounds: Rect
  start: { x: number; z: number }
  corner?: Corner
}

/** Snaps so that edges of blocks, and centers of tables and chairs, land on whole feet. */
function moved(drag: Drag, dx: number, dz: number): Blueprint {
  const { ref, bounds, base } = drag
  const centered = ref.kind === 'table' || ref.kind === 'chair'
  const x = bounds.x + (centered ? bounds.w / 2 : 0)
  const z = bounds.z + (centered ? bounds.d / 2 : 0)
  return shiftItem(base, ref, Math.round(x + dx) - x, Math.round(z + dz) - z)
}

/** A door slides along its wall, and jumps to whichever wall the pointer is nearest. */
function movedDoor({ ref, base, bounds, start }: Drag, now: { x: number; z: number }): Blueprint {
  const door = base.exits.find((e) => e.id === ref.id)!
  const { wall, along } = nearestWall(now, base.hall)
  const alongX = wall === 'north' || wall === 'south'
  const grabbed = wall === door.wall ? (alongX ? start.x - bounds.x : start.z - bounds.z) : door.width / 2
  return placeDoor(base, ref.id, { wall, offset: Math.round(along - grabbed) })
}

function resized({ ref, bounds: b, base, corner }: Drag, dx: number, dz: number): Blueprint {
  const [right, bottom] = corner!
  const { minW, minD, max } = sizeLimits(base, ref)
  const size = (length: number, min: number) => Math.min(max, Math.max(min, Math.round(length)))
  let w = size(b.w + (right ? dx : -dx), minW)
  let d = size(b.d + (bottom ? dz : -dz), minD)
  if (ref.kind === 'table') w = d = Math.max(w, d)
  // A straight counter may be thin one way, but the opposite corner always stays put.
  return resizeItem(base, ref, { x: right ? b.x : b.x + b.w - w, z: bottom ? b.z : b.z + b.d - d, w, d })
}

const rectProps = ({ x, z, w, d }: Rect) => ({ x, y: z, width: w, height: d })

function ChairMark({ seat }: { seat: Seat }) {
  return (
    <g transform={`translate(${seat.x} ${seat.z}) rotate(${(-seat.heading * 180) / Math.PI})`}>
      <rect x={-0.65} y={-0.6} width={1.3} height={1.25} rx={0.25} />
      <rect x={-0.65} y={-0.8} width={1.3} height={0.28} rx={0.1} className="plan-chair-back" />
    </g>
  )
}

/** The hall from above, north wall at the top. Edits the same blueprint the 3D view draws. */
export function PlanView({ issues }: { issues: Map<string, string[]> }) {
  const { blueprint, selected, select, preview, commit } = useLayoutStore()
  const { hall, stage } = blueprint
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<Drag | null>(null)
  const [pixelsPerFoot, setPixelsPerFoot] = useState(8)
  const { seats, tables, sofa } = useMemo(() => layoutSeating(blueprint), [blueprint])

  const width = hall.length + MARGIN * 2
  const height = hall.width + MARGIN * 2
  useEffect(() => {
    const element = svg.current!
    const measure = () => {
      const box = element.getBoundingClientRect()
      setPixelsPerFoot(Math.max(1, Math.min(box.width / width, box.height / height)))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    measure()
    return () => observer.disconnect()
  }, [width, height])
  /** Feet covered by a number of screen pixels, to keep text and handles one size. */
  const px = (pixels: number) => pixels / pixelsPerFoot

  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !drag.current) return
      preview(drag.current.base)
      drag.current = null
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [preview])

  const toFeet = (event: PointerEvent) => {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return { x: point.x, z: point.y }
  }
  const begin = (event: PointerEvent, ref: ItemRef, corner?: Corner) => {
    if (event.button !== 0 || drag.current) return
    event.stopPropagation()
    svg.current!.setPointerCapture(event.pointerId)
    select(ref)
    drag.current = { ref, corner, base: blueprint, bounds: itemBounds(blueprint, ref)!, start: toFeet(event) }
  }
  const follow = (event: PointerEvent) => {
    const current = drag.current
    if (!current) return
    const now = toFeet(event)
    const dx = now.x - current.start.x
    const dz = now.z - current.start.z
    // A press that barely moves is a tap to select, and must not nudge the item onto the grid.
    if (blueprint === current.base && Math.hypot(dx, dz) * pixelsPerFoot < 4) return
    preview(current.corner ? resized(current, dx, dz) : current.ref.kind === 'door' ? movedDoor(current, now) : moved(current, dx, dz))
  }
  const finish = () => {
    const current = drag.current
    drag.current = null
    if (current && useLayoutStore.getState().blueprint !== current.base) {
      commit(useLayoutStore.getState().blueprint, current.base)
    }
  }
  const abort = () => {
    if (drag.current) preview(drag.current.base)
    drag.current = null
  }

  const drawn = (ref: ItemRef) => {
    const own = seats.filter((s) => {
      if (ref.kind === 'chair') return s.id === ref.id
      if (ref.kind === 'stage') return false
      // Chairs in a table group belong to its tables, whose ids start with the group's.
      return s.owner === ref.id || (ref.kind === 'zone' && s.owner.startsWith(`${ref.id}-t`))
    })
    const bounds = itemBounds(blueprint, ref)!
    const zone = ref.kind === 'zone' ? blueprint.zones.find((z) => z.id === ref.id) : undefined
    const dining = zone?.type === 'dining' ? diningLayout(zone) : null
    const chairs = own.map((seat) => <ChairMark key={seat.id} seat={seat} />)
    switch (ref.kind) {
      case 'door': {
        const door = blueprint.exits.find((e) => e.id === ref.id)!
        const clear = exitClearanceRect(door, hall)
        const alongX = door.wall === 'north' || door.wall === 'south'
        const wall = door.wall === 'south' ? hall.width : door.wall === 'east' ? hall.length : 0
        const [a, b] = [door.offset, door.offset + door.width]
        const name = door.type === 'emergency' ? 'Emergency' : doorLabel(door.type)
        // Written along the wall's direction when the doorway is too narrow to read across.
        const [cx, cz] = [clear.x + clear.w / 2, clear.z + clear.d / 2]
        const upright = clear.w * pixelsPerFoot < name.length * 6 && clear.d >= clear.w
        return (
          <>
            <rect className="plan-clear" {...rectProps(clear)} />
            <line
              x1={alongX ? a : wall}
              x2={alongX ? b : wall}
              y1={alongX ? wall : a}
              y2={alongX ? wall : b}
              strokeWidth={px(7)}
            />
            <line
              className="plan-door-grip"
              x1={alongX ? a : wall}
              x2={alongX ? b : wall}
              y1={alongX ? wall : a}
              y2={alongX ? wall : b}
              strokeWidth={px(26)}
            />
            <text x={cx} y={cz} fontSize={px(11)} transform={upright ? `rotate(-90 ${cx} ${cz})` : undefined}>
              {name}
            </text>
          </>
        )
      }
      case 'zone':
        return (
          <>
            <rect className="plan-body" {...rectProps(bounds)} rx={px(3)} />
            {dining?.serving.map((r, i) => (
              <rect key={i} className="plan-serving" {...rectProps(r)} />
            ))}
            {dining?.tables.map((t) => (
              <rect
                key={t.id}
                className="plan-table"
                {...rectProps({
                  x: t.x - (t.alongX ? t.length : DINING_TABLE_WIDTH) / 2,
                  z: t.z - (t.alongX ? DINING_TABLE_WIDTH : t.length) / 2,
                  w: t.alongX ? t.length : DINING_TABLE_WIDTH,
                  d: t.alongX ? DINING_TABLE_WIDTH : t.length,
                })}
              />
            ))}
            {tables
              .filter((t) => t.id.startsWith(`${ref.id}-t`))
              .map((t) => (
                <circle key={t.id} className="plan-table" cx={t.x} cy={t.z} r={t.radius} />
              ))}
            <g className="plan-chairs">{chairs}</g>
          </>
        )
      case 'table':
        return (
          <>
            <circle className="plan-hit" cx={bounds.x + bounds.w / 2} cy={bounds.z + bounds.d / 2} r={bounds.w / 2 + 1.75} />
            <circle className="plan-body" cx={bounds.x + bounds.w / 2} cy={bounds.z + bounds.d / 2} r={bounds.w / 2} />
            <g className="plan-chairs">{chairs}</g>
          </>
        )
      case 'chair': {
        const reach = Math.max(1, px(11))
        return (
          <>
            <circle className="plan-hit" cx={bounds.x + 0.75} cy={bounds.z + 0.75} r={reach} />
            <g className="plan-body">{chairs}</g>
          </>
        )
      }
      case 'counter': {
        const counter = blueprint.counters.find((c) => c.id === ref.id)!
        return (
          <>
            <rect className="plan-queue" {...rectProps(queueRect(counter))} fill="url(#plan-queue)" />
            <polygon
              className="plan-body"
              points={counter.points.map(([x, z]) => `${counter.x + x},${counter.z + z}`).join(' ')}
            />
          </>
        )
      }
      case 'stage':
        return (
          <>
            <rect className="plan-steps" {...rectProps(stepsRect(stage!))} />
            <rect className="plan-body" {...rectProps(bounds)} />
            <g className="plan-chairs">
              {sofa.map((seat) => (
                <ChairMark key={seat.id} seat={seat} />
              ))}
            </g>
          </>
        )
      case 'pillar': {
        const round = blueprint.pillars.find((p) => p.id === ref.id)!.shape === 'round'
        const reach = Math.max(bounds.w / 2, px(11))
        return (
          <>
            <circle className="plan-hit" cx={bounds.x + bounds.w / 2} cy={bounds.z + bounds.d / 2} r={reach} />
            <rect className="plan-body" {...rectProps(bounds)} rx={round ? bounds.w / 2 : 0} />
          </>
        )
      }
    }
  }

  const label = (ref: ItemRef) => {
    if (ref.kind === 'chair' || ref.kind === 'pillar' || ref.kind === 'door') return null
    const b = itemBounds(blueprint, ref)!
    const name = itemName(blueprint, ref)
    // Food labels sit on the counter itself when it is long enough, else beside it.
    const vertical = b.d > b.w * 1.4 && ref.kind === 'counter'
    // The stage name sits near its top edge, clear of the sofa and chairs.
    const [cx, cz] = [b.x + b.w / 2, ref.kind === 'stage' ? b.z + px(10) : b.z + b.d / 2]
    return (
      <text
        key={ref.id}
        className="plan-label"
        x={cx}
        y={cz}
        fontSize={px(12)}
        strokeWidth={px(3.5)}
        transform={vertical ? `rotate(-90 ${cx} ${cz})` : undefined}
      >
        {name}
      </text>
    )
  }

  const items = listItems(blueprint)
  const bounds = selected && itemBounds(blueprint, selected)
  const outline = bounds && { x: bounds.x - px(4), z: bounds.z - px(4), w: bounds.w + px(8), d: bounds.d + px(8) }

  return (
    <svg
      ref={svg}
      className="plan"
      viewBox={`${-MARGIN} ${-MARGIN} ${width} ${height}`}
      role="group"
      aria-label={`Floor plan, ${hall.length} by ${hall.width} feet`}
      onPointerDown={() => select(null)}
      onPointerMove={follow}
      onPointerUp={finish}
      onPointerCancel={abort}
    >
      <defs>
        <pattern id="plan-foot" width={1} height={1} patternUnits="userSpaceOnUse">
          <path d="M1 0H0V1" className="plan-grid" strokeWidth={px(0.4)} />
        </pattern>
        <pattern id="plan-five" width={5} height={5} patternUnits="userSpaceOnUse">
          <path d="M5 0H0V5" className="plan-grid" strokeWidth={px(1)} />
        </pattern>
        <pattern id="plan-queue" width={1.6} height={1.6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={0.8} height={1.6} className="plan-stripe" />
        </pattern>
      </defs>

      <rect className="plan-floor" width={hall.length} height={hall.width} />
      {pixelsPerFoot > 5 && <rect width={hall.length} height={hall.width} fill="url(#plan-foot)" />}
      <rect width={hall.length} height={hall.width} fill="url(#plan-five)" />
      <rect className="plan-wall" width={hall.length} height={hall.width} strokeWidth={px(5)} />
      <text className="plan-size" x={hall.length / 2} y={-px(12)} fontSize={px(13)}>
        {hall.length} ft
      </text>
      <text
        className="plan-size"
        fontSize={px(13)}
        transform={`translate(${-px(12)} ${hall.width / 2}) rotate(-90)`}
      >
        {hall.width} ft
      </text>

      {items.map((ref) => (
        <g
          key={ref.id}
          className={`plan-item plan-${ref.kind}${issues.has(ref.id) ? ' has-issue' : ''}`}
          role="button"
          tabIndex={0}
          aria-label={itemName(blueprint, ref) + (issues.has(ref.id) ? `, problem: ${issues.get(ref.id)!.join('; ')}` : '')}
          aria-pressed={selected?.id === ref.id}
          strokeWidth={px(1.5)}
          onPointerDown={(event) => begin(event, ref)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              select(ref)
            }
          }}
        >
          {drawn(ref)}
        </g>
      ))}
      <g className="plan-labels">{items.map(label)}</g>

      {selected && outline && (
        <g className="plan-selection">
          <rect {...rectProps(outline)} strokeWidth={px(2)} strokeDasharray={`${px(6)} ${px(4)}`} />
          {canResize(selected) &&
            (selected.kind === 'door' ? endsOf(bounds!) : CORNERS).map((corner) => (
              <g
                key={corner.join()}
                className={corner[0] === corner[1] ? 'handle-nwse' : 'handle-nesw'}
                transform={`translate(${outline.x + corner[0] * outline.w} ${outline.z + corner[1] * outline.d})`}
                data-corner={corner.join('')}
                onPointerDown={(event) => begin(event, selected, corner)}
              >
                <circle className="plan-hit" r={px(16)} />
                <circle className="plan-handle" r={px(6)} strokeWidth={px(2)} />
              </g>
            ))}
        </g>
      )}
    </svg>
  )
}
