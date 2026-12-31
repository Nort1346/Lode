// Pins a leaving grid card at its measured position before Vue's
// TransitionGroup reflows the grid. Without this, `position: absolute` on
// a grid child auto-places it (wrong cell, shrink-to-fit width) and the
// survivors get no FLIP delta until the leave finishes - the "empty gap,
// then jump" bug. Pinning takes the card out of flow in the same patch, so
// survivors glide into the freed cell while the pinned card fades in place.
export function useGridLeavePin() {
  function onBeforeLeave(el: Element) {
    if (!(el instanceof HTMLElement)) return
    const container = el.parentElement
    if (container === null) return
    const rect = el.getBoundingClientRect()
    const parentRect = container.getBoundingClientRect()
    el.style.position = 'absolute'
    el.style.width = `${rect.width}px`
    el.style.height = `${rect.height}px`
    el.style.left = `${rect.left - parentRect.left}px`
    el.style.top = `${rect.top - parentRect.top}px`
    el.style.margin = '0'
    el.style.zIndex = '1'
  }

  return { onBeforeLeave }
}
