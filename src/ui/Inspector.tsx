import {
  blankHall,
  canRotate,
  patchItem,
  reshapeCounter,
  resizeHall,
  resizeItem,
  rotateItem,
  shiftItem,
  sizeLimits,
} from '../blueprint/edit'
import { itemBounds, itemName, listItems, type ItemRef } from '../blueprint/items'
import type { Counter, Facing } from '../blueprint/types'
import { HALL_LIMITS } from '../blueprint/validate'
import { useLayoutStore, weddingSample } from '../store/layoutStore'
import { deleteSelected, duplicateSelected } from './actions'
import { FieldGrid, NumberField, SelectField } from './fields'

const SIDES: [Facing, string][] = [['-z', 'Top'], ['+z', 'Bottom'], ['-x', 'Left'], ['+x', 'Right']]

/** Room size, starting points and the list of problems. */
export function HallSettings({ issues }: { issues: Map<string, string[]> }) {
  const { blueprint, commit, select } = useLayoutStore()
  const { hall } = blueprint
  const { minSide, maxSide, minHeight, maxHeight } = HALL_LIMITS
  const resize = (patch: Partial<typeof hall>) => commit(resizeHall(blueprint, { ...hall, ...patch }))
  const flagged = listItems(blueprint).filter((ref) => issues.has(ref.id))

  return (
    <>
      <section>
        <h2>Hall</h2>
        <FieldGrid>
          <NumberField label="Length" value={hall.length} min={minSide} max={maxSide} onCommit={(length) => resize({ length })} />
          <NumberField label="Width" value={hall.width} min={minSide} max={maxSide} onCommit={(width) => resize({ width })} />
          <NumberField label="Height" value={hall.height} min={minHeight} max={maxHeight} onCommit={(height) => resize({ height })} />
        </FieldGrid>
      </section>
      <section>
        <h2>Start from</h2>
        <div className="button-row">
          <button type="button" onClick={() => commit(blankHall(hall))}>
            Blank hall
          </button>
          <button type="button" onClick={() => commit(weddingSample())}>
            Wedding, 120 × 60
          </button>
        </div>
        <p className="note">Blank keeps the size above. Undo brings the old layout back.</p>
      </section>
      <section>
        <h2>{flagged.length ? `To fix (${flagged.length})` : 'Checks'}</h2>
        {flagged.length === 0 && <p className="note">Nothing overlaps, exits are clear, and every food section has queue space.</p>}
        <ul className="issues">
          {flagged.map((ref) => (
            <li key={ref.id}>
              <button type="button" onClick={() => select(ref)}>
                <strong>{itemName(blueprint, ref)}</strong>
                {issues.get(ref.id)!.map((text) => (
                  <span key={text}>{text}</span>
                ))}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

/** Position, size and options of the selected item. */
export function ItemSettings({ item, issues }: { item: ItemRef; issues: string[] }) {
  const { blueprint, commit, select } = useLayoutStore()
  const bounds = itemBounds(blueprint, item)
  if (!bounds) return null
  const { minW, minD, max } = sizeLimits(blueprint, item)
  const { hall } = blueprint
  const move = (dx: number, dz: number) => commit(shiftItem(blueprint, item, dx, dz))

  return (
    <>
      <section>
        <div className="item-title">
          <h2>{itemName(blueprint, item)}</h2>
          <button type="button" className="quiet" onClick={() => select(null)}>
            Done
          </button>
        </div>
        {issues.length > 0 && (
          <ul className="item-issues">
            {issues.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        )}
        <div className="button-row">
          <button type="button" disabled={!canRotate(blueprint, item)} onClick={() => commit(rotateItem(blueprint, item))}>
            Rotate
          </button>
          <button
            type="button"
            disabled={item.kind === 'stage'}
            title={item.kind === 'stage' ? 'A hall has one stage' : undefined}
            onClick={() => duplicateSelected()}
          >
            Duplicate
          </button>
          <button type="button" className="danger" onClick={() => deleteSelected()}>
            Delete
          </button>
        </div>
      </section>
      <section>
        <FieldGrid>
          <NumberField label="From left wall" value={bounds.x} min={0} max={hall.length} onCommit={(x) => move(x - bounds.x, 0)} />
          <NumberField label="From top wall" value={bounds.z} min={0} max={hall.width} onCommit={(z) => move(0, z - bounds.z)} />
          {item.kind === 'table' ? (
            <NumberField
              label="Across"
              value={bounds.w}
              min={minW}
              max={max}
              onCommit={(size) => {
                const grow = (size - bounds.w) / 2
                commit(resizeItem(blueprint, item, { x: bounds.x - grow, z: bounds.z - grow, w: size, d: size }))
              }}
            />
          ) : (
            item.kind !== 'chair' && (
              <>
                <NumberField label="Size across" value={bounds.w} min={minW} max={max} onCommit={(w) => commit(resizeItem(blueprint, item, { ...bounds, w }))} />
                <NumberField label="Size down" value={bounds.d} min={minD} max={max} onCommit={(d) => commit(resizeItem(blueprint, item, { ...bounds, d }))} />
              </>
            )
          )}
          <ItemOptions item={item} />
        </FieldGrid>
      </section>
    </>
  )
}

function ItemOptions({ item }: { item: ItemRef }) {
  const { blueprint, commit } = useLayoutStore()
  const patch = (change: object) => commit(patchItem(blueprint, item, change))
  switch (item.kind) {
    case 'zone': {
      const zone = blueprint.zones.find((z) => z.id === item.id)!
      if (zone.type === 'banquet') {
        return (
          <>
            <SelectField
              label="Chairs per table"
              value={String(zone.chairsPerTable)}
              options={[['6', '6'], ['8', '8'], ['10', '10']]}
              onChange={(n) => patch({ chairsPerTable: Number(n) })}
            />
            <NumberField label="Table spacing" value={zone.tablePitch} min={8} max={20} onCommit={(tablePitch) => patch({ tablePitch })} />
          </>
        )
      }
      return (
        <>
          <NumberField label="Center aisle" value={zone.centerAisle} min={0} max={20} step={0.5} onCommit={(centerAisle) => patch({ centerAisle })} />
          <NumberField label="Row spacing" value={zone.rowPitch} min={2.5} max={6} step={0.5} onCommit={(rowPitch) => patch({ rowPitch })} />
        </>
      )
    }
    case 'table': {
      const table = blueprint.tables.find((t) => t.id === item.id)!
      return <NumberField label="Chairs" unit="" value={table.chairs} min={0} max={12} onCommit={(n) => patch({ chairs: Math.round(n) })} />
    }
    case 'stage':
      return <NumberField label="Height" value={blueprint.stage!.height} min={1} max={6} step={0.5} onCommit={(height) => patch({ height })} />
    case 'counter':
      return <CounterOptions key={item.id} item={item} counter={blueprint.counters.find((c) => c.id === item.id)!} />
    default:
      return null
  }
}

function CounterOptions({ item, counter }: { item: ItemRef; counter: Counter }) {
  const { blueprint, commit } = useLayoutStore()
  const patch = (change: Partial<Counter>) => commit(patchItem(blueprint, item, change))
  return (
    <>
      <label className="field wide">
        <span>Name</span>
        <input
          key={counter.name}
          defaultValue={counter.name ?? ''}
          maxLength={40}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
          onBlur={(event) => {
            const name = event.target.value.trim()
            if (name !== (counter.name ?? '')) patch({ name })
          }}
        />
      </label>
      <SelectField
        label="Shape"
        value={counter.shape}
        options={[['rect', 'Straight'], ['L', 'L shape'], ['U', 'U shape']]}
        onChange={(shape) => commit(reshapeCounter(blueprint, item, shape))}
      />
      <SelectField label="Queue side" value={counter.queueSide} options={SIDES} onChange={(queueSide) => patch({ queueSide })} />
      <NumberField label="Queue space" value={counter.queueDepth} min={0} max={20} onCommit={(queueDepth) => patch({ queueDepth })} />
    </>
  )
}
