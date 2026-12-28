import { useEffect, useMemo, useRef, useState } from 'react'
import { addItem, type NewItem } from '../blueprint/edit'
import type { Blueprint } from '../blueprint/types'
import { itemBounds } from '../blueprint/items'
import { parseBlueprint } from '../blueprint/validate'
import { findIssues } from '../geometry/collision'
import { layoutSeating } from '../geometry/seating'
import { useLayoutStore } from '../store/layoutStore'
import { usePlannerStore } from '../store/plannerStore'
import { runShortcut } from './actions'
import { HallSettings, ItemSettings } from './Inspector'
import { PlanView } from './PlanView'
import { Planner } from './Planner'

const PALETTE: [NewItem, string][] = [
  ['rows', 'Seating rows'],
  ['dining', 'Dining rows'],
  ['tables', 'Table group'],
  ['table', 'Table'],
  ['chair', 'Chair'],
  ['food', 'Food section'],
  ['stage', 'Stage'],
  ['pillar', 'Pillar'],
  ['door', 'Door'],
]

/** Top-down editor for the whole layout. */
export function Arrange() {
  const { blueprint, selected, past, future, commit, select, undo, redo } = useLayoutStore()
  const planning = usePlannerStore((s) => s.open)
  const issues = useMemo(() => findIssues(blueprint), [blueprint])
  const { seats } = useMemo(() => layoutSeating(blueprint), [blueprint])
  const guests = seats.filter((s) => !s.onStage).length
  const say = (text: string, failed = false) =>
    setNote({ text, failed, about: useLayoutStore.getState().blueprint })
  const served = blueprint.zones.reduce((sum, zone) => {
    if (zone.type !== 'dining') return sum
    return sum + seats.filter((s) => s.owner.startsWith(`${zone.id}-t`)).length * zone.sittings
  }, 0)
  const sittings = blueprint.zones.some((z) => z.type === 'dining' && z.sittings > 1)
  const filePicker = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState<{ text: string; failed?: boolean; about: Blueprint } | null>(null)
  // A message goes away with the next change to the layout.
  const message = note?.about === blueprint ? note : null

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest('input, select, textarea')) return
      if (runShortcut(event)) event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const save = () => {
    const { length, width } = blueprint.hall
    const name = `hall-${length}x${width}.json`
    const url = URL.createObjectURL(new Blob([JSON.stringify(blueprint, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    say(`Saved ${name}`)
  }

  const load = async (file: File) => {
    try {
      commit(parseBlueprint(JSON.parse(await file.text())))
      select(null)
      say(`Loaded ${file.name}`)
    } catch (error) {
      const text = error instanceof SyntaxError ? 'That file is not valid JSON.' : (error as Error).message
      say(`${text} Your layout is unchanged.`, true)
    }
  }

  const add = (type: NewItem) => {
    const added = addItem(blueprint, type)
    commit(added.bp)
    select(added.ref)
  }

  return (
    <main className="arrange">
      <div className="arrange-bar">
        <div className="button-row">
          <button type="button" disabled={!past.length} onClick={undo}>
            Undo
          </button>
          <button type="button" disabled={!future.length} onClick={redo}>
            Redo
          </button>
          <button type="button" onClick={save}>
            Save
          </button>
          <button type="button" onClick={() => filePicker.current!.click()}>
            Load
          </button>
          <input
            ref={filePicker}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              // Cleared so the same file can be loaded twice in a row.
              event.target.value = ''
              if (file) void load(file)
            }}
          />
        </div>
        <p className={message?.failed ? 'message failed' : 'message'} role="status">
          {message?.text}
        </p>
        <p className="totals">
          <strong>{guests}</strong> guest seats
          {sittings && <span className="totals-served">{served} served in Dining rows</span>}
          {issues.size > 0 && <span className="totals-issues">{issues.size} to fix</span>}
        </p>
      </div>
      <div className="palette" role="group" aria-label="Add to the hall">
        {PALETTE.map(([type, name]) => (
          <button key={type} type="button" disabled={type === 'stage' && Boolean(blueprint.stage)} onClick={() => add(type)}>
            <span aria-hidden="true">+</span> {name}
          </button>
        ))}
      </div>
      <PlanView issues={issues} />
      <aside className="inspector">
        {selected && itemBounds(blueprint, selected) ? (
          <ItemSettings item={selected} issues={issues.get(selected.id) ?? []} />
        ) : planning ? (
          <Planner onApplied={(title) => say(`Applied ${title}. Keep editing, or press Undo.`)} />
        ) : (
          <HallSettings issues={issues} />
        )}
      </aside>
    </main>
  )
}
