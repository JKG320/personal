// Arrow navigation turns the card in place. Swap projects while the face is edge-on.
export const PROJECT_SPIN_SECONDS = 0.9;
let state = {active: false, angle: 0};
let frame = 0;
const wake = () => window.dispatchEvent(new Event('project:motion'));
export const getProjectSpin = () => state;
export function cancelProjectSpin() {
  cancelAnimationFrame(frame); frame = 0;
  state = {active: false, angle: 0}; wake();
}
export function startProjectSpin(direction, swap) {
  if (state.active) return false;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {swap(); return true;}
  const start = performance.now(), sign = direction < 0 ? -1 : 1;
  let swapped = false;
  state = {active: true, angle: 0}; wake();
  function tick(now) {
    const p = Math.max(0, Math.min(1, (now - start) / (PROJECT_SPIN_SECONDS * 1000)));
    const turn = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    state = {active: p < 1, angle: p === 1 ? 0 : sign * Math.PI * 2 * turn};
    if (!swapped && turn >= 0.75) {
      state.angle = sign * Math.PI * 1.5;
      swapped = true; swap();
    }
    wake();
    frame = p < 1 ? requestAnimationFrame(tick) : 0;
  }
  frame = requestAnimationFrame(tick);
  return true;
}
