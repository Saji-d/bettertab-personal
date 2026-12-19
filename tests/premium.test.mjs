import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.document = { addEventListener() {}, body: {} };
globalThis.matchMedia = () => ({ matches: false });
const { greetingFor, scheduledMode, mutedAccent } = await import('../js/premium.js');

test('greeting follows the hour and the name', () => {
  const at = (h) => new Date(2026, 11, 19, h, 30);
  assert.equal(greetingFor('Sajid', at(2)), 'Good night, Sajid');
  assert.equal(greetingFor('Sajid', at(8)), 'Good morning, Sajid');
  assert.equal(greetingFor('Sajid', at(13)), 'Good afternoon, Sajid');
  assert.equal(greetingFor('Sajid', at(20)), 'Good evening, Sajid');
  assert.equal(greetingFor('', at(8)), 'Good morning');
  assert.equal(greetingFor('  ', at(8)), 'Good morning');
});

test('work hours switch to Work on weekdays only, and say when that changes', () => {
  const cfg = { start: '09:00', end: '18:00' };
  const sat = new Date(2026, 11, 19, 11, 0); // Saturday
  assert.equal(scheduledMode(sat, cfg).mode, 'chill');
  assert.equal(scheduledMode(sat, cfg).until.getDay(), 1); // next Monday
  const mon = new Date(2026, 11, 21, 10, 0);
  const r = scheduledMode(mon, cfg);
  assert.equal(r.mode, 'work'); assert.equal(r.until.getHours(), 18);
  assert.equal(scheduledMode(new Date(2026, 11, 21, 7, 0), cfg).mode, 'chill');
  assert.equal(scheduledMode(new Date(2026, 11, 21, 18, 0), cfg).mode, 'chill');
  assert.equal(scheduledMode(mon, { start: 'nonsense', end: '' }).mode, 'work'); // bad input falls back to 9–18
});

test('accent colour is capped so it can never turn neon', () => {
  assert.match(mutedAccent('#ff00aa'), /^hsl\(\d+ (\d|[1-3]\d|4[0-2])% 70%\)$/);
  assert.equal(mutedAccent('nope', '#123456'), '#123456');
});
