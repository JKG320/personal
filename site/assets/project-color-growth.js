import { controls } from './twombly-controls.js';
import {getProjectSpin} from './project-spin.js';

const tuning = controls('Color Growth', {
  Motion: {
    'Scroll resistance': [2, 1, 100, 1],
    'Return threshold (pixels)': [8, 4, 80, 1],
    'Section transition (seconds)': [0.65, 0.3, 1.2, 0.05],
    'Color growth lead-in (seconds)': [0.35, 0, 0.8, 0.05],
    'Color hold before scroll (seconds)': [0.5, 0, 1.5, 0.05],
    'Forward transition (seconds)': [0.85, 0.4, 1.4, 0.05],
    'Content tint hold (seconds)': [2.5, 0, 10, 0.1],
    'Content tint fade (seconds)': [2, 0.2, 6, 0.1],
  },
  Bloom: {'Height': [0.9, 0.3, 1.8, 0.01], 'Width': [1, 0.5, 1.8, 0.01], 'Strength': [1, 0, 1, 0.01], 'Soft edge': [45, 15, 80, 1]},
  'Mobile shape': {'Width multiplier': [1.65, 1, 2.5, 0.05], 'Height multiplier': [0.65, 0.3, 1, 0.05]},
  Colors: {'Core': '#b494c8', 'Warm center': '#e99c96', 'Outer halo': '#e5c8f0'},
});
let bloomState = {progress: 0, ...tuning.get()};
const listeners = new Set();
export const getColorBloom = () => bloomState;
export const subscribeColorBloom = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const clamp = value => Math.max(0, Math.min(1, value));

