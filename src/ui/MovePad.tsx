import type { PointerEvent } from 'react'
import { movement, type Direction } from '../camera/movement'

const ARROWS: [Direction, string, number][] = [
  ['forward', 'Move forward', 0],
  ['left', 'Move left', -90],
  ['right', 'Move right', 90],
  ['back', 'Move back', 180],
]

/** Arrows for moving around the hall on a touch screen. Hold to keep moving. */
export function MovePad() {
  return (
    <div className="move-pad" role="group" aria-label="Move around the hall">
      {ARROWS.map(([direction, label, turn]) => {
        const release = () => movement.release(direction)
        return (
          <button
            key={direction}
            type="button"
            className={`move-${direction}`}
            aria-label={label}
            onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
              event.currentTarget.setPointerCapture(event.pointerId)
              movement.press(direction)
            }}
            onPointerUp={release}
            onPointerCancel={release}
            onContextMenu={(event) => event.preventDefault()}
            onClick={(event) => {
              // A click without a pointer comes from a keyboard or screen reader.
              if (event.detail > 0) return
              movement.press(direction)
              release()
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" style={{ rotate: `${turn}deg` }}>
              <path d="M5 15l7-7 7 7" />
            </svg>
          </button>
        )
      })}
    </div>
  )
}
