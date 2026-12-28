import { HallScene } from './scene/HallScene'
import { useLayoutStore } from './store/layoutStore'
import { useViewStore } from './store/viewStore'
import { Arrange } from './ui/Arrange'
import { MovePad } from './ui/MovePad'
import { ViewSwitcher } from './ui/ViewSwitcher'

export default function App() {
  const shown = useLayoutStore((state) => state.shown)
  const camera = useViewStore((state) => state.camera)
  const arranging = camera === 'arrange'
  return (
    <div className="app">
      <ViewSwitcher />
      <div className="viewport">
        {/* Kept alive under the plan, so coming back does not reload the 3D scene. */}
        <div className="scene" aria-hidden={arranging}>
          <HallScene blueprint={shown} />
        </div>
        {camera === 'hall' && <MovePad />}
        {arranging && <Arrange />}
      </div>
    </div>
  )
}
