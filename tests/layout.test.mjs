import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampPosition, hasRoom, layoutKey, legacyPosition, nearestPlacement, overlaps,
  padRect, relativePosition, resolveLayout, updateLayout, viewportPosition,
} from '../js/layout.js';

const bounds = { left: 20, top: 60, right: 1000, bottom: 700 };
const small = { width: 160, height: 120 };
const clock = { x: 350, y: 100, width: 320, height: 240 };
const search = { x: 410, y: 610, width: 200, height: 50 };

test('free moves retain exact coordinates or clamp to the usable viewport', () => {
  const at = { x: 52.25, y: 100.5 };
  assert.deepEqual(nearestPlacement(at, small, bounds, []), { ...small, ...at });
  assert.deepEqual(clampPosition({ x: -450, y: 900 }, small, bounds), { ...small, x: 20, y: 580 });
  assert.equal(nearestPlacement(at, { width: 1200, height: 120 }, bounds, []), null);
});

test('grid moves snap and free moves avoid widget, clock and search rectangles', () => {
  const other = { x: 671, y: 90, width: 170, height: 150 };
  const obstacles = [clock, search, other].map((r) => padRect(r, 8));
  const wanted = { x: 550, y: 152 };
  const snapped = nearestPlacement(wanted, small, bounds, obstacles, 40);
  const free = nearestPlacement(wanted, small, bounds, obstacles);
  assert.ok(hasRoom(snapped, bounds, obstacles));
  assert.ok(hasRoom(free, bounds, obstacles));
  assert.notDeepEqual(snapped, free);
  assert.equal((snapped.x - bounds.left) % 40, 0);
  assert.equal((snapped.y - bounds.top) % 40, 0);
  assert.equal(nearestPlacement(wanted, small, bounds, [{ x: 0, y: 0, width: 1100, height: 900 }]), null);
});

test('placement reserves valid manual positions before fitting defaults', () => {
  const items = [
    { id: 'default', want: { x: 20, y: 60 }, size: small },
    { id: 'manual', want: { x: 20, y: 60 }, size: small, priority: 1 },
  ];
  const { placed, overflow } = resolveLayout(items, bounds, [clock, search], 40, 8);
  assert.deepEqual(placed.get('manual'), { ...small, x: 20, y: 60 });
  assert.ok(!overlaps(placed.get('default'), padRect(placed.get('manual'), 8)));
  assert.deepEqual(overflow, []);
});

test('responsive fallback reserves the latest valid move and leaves saved input intact', () => {
  const wide = { width: 250, height: 180 };
  const items = [
    { id: 'github', want: { x: 725, y: 100 }, size: wide, priority: 20 },
    { id: 'calendar', want: { x: 500, y: 100 }, size: wide, priority: 10 },
  ];
  const original = structuredClone(items);
  const narrow = resolveLayout(items, { ...bounds, right: 290, bottom: 250 }, [], 40, 8);
  assert.equal(narrow.placed.get('github').x, 40);
  assert.deepEqual(narrow.overflow, ['calendar']);
  assert.deepEqual(items, original);
  assert.equal(resolveLayout(items, bounds, [], 40, 8).placed.get('github').x, 725);
});

test('legacy fractional and grid-only positions convert to viewport-relative coordinates', () => {
  const viewport = { width: 1000, height: 800 };
  const grid = { left: 20, top: 60, pitch: 60, pitchY: 70, viewport };
  assert.deepEqual(legacyPosition({ x: 0.4, y: 0.2, gx: 2, gy: 1 }, grid), { x: 0.4, y: 0.2 });
  const position = legacyPosition({ gx: 2, gy: 1 }, grid);
  assert.deepEqual(viewportPosition(position, viewport), { x: 140, y: 130 });
  assert.deepEqual(relativePosition({ x: 140, y: 130 }, viewport), position);
  assert.deepEqual(viewportPosition(position, { width: 2000, height: 1600 }), { x: 280, y: 260 });
});

test('layout keys use the mode ID and edits merge by widget with the latest move winning', () => {
  assert.equal(layoutKey('focus/2'), 'layout:v1:focus%2F2');
  const first = updateLayout({}, { id: 'github', at: 10, position: { x: 0.7, y: 0.1 } });
  const concurrent = updateLayout(first, { id: 'todo', at: 11, position: { x: 0.1, y: 0.2 } });
  const latest = updateLayout(concurrent, { id: 'github', at: 13, position: { x: 0.5, y: 0.4 } });
  const stale = updateLayout(latest, { id: 'github', at: 12, position: { x: 0.8, y: 0.1 } });
  const reset = updateLayout(stale, { reset: true, at: 12 });
  assert.deepEqual(stale, latest);
  assert.deepEqual(reset.positions, { github: { x: 0.5, y: 0.4, at: 13 } });
  assert.deepEqual(updateLayout(reset, { id: 'todo', at: 11, position: { x: 0.1, y: 0.2 } }), reset);
});

test('grid migration only fills missing positions and respects an earlier reset', () => {
  const legacy = { github: { x: 0.8, y: 0.2 } };
  const migrated = updateLayout({}, { legacy });
  assert.deepEqual(migrated.positions.github, { ...legacy.github, at: 1 });
  const edited = updateLayout(migrated, { id: 'github', at: 10, position: { x: 0.2, y: 0.3 } });
  assert.deepEqual(updateLayout(edited, { legacy }), edited);
  const reset = updateLayout(edited, { reset: true, at: 15 });
  assert.deepEqual(updateLayout(reset, { legacy }), reset);
});
