import { useMemo } from 'react'
import { bestSeat, hiddenStageShare, layoutSeating, turnToStage } from '../geometry/seating'
import { useLayoutStore } from '../store/layoutStore'
import { useViewStore } from '../store/viewStore'

function sightline(hidden: number) {
  if (hidden === 0) return 'Clear view of the stage'
  return `A pillar hides ${Math.max(1, Math.round(hidden * 100))}% of the stage`
}

/** Top bar: Hall / Seat / Arrange, with a line of help beside it so nothing covers the hall. */
export function ViewSwitcher() {
  const { camera, seat, sitIn, showHall, arrange, resetHall } = useViewStore()
  const blueprint = useLayoutStore((state) => state.blueprint)
  const { stage, pillars } = blueprint
  const start = useMemo(() => {
    const { seats, sofa } = layoutSeating(blueprint)
    return bestSeat(seats, blueprint) ?? sofa[0]
  }, [blueprint])
  const next = seat ?? start

  return (
    <header className="topbar">
      <div className="views" role="group" aria-label="View">
        <button type="button" aria-pressed={camera === 'hall'} onClick={showHall}>
          Hall
        </button>
        <button type="button" aria-pressed={camera === 'seat'} disabled={!next} onClick={() => next && sitIn(next)}>
          Seat
        </button>
        <button type="button" aria-pressed={camera === 'arrange'} onClick={arrange}>
          Arrange
        </button>
      </div>
      <p className="status" aria-live="polite">
        {camera === 'hall' && (
          <>
            {next ? `Tap a chair${stage ? ' or the stage sofa' : ''} to see the view from it.` : 'Open Arrange to furnish the hall.'}{' '}
            <span className="for-mouse">Drag to turn, right-drag or arrow keys to move, scroll to zoom.</span>
            <span className="for-touch">Two fingers move and zoom.</span>
          </>
        )}
        {camera === 'arrange' && 'Drag to move, pull a corner to resize'}
        {camera === 'seat' && seat && (
          <>
            <strong>{seat.label}</strong>{' '}
            {seat.onStage
              ? 'Looking out over the guests'
              : stage && sightline(hiddenStageShare(seat, stage, pillars))}
            {!seat.onStage && stage && turnToStage(seat, stage) > 45 && `, turned ${Math.round(turnToStage(seat, stage) / 5) * 5}° to the side`}
          </>
        )}
      </p>
      {camera === 'hall' && (
        <button type="button" className="reset" onClick={resetHall}>
          Reset view
        </button>
      )}
    </header>
  )
}
