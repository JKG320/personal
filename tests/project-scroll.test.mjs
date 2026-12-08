import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../site/assets/project-color-growth.js', import.meta.url), 'utf8')
  .replace(/^import .*;\n/gm, '').replaceAll('export ', '');
function setup({top = 0, reduced = false, width = 1280} = {}) {
  let now = 0, id = 0, draws = 0;
  const frames = new Map(), timers = new Map(), handlers = new Map();
  const root = {scrollTop: top, clientHeight: 800, clientWidth: width, dataset: {},
    style: {overflowY: 'auto', setProperty() {}}, classList: {add() {}, remove() {}},
    addEventListener: (type, fn) => handlers.set(type, fn),
    removeEventListener: type => handlers.delete(type)};
  const defaults = schema => Object.fromEntries(Object.entries(schema).map(([key, value]) =>
    [key, Array.isArray(value) ? value[0] : typeof value === 'object' ? defaults(value) : value]));
  const context = vm.createContext({
    controls: (_, schema) => ({get: () => defaults(schema), subscribe: () => () => {}}),
    performance: {now: () => now}, matchMedia: () => ({matches: reduced}),
    getProjectSpin: () => ({active: false}),
    requestAnimationFrame: fn => {frames.set(++id, fn); return id;}, cancelAnimationFrame: n => frames.delete(n),
    setTimeout: fn => {timers.set(++id, fn); return id;}, clearTimeout: n => timers.delete(n),
  });
  vm.runInContext(source + '\nthis.mount = mountColorGrowth; this.subscribe = subscribeColorBloom; this.bloom = getColorBloom;', context);
  context.subscribe(() => draws++);
  const cleanup = context.mount(root, {offsetTop: 800});
  const event = {target: {closest: () => false}, preventDefault() {this.prevented = true;}};
  function dispatch(type, props) {const e = {...event, ...props}; handlers.get(type)?.(e); return e;}
  const wheel = (deltaY, props = {}) => dispatch('wheel', {deltaY, deltaX: 0, deltaMode: 0, ...props});
  const step = (ms = 16) => {now += ms; const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(now));};
  const run = () => {for (let n = 0; n < 140 && frames.size; n++) step();};
  return {root, frames, timers, handlers, cleanup, dispatch, wheel, step, run, draws: () => draws, bloom: context.bloom};
}
test('a modest gesture grows color before scrolling, then completes smoothly despite repeated input', () => {
  const s = setup(); s.wheel(2);
  assert.equal(s.root.dataset.sectionTransition, 'forward');
  s.step(100); assert.equal(s.root.scrollTop, 0); assert.ok(s.bloom().progress > 0);
  s.step(250); assert.equal(s.root.scrollTop, 0); assert.equal(s.bloom().progress, 1);
  s.step(500); assert.equal(s.root.scrollTop, 0); assert.equal(s.bloom().progress, 1);
  s.step(100); assert.ok(s.root.scrollTop > 0); assert.equal(s.bloom().progress, 1);
  for (let n = 0; n < 55; n++) {s.wheel(n % 2 ? 150 : -150); s.step();}
  assert.equal(s.root.scrollTop, 800);
  assert.equal(s.root.style.overflowY, 'auto'); assert.equal(s.frames.size, 0);
});
test('article wheel scrolling stays native and never publishes 3D render updates', () => {
  const s = setup({top: 1200}), before = s.draws();
  assert.equal(s.wheel(50).prevented, undefined);
  assert.equal(s.wheel(-50).prevented, undefined);
  for (let n = 0; n < 100; n++) {s.root.scrollTop = 1100 + n; s.dispatch('scroll');}
  assert.equal(s.draws(), before); assert.equal(s.frames.size, 0);
});
test('mobile color growth is wider and shorter without changing its timing or desktop shape', () => {
  const mobile = setup({width: 390}), desktop = setup();
  for (const s of [mobile, desktop]) {s.wheel(2); s.step(350);}
  assert.equal(mobile.bloom().Bloom.Width, desktop.bloom().Bloom.Width * 1.65);
  assert.equal(mobile.bloom().Bloom.Height, desktop.bloom().Bloom.Height * 0.65);
  assert.equal(mobile.bloom().progress, desktop.bloom().progress);
  assert.equal(mobile.root.scrollTop, 0); assert.equal(desktop.root.scrollTop, 0);
});
test('article stops at its top, then one small fresh gesture returns smoothly', () => {
  const s = setup({top: 840});
  assert.equal(s.wheel(-70).prevented, true); assert.equal(s.root.scrollTop, 800);
  for (let n = 0; n < 50; n++) {s.step(); s.wheel(-25);}
  assert.equal(s.root.scrollTop, 800); assert.equal(s.frames.size, 0);
  s.step(120); s.wheel(-10);
  assert.equal(s.root.dataset.sectionTransition, 'return-landing');
  let previous = 800;
  for (let n = 0; n < 50; n++) {
    s.wheel(n % 2 ? -300 : 300); s.step();
    assert.ok(s.root.scrollTop <= previous); previous = s.root.scrollTop;
  }
  assert.equal(s.root.scrollTop, 0); assert.equal(s.root.style.overflowY, 'auto');
});
test('touch gestures, line-mode wheel and keyboard all navigate; horizontal and zoom stay native', () => {
  for (const type of ['touch', 'wheel', 'key']) {
    const s = setup();
    if (type === 'touch') {s.dispatch('touchstart', {touches: [{clientY: 200}]}); s.dispatch('touchmove', {touches: [{clientY: 170}]});}
    if (type === 'wheel') s.wheel(2, {deltaMode: 1});
    if (type === 'key') s.dispatch('keydown', {key: 'ArrowDown'});
    s.run(); assert.equal(s.root.scrollTop, 800);
  }
  const s = setup();
  assert.equal(s.wheel(100, {ctrlKey: true}).prevented, undefined);
  assert.equal(s.wheel(1, {deltaX: 100}).prevented, undefined);
  assert.equal(s.frames.size, 0);
});
test('back-to-card from deep content is capped at 900ms; reduced motion skips animation', () => {
  const s = setup({top: 4000}); s.dispatch('project:growth-go', {detail: 0});
  s.step(450); assert.ok(s.root.scrollTop < 4000 && s.root.scrollTop > 0);
  s.step(450); assert.equal(s.root.scrollTop, 0);
  const r = setup({reduced: true}); r.wheel(30);
  assert.equal(r.root.scrollTop, 800); assert.equal(r.frames.size, 0);
});
test('one continuous touch swipe cannot cross both the article boundary and landing', () => {
  const s = setup({top: 830});
  s.dispatch('touchstart', {touches: [{clientY: 200}]});
  s.dispatch('touchmove', {touches: [{clientY: 250}]});
  assert.equal(s.root.scrollTop, 800);
  s.step(200);
  s.dispatch('touchmove', {touches: [{clientY: 300}]});
  assert.equal(s.frames.size, 0);
  s.dispatch('touchstart', {touches: [{clientY: 200}]});
  s.dispatch('touchmove', {touches: [{clientY: 220}]});
  s.run(); assert.equal(s.root.scrollTop, 0);
});
test('unmount during animation cancels frames, timers and listeners and restores scrolling', () => {
  const s = setup(); s.wheel(30); s.step(100); s.cleanup();
  assert.equal(s.frames.size, 0); assert.equal(s.timers.size, 0);
  assert.equal(s.handlers.size, 0); assert.equal(s.root.style.overflowY, 'auto');
});