export function mountColorGrowth(root, story) {
  if (!story) return () => {};
  const originalOverflow = root.style.overflowY;
  let frame = 0, transition = null, intent = 0, lastInput = -Infinity;
  let blockedUntil = 0, freshGestureRequired = false, touchUsed = false, lastTouch = 0;
  let inContent = root.scrollTop >= story.offsetTop - 1;
  let tintTimer = 0, tintScheduled = false, lastBloom = '';
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function publish(progress) {
    const {Bloom, Colors, Motion, 'Mobile shape': mobileShape} = tuning.get();
    const mobile = root.clientWidth <= 700;
    const shapedBloom = {...Bloom,
      Width: Bloom.Width * (mobile ? mobileShape['Width multiplier'] : 1),
      Height: Bloom.Height * (mobile ? mobileShape['Height multiplier'] : 1)};
    const fade = clamp((root.scrollTop / Math.max(1, story.offsetTop) - 0.08) / 0.84);
    const strength = Bloom.Strength * (1 - fade * fade * (3 - 2 * fade));
    const signature = JSON.stringify([progress, strength, shapedBloom, Colors]);
    // Native article scrolling must not redraw the offscreen Three.js scene.
    if (signature === lastBloom) return;
    lastBloom = signature;
    bloomState = {progress, Bloom: {...shapedBloom, Strength: strength}, Colors};
    root.style.setProperty('--story-bloom', Colors['Outer halo']);
    root.style.setProperty('--story-tint-duration', (reduced() ? 0 : Motion['Content tint fade (seconds)']) + 's');
    for (const fn of listeners) fn();
  }
  function resetTint() {
    clearTimeout(tintTimer); tintScheduled = false;
    root.classList.remove('is-story-tint-faded');
  }
  function fadeTint() {
    if (tintScheduled) return;
    tintScheduled = true;
    tintTimer = setTimeout(() => root.classList.add('is-story-tint-faded'), tuning.get().Motion['Content tint hold (seconds)'] * 1000);
  }
  function finish(destination, forward) {
    root.scrollTop = destination;
    inContent = forward; transition = null;
    delete root.dataset.sectionTransition;
    root.style.overflowY = originalOverflow;
    intent = 0; blockedUntil = performance.now() + 160;
    freshGestureRequired = true;
    publish(0);
    if (forward) fadeTint();
  }
  function tick(now) {
    frame = 0;
    if (!transition) return;
    const {from, to, start, duration, forward, lead, hold} = transition;
    const elapsed = now - start;
    const p = clamp((elapsed - lead - hold) / duration);
    // Short cubic easing: prompt acceleration, soft arrival, no spring overshoot.
    const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    root.scrollTop = from + (to - from) * eased;
    const growth = lead > 0 ? clamp(elapsed / lead) : 1;
    publish(forward ? growth * growth * (3 - 2 * growth) : 0);
    if (p === 1) finish(to, forward);
    else frame = requestAnimationFrame(tick);
  }
  function goTo(forward) {
    // Once committed, one animation owns the scroll position. Momentum cannot restart it.
    if (transition) return;
    intent = 0;
    const to = forward ? story.offsetTop : 0;
    if (forward) resetTint();
    publish(0);
    if (reduced()) { finish(to, forward); return; }
    const distance = Math.abs(to - root.scrollTop) / Math.max(1, root.clientHeight);
    const motion = tuning.get().Motion;
    transition = {from: root.scrollTop, to, forward, start: performance.now(),
      lead: forward ? motion['Color growth lead-in (seconds)'] * 1000 : 0,
      hold: forward ? motion['Color hold before scroll (seconds)'] * 1000 : 0,
      duration: Math.min(900, motion[forward ? 'Forward transition (seconds)' : 'Section transition (seconds)'] * 1000 * Math.max(1, Math.sqrt(distance)))};
    root.dataset.sectionTransition = forward ? 'forward' : 'return-landing';
    root.style.overflowY = 'hidden';
    frame = requestAnimationFrame(tick);
  }
  function stopAtContentTop() {
    root.scrollTop = story.offsetTop;
    inContent = true; intent = 0; freshGestureRequired = true; touchUsed = true;
    // A brief break distinguishes the next gesture from the article's momentum.
    blockedUntil = performance.now() + 100;
    publish(0);
  }
  function input(delta, source = 'wheel') {
    if (getProjectSpin().active) return true;
    const now = performance.now(), gap = now - lastInput;
    lastInput = now;
    if (transition) return true;
    const top = story.offsetTop;
    if (inContent && root.scrollTop < top - 1) { stopAtContentTop(); return true; }
    if (root.scrollTop > top + 1) {
      if (delta < 0 && root.scrollTop + delta <= top) { stopAtContentTop(); return true; }
      intent = 0;
      return false; // The browser owns all scrolling within the article.
    }
    const atContent = root.scrollTop >= top - 1;
    if (atContent && delta >= 0) { intent = 0; freshGestureRequired = false; return false; }
    if (!atContent && delta <= 0) { intent = 0; return true; }
    if (source === 'touch' && touchUsed) return true;
    if (now < blockedUntil) return true;
    if (freshGestureRequired) {
      if (source === 'wheel' && gap < 100) return true;
      freshGestureRequired = false;
    }
    if (gap > 200) intent = 0;
    intent += Math.abs(delta);
    const threshold = tuning.get().Motion[atContent ? 'Return threshold (pixels)' : 'Scroll resistance'];
    if (intent >= threshold || source === 'key') {
      if (source === 'touch') touchUsed = true;
      goTo(!atContent);
    }
    return true;
  }
  const ignore = el => el.closest('input,textarea,select,dialog,.track-kit,[contenteditable="true"]');
  function wheel(event) {
    if (event.ctrlKey || ignore(event.target)) return;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? root.clientHeight : 1;
    if (input(event.deltaY * unit)) event.preventDefault();
  }
  function touchstart(event) {
    touchUsed = !!transition;
    lastTouch = event.touches[0]?.clientY ?? 0;
    if (!transition && performance.now() >= blockedUntil) freshGestureRequired = false;
  }
  function touchmove(event) {
    if (ignore(event.target) || event.touches.length !== 1) return;
    const y = event.touches[0].clientY, delta = lastTouch - y;
    lastTouch = y;
    if (input(delta, 'touch')) event.preventDefault();
  }
  function key(event) {
    if (ignore(event.target)) return;
    if (event.repeat && (transition || freshGestureRequired)) { event.preventDefault(); return; }
    const deltas = {ArrowDown: 95, ArrowUp: -95, PageDown: 400, PageUp: -400, Home: -1000000, ' ': event.shiftKey ? -300 : 300};
    if (event.key in deltas && input(deltas[event.key], 'key')) event.preventDefault();
  }
  const go = event => {if (!getProjectSpin().active) goTo(event.detail !== 0);};
  function onScroll() {
    if (transition) return;
    if (inContent && root.scrollTop < story.offsetTop - 1) { stopAtContentTop(); return; }
    if (root.scrollTop >= story.offsetTop - 1) { inContent = true; fadeTint(); }
  }
  root.classList.add('has-color-growth'); root.dataset.bottomTransition = 'true';
  root.addEventListener('wheel', wheel, {passive: false});
  root.addEventListener('touchstart', touchstart, {passive: true});
  root.addEventListener('touchmove', touchmove, {passive: false});
  root.addEventListener('keydown', key);
  root.addEventListener('project:growth-go', go);
  root.addEventListener('scroll', onScroll, {passive: true});
  const unsubscribe = tuning.subscribe(() => { lastBloom = ''; publish(0); });
  publish(0);
  return () => {
    cancelAnimationFrame(frame); resetTint(); unsubscribe();
    root.style.overflowY = originalOverflow;
    bloomState = {progress: 0, ...tuning.get()}; for (const fn of listeners) fn();
    root.classList.remove('has-color-growth');
    delete root.dataset.bottomTransition; delete root.dataset.sectionTransition;
    root.removeEventListener('wheel', wheel); root.removeEventListener('touchstart', touchstart);
    root.removeEventListener('touchmove', touchmove); root.removeEventListener('keydown', key);
    root.removeEventListener('project:growth-go', go); root.removeEventListener('scroll', onScroll);
  };
}
