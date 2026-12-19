import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createHoursState, elapsedTimer, hoursCsv, loadHours, makeManualEntry, summarizeHours, transitionTimer,
} from '../js/hours.js';
import { escapeCsvCell, toCsv } from '../js/csv.js';

const companyId = 'studio';
const company = { id: companyId, name: '=Instrument, Inc.', projects: [{ id: 'p1', name: 'A "quote"' }], targets: { daily: 4, weekly: 8, monthly: 10 } };
const state = () => ({ ...createHoursState(), companies: [company] });
const local = (day, hour = 0) => +new Date(2026, 10, day, hour);
const start = { type: 'start', companyId, projectId: 'p1', id: 'timer' };

test('Fresh hours state carries no companies or preset targets and loading keeps existing entries', async () => {
  assert.deepEqual((await loadHours({ async get() { return {}; } })).companies, []);
  const existing = { ...state(), weekStart: 0 };
  assert.deepEqual(await loadHours({ async get(key) { return { [key]: existing }; } }), existing);
});

test('Persisted timer survives reload, skips paused time and stops idempotently', () => {
  let current = transitionTimer(state(), start, local(2, 9));
  assert.throws(() => transitionTimer(current, start, local(2, 10)), /already active/);
  current = transitionTimer(current, { type: 'pause', id: 'timer' }, local(2, 10));
  current = JSON.parse(JSON.stringify(current));
  assert.equal(elapsedTimer(current.timer, local(2, 11)), 3_600_000);
  current = transitionTimer(current, { type: 'resume', id: 'timer' }, local(2, 11));
  assert.equal(elapsedTimer(current.timer, local(2, 12)), 7_200_000);
  current = transitionTimer(current, { type: 'stop', id: 'timer' }, local(2, 12));
  assert.equal(current.entries[0].durationMs, 7_200_000);
  assert.equal(current.timer, null);
  assert.equal(transitionTimer(current, { type: 'stop' }, local(2, 12)).entries.length, 1);
});

test('Daily and weekly summaries split a timer session at local midnight and use the selected week start', () => {
  const saturday = makeManualEntry({ companyId, day: '2026-11-07', hours: 2 }, 'manual');
  let current = { ...state(), entries: [saturday], weekStart: 0 };
  current = transitionTimer(current, start, local(8, 23));
  assert.deepEqual(summarizeHours(current, companyId, local(9, 2)).daily, { worked: 2, target: 4, remaining: 2, progress: .5 });
  current = transitionTimer(current, { type: 'stop' }, local(9, 2));
  assert.equal(summarizeHours(current, companyId, local(9, 3)).weekly.worked, 3);
  assert.equal(summarizeHours({ ...current, weekStart: 1 }, companyId, local(9, 3)).weekly.worked, 2);
  assert.equal(summarizeHours(current, companyId, local(9, 3)).monthly.worked, 5);
  assert.equal(summarizeHours(current, 'other', local(9, 3)).daily.remaining, null);
  assert.throws(() => makeManualEntry({ companyId, day: '2026-02-30', hours: 2 }));
});

test('Work-hours CSV preserves data and guards spreadsheet formula prefixes', () => {
  const entry = makeManualEntry({ companyId, projectId: 'p1', day: '2026-11-09', hours: .75, note: '\u200b+1,\n"two"' });
  assert.equal(hoursCsv({ ...state(), entries: [entry] }), 'Date,Company,Project,Hours,Notes\r\n2026-11-09,"\'=Instrument, Inc.","A ""quote""",0.75,"\'\u200b+1,\n""two"""\r\n');
  assert.equal(escapeCsvCell(-42), '-42');
  assert.equal(escapeCsvCell('  @SUM(1)'), "'  @SUM(1)");
  assert.equal(escapeCsvCell('\ttext'), "'\ttext");
  assert.equal(toCsv([]), '');
});
