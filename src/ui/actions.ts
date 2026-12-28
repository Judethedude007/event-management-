import { canRotate, deleteItem, duplicateItem, rotateItem, shiftItem } from '../blueprint/edit'
import { useLayoutStore } from '../store/layoutStore'

export function duplicateSelected() {
  const { blueprint, selected, commit, select } = useLayoutStore.getState()
  if (!selected) return
  const copy = duplicateItem(blueprint, selected)
  commit(copy.bp)
  select(copy.ref)
}

export function deleteSelected() {
  const { blueprint, selected, commit, select } = useLayoutStore.getState()
  if (!selected) return
  commit(deleteItem(blueprint, selected))
  select(null)
}

/** Keyboard shortcuts for the selected item. Returns true when the key was used. */
export function runShortcut(event: KeyboardEvent): boolean {
  const { blueprint, selected, commit, undo, redo } = useLayoutStore.getState()
  const key = event.key.toLowerCase()
  if (event.ctrlKey || event.metaKey) {
    if (key === 'z') (event.shiftKey ? redo : undo)()
    else if (key === 'y') redo()
    else if (key === 'd' && selected) duplicateSelected()
    else return false
    return true
  }
  if (!selected) return false
  const nudge = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key]
  if (nudge) commit(shiftItem(blueprint, selected, nudge[0], nudge[1]))
  else if (key === 'delete' || key === 'backspace') deleteSelected()
  else if (key === 'r' && canRotate(blueprint, selected)) commit(rotateItem(blueprint, selected))
  else return false
  return true
}
