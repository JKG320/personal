import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../site/assets/project-spin.js', import.meta.url), 'utf8').replaceAll('export ', '');
function setup(reduced = false) {
  let now = 0, id = 0;
  const frames = new Map();
  const ctx = vm.createContext({performance: {now: () => now},
    matchMedia: () => ({matches: reduced}), Event: class {}, window: {dispatchEvent() {}},
    requestAnimationFrame: fn => {frames.set(++id, fn); return id;}, cancelAnimationFrame: id => frames.delete(id)});
  vm.runInContext(source + '\nthis.spin = {startProjectSpin, cancelProjectSpin, getProjectSpin};', ctx);
  const step = ms => {now += ms; const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(now));};
  return {...ctx.spin, step, frames};
}
test('arrows spin in opposite directions and swap exactly once at the edge-on position', () => {
  for (const direction of [-1, 1]) {
    const s = setup(); let swaps = 0, swapAngle;
    assert.equal(s.startProjectSpin(direction, () => {swaps++; swapAngle = s.getProjectSpin().angle;}), true);
    s.step(225); assert.equal(Math.sign(s.getProjectSpin().angle), direction); assert.equal(swaps, 0);
    s.step(225); assert.equal(swaps, 0);
    s.step(225); assert.equal(swaps, 1); assert.equal(swapAngle, direction * Math.PI * 1.5);
    s.step(225); assert.equal(s.getProjectSpin().active, false); assert.equal(s.getProjectSpin().angle, 0);
    assert.equal(swaps, 1); assert.equal(s.frames.size, 0);
  }
});
test('repeated arrow clicks cannot restart, accelerate or queue a spin', () => {
  const s = setup(); let swaps = 0;
  s.startProjectSpin(1, () => swaps++);
  for (let n = 0; n < 60; n++) {assert.equal(s.startProjectSpin(-1, () => swaps++), false); s.step(15);}
  assert.equal(swaps, 1); assert.equal(s.getProjectSpin().active, false);
});
test('leaving the project cancels a pending swap; reduced motion swaps immediately', () => {
  const s = setup(); let swaps = 0;
  s.startProjectSpin(1, () => swaps++); s.step(100); s.cancelProjectSpin(); s.step(1000);
  assert.equal(swaps, 0); assert.equal(s.frames.size, 0); assert.equal(s.getProjectSpin().angle, 0);
  const r = setup(true); r.startProjectSpin(1, () => swaps++);
  assert.equal(swaps, 1); assert.equal(r.frames.size, 0);
});
