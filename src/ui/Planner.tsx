import { useEffect, useMemo, useRef, useState } from 'react'
import { exitClearanceRect } from '../geometry/footprints'
import { counterRects } from '../geometry/collision'
import { layoutSeating } from '../geometry/seating'
import { platformRect } from '../geometry/stage'
import type { Blueprint, Rect } from '../blueprint/types'
import type { Plan, PlanResult } from '../planner/plan'
import { EVENT_NAMES, PLAN_LIMITS, readRequest, STYLE_NAMES, usesSittings } from '../planner/request'
import { useLayoutStore } from '../store/layoutStore'
import { usePlannerStore } from '../store/plannerStore'
import { FieldGrid, NumberField, SelectField, Served, SittingsField } from './fields'

const many = (n: number) => n.toLocaleString('en-US')
const EXAMPLE = '600 guests, wedding, dining rows, 2 sittings'

/** Suggests whole layouts from a guest count, using the rules in src/planner. */
export function Planner({ onApplied }: { onApplied: (title: string) => void }) {
  const { request, result, working, change, suggest, setOpen } = usePlannerStore()
  const { blueprint, commit, select } = useLayoutStore()
  // Suggestions belong to one hall. After any other edit, applying one would undo that edit.
  const current = result && (blueprint === result.base || result.plans.some((p) => p.blueprint === blueprint))

  const answers = useRef<HTMLDivElement>(null)
  const shownResult = useRef(result)
  useEffect(() => {
    // Bring new suggestions into view, but not old ones when the panel opens again.
    if (result && result !== shownResult.current) answers.current!.scrollIntoView({ block: 'start' })
    shownResult.current = result
  }, [result])

  const apply = (plan: Plan) => {
    commit(plan.blueprint)
    select(null)
    onApplied(plan.title)
  }

  return (
    <>
      <section>
        <div className="item-title">
          <h2>Plan from guest count</h2>
          <button type="button" className="quiet" onClick={() => setOpen(false)}>
            Close
          </button>
        </div>
        <Sentence />
        <FieldGrid>
          <NumberField label="Guests" unit="" value={request.guests} min={1} max={PLAN_LIMITS.guests} step={10} onCommit={(n) => change({ guests: Math.round(n) })} />
          <NumberField label="Food sections" unit="" value={request.food} min={0} max={PLAN_LIMITS.food} onCommit={(n) => change({ food: Math.round(n) })} />
          <SelectField label="Event" value={request.event} options={EVENT_NAMES} onChange={(event) => change({ event })} />
          <SelectField label="Seating" value={request.style} options={STYLE_NAMES} onChange={(style) => change({ style })} />
          {usesSittings(request.style) && (
            <SittingsField value={request.sittings} onCommit={(sittings) => change({ sittings })} />
          )}
          <button type="button" className="primary" disabled={working} onClick={suggest}>
            {working ? 'Working…' : 'Suggest layouts'}
          </button>
        </FieldGrid>
        <p className="note">
          Applying a layout replaces the seating and food. The hall, doors, pillars, stage and other counters stay. Undo brings the old
          layout back.
        </p>
      </section>
      <div role="status" ref={answers}>
        {result && !current && (
          <section>
            <p className="note">The layout has changed since these were suggested. Press Suggest layouts again.</p>
          </section>
        )}
        {result && current && <Suggestions result={result} applied={blueprint} onApply={apply} />}
      </div>
      <section>
        <p className="note">These are planning estimates, not fire or building code approval.</p>
      </section>
    </>
  )
}

/** Fills the form from a typed sentence. */
function Sentence() {
  const change = usePlannerStore((s) => s.change)
  const [text, setText] = useState('')
  const [missed, setMissed] = useState(false)
  const fill = () => {
    const found = readRequest(text)
    setMissed(Object.keys(found).length === 0)
    if (Object.keys(found).length) change(found)
  }
  return (
    <div className="sentence">
      <label className="field">
        <span>Describe the event</span>
        <input
          value={text}
          placeholder={EXAMPLE}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && text.trim() && fill()}
        />
      </label>
      <button type="button" disabled={!text.trim()} onClick={fill}>
        Fill in
      </button>
      {missed && <p className="note failed">Nothing recognised. Try “{EXAMPLE}”.</p>}
    </div>
  )
}

interface SuggestionsProps {
  result: PlanResult
  applied: Blueprint
  onApply: (plan: Plan) => void
}

function Suggestions({ result, applied, onApply }: SuggestionsProps) {
  const { request, plans, maximum, advice } = result
  const name = STYLE_NAMES.find(([id]) => id === request.style)![1].toLowerCase()
  const style = request.style === 'mixed' ? 'mixed seating' : name
  const over = usesSittings(request.style) && request.sittings > 1 ? ` over ${request.sittings} sittings` : ''
  return (
    <>
      {maximum < request.guests && (
        <section className="no-fit">
          <h2>{many(request.guests)} guests do not fit</h2>
          <p>
            {maximum > 0
              ? `The most this hall takes with ${style}${over} and this food is ${many(maximum)}.`
              : `There is no room for ${style} here. Check that the stage faces the open part of the hall, or use fewer food sections.`}
          </p>
          {advice.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </section>
      )}
      {plans.map((plan) => (
        <section key={plan.title} className="suggestion">
          <div className="item-title">
            <h2>{plan.title}</h2>
            <span className={plan.fits ? 'fits' : 'short'}>
              {plan.fits ? `Fits ${many(request.guests)}` : `${many(request.guests - plan.holds)} short`}
            </span>
          </div>
          <Thumbnail blueprint={plan.blueprint} />
          <p className="seat-count">
            {request.style === 'dining' ? (
              <Served seats={plan.seats} sittings={request.sittings} />
            ) : (
              <>
                <strong>{many(plan.seats)}</strong> seats
              </>
            )}
          </p>
          <ul className="facts">
            {plan.facts.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          {plan.warnings.length > 0 && (
            <ul className="item-issues" aria-label="Warnings">
              {plan.warnings.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
          <button type="button" className="primary" disabled={applied === plan.blueprint} onClick={() => onApply(plan)}>
            {applied === plan.blueprint ? 'Applied' : `Apply ${plan.title}`}
          </button>
        </section>
      ))}
    </>
  )
}

/** Small plan of a suggestion, with a dot for every seat. */
function Thumbnail({ blueprint }: { blueprint: Blueprint }) {
  const { hall, stage, exits, pillars, counters } = blueprint
  const dots = useMemo(
    () => layoutSeating(blueprint).seats.filter((s) => !s.onStage).map((s) => `M${s.x.toFixed(1)} ${s.z.toFixed(1)}h0`).join(''),
    [blueprint],
  )
  const box = ({ x, z, w, d }: Rect, className: string, key?: string) => (
    <rect key={key} className={className} x={x} y={z} width={w} height={d} />
  )
  return (
    <svg className="thumbnail" viewBox={`-1 -1 ${hall.length + 2} ${hall.width + 2}`} aria-hidden="true">
      <rect className="plan-floor" width={hall.length} height={hall.width} />
      {exits.map((e) => box(exitClearanceRect(e, hall), 'thumb-door', e.id))}
      {stage && box(platformRect(stage), 'thumb-stage')}
      {counters.flatMap((c) => counterRects(c).map((r, i) => box(r, 'thumb-food', `${c.id}${i}`)))}
      <path className="thumb-seats" d={dots} />
      {pillars.map((p) => (
        <circle key={p.id} className="thumb-pillar" cx={p.x} cy={p.z} r={1.2} />
      ))}
    </svg>
  )
}
