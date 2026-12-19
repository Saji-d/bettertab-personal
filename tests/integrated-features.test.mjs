import test from 'node:test';
import assert from 'node:assert/strict';
import { focusApps } from '../js/focus.js';
globalThis.addEventListener ??= () => {};
const { meetingInstant, meetingLink, meetingTimes } = await import('../js/google-widget.js');
import { toolCommand } from '../js/palette.js';

test('meeting time uses IANA zone rules and resolves repeated time to the earlier instant', () => {
  const instant = (value, zone) => new Date(meetingInstant(value, zone)).toISOString();
  assert.equal(instant('2026-12-19T10:00', 'Asia/Dhaka'), '2026-12-19T04:00:00.000Z');
  assert.equal(instant('2026-07-01T10:00', 'Australia/Sydney'), '2026-07-01T00:00:00.000Z');
  assert.equal(instant('2026-01-01T10:00', 'Australia/Sydney'), '2025-12-31T23:00:00.000Z');
  assert.equal(instant('2026-11-01T01:30', 'America/New_York'), '2026-11-01T05:30:00.000Z');
  assert.equal(meetingInstant('2026-03-08T02:30', 'America/New_York'), null);
  assert.equal(meetingInstant('2026-02-30T00:00', 'UTC'), null);
  assert.equal(meetingInstant('2026-01-01T00:00', 'Invalid/Zone'), null);
  assert.deepEqual(meetingTimes(0).map(([label]) => label), ['Local', 'Dhaka', 'Sydney', 'New York']);
});

test('meeting join links are restricted to HTTP and HTTPS without credentials', () => {
  assert.equal(meetingLink('javascript:alert(1)'), '');
  assert.equal(meetingLink('https://foo:bar@example.test'), '');
  assert.equal(meetingLink('https://example.test/meeting'), 'https://example.test/meeting');
});

test('Focus hides entertainment from its rendered dock without changing stored apps', () => {
  const apps = ['https://m.youtube.com', 'https://github.com', 'https://youtube.com.example.test'].map((url) => ({ url }));
  assert.deepEqual(focusApps(apps), apps.slice(1));
  assert.equal(apps.length, 3);
});

test('palette recognizes toolbox intents and keeps the payload', () => {
  assert.deepEqual(toolCommand('Base64 decode SGVsbG8='), { tool: 'base64', input: 'SGVsbG8=', operation: 'decode' });
  assert.deepEqual(toolCommand('uuid'), { tool: 'uuid', input: '', operation: undefined });
  assert.equal(toolCommand('search for uuid'), null);
});
