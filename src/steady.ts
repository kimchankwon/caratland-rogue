/**
 * Stops iOS Safari's double-tap zoom. Safari ignores `user-scalable=no`, and `touch-action` stops its pinch but not this:
 * two quick taps on the stick zoomed the whole game, and after that every drag moved the page.
 *
 * Don't add a cancelling `touchend` or `gesturestart` listener for this: with one on the page, Safari drops every other
 * tap when they come fast.
 */
export function holdPageStill(controls: HTMLElement, menus: HTMLElement) {
  // The stick and buttons listen to pointer events, which still arrive.
  controls.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
  // Menus have to scroll and take clicks. Safari doesn't double-tap zoom on anything clickable, so an empty listener is enough.
  menus.addEventListener('click', () => undefined);
}
