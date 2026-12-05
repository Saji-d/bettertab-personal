import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } };
const g = await import('../js/github.js');

test('usernames and repositories are validated before they reach a URL', () => {
  assert.ok(g.validUser('rahul-codes-1'));
  for (const bad of ['', '-a', 'a b', 'a/b', '../x', 'x'.repeat(40)]) assert.equal(g.validUser(bad), false, bad);
  assert.equal(g.repoUrl('vercel/next.js'), 'https://github.com/vercel/next.js');
  for (const bad of ['a', 'a/b/c', '../x', 'javascript:alert(1)', 'a/..', '']) assert.equal(g.repoUrl(bad), null, bad);
});

test('repository shortcuts accept names and github.com links, drop junk, keep at most four', () => {
  assert.deepEqual(g.parseRepos('a/b, https://github.com/c/d/issues  e/f nonsense g/h i/j'), ['a/b', 'c/d', 'e/f', 'g/h']);
  assert.deepEqual(g.parseRepos('<script>/x'), []);
});

test('tokens never survive scrubbing', () => {
  const t = 'ghp_' + 'a1B2'.repeat(9);
  const s = g.scrub(`failed with Bearer ${t} and ${t} and github_pat_${'x'.repeat(30)}`);
  assert.ok(!s.includes(t) && !s.includes('github_pat_x'));
  assert.match(s, /\[token\]/);
});

test('event mapping only shows known, safe public activity as plain text', () => {
  const push = g.mapEvent({ type: 'PushEvent', repo: { name: 'me/app' }, created_at: '2026-12-01T10:00:00Z', payload: { size: 3 } });
  assert.equal(push.text, 'Pushed 3 commits');
  assert.equal(push.url, 'https://github.com/me/app');
  const pr = g.mapEvent({ type: 'PullRequestEvent', repo: { name: 'me/app' }, created_at: '2026-12-01T10:00:00Z', payload: { action: 'closed', number: 7, pull_request: { merged: true } } });
  assert.equal(pr.text, 'Merged PR #7');
  assert.equal(pr.url, 'https://github.com/me/app/pull/7');
  assert.equal(g.mapEvent({ type: 'MemberEvent', repo: { name: 'me/app' }, created_at: '2026-12-01T10:00:00Z' }), null);
  assert.equal(g.mapEvent({ type: 'PushEvent', repo: { name: '<img src=x onerror=1>/x' }, created_at: '2026-12-01T10:00:00Z', payload: {} }), null);
});

test('signed-in calendar becomes levels from real counts, nothing invented', () => {
  const days = g.daysFromCalendar({ weeks: [{ contributionDays: [{ date: '2026-12-01', contributionCount: 0 }, { date: '2026-12-02', contributionCount: 2 }, { date: '2026-12-03', contributionCount: 8 }, { date: 'bad', contributionCount: 99 }] }] });
  assert.deepEqual(days.map((d) => [d.count, d.level]), [[0, 0], [2, 1], [8, 4]]);
  assert.equal(g.streakOf([{ level: 0 }, { level: 2 }, { level: 1 }, { level: 0 }]), 2);
});

test('cache freshness: recent hits are reused, old or future-dated ones are not', () => {
  assert.equal(g.fresh({ at: Date.now() - 1000 }, g.GRAPH_TTL), true);
  assert.equal(g.fresh({ at: Date.now() - g.GRAPH_TTL - 1 }, g.GRAPH_TTL), false);
  assert.equal(g.fresh({ at: Date.now() + 1e7 }, g.GRAPH_TTL), false);
  assert.equal(g.fresh(null, g.GRAPH_TTL), false);
});

test('rate-limit headers are read', () => {
  const h = new Headers({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' });
  assert.deepEqual(g.rateLimitOf({ headers: h }), { left: 0, resetAt: 1800000000000 });
});

test('recent commits only link a commit GitHub supplied', () => {
  const event = { type: 'PushEvent', repo: { name: 'octocat/app' }, created_at: '2026-12-19T00:00:00Z' };
  assert.equal(g.mapPublicPush(event).url, 'https://github.com/octocat/app');
  const head = 'a'.repeat(40);
  assert.equal(g.mapPublicPush({ ...event, payload: { head, ref: 'refs/heads/main' } }).url, 'https://github.com/octocat/app/commit/' + head);
  assert.equal(g.mapPublicPush({ ...event, type: 'PullRequestEvent' }), null);
});

test('signed search uses validated viewer names and only links GitHub issues or pulls', () => {
  assert.equal(g.signedQuery('pulls', 'octocat'), 'is:open is:pr author:octocat');
  assert.equal(g.signedQuery('issues', 'octocat'), 'is:open is:issue assignee:octocat');
  assert.equal(g.signedQuery('issues', 'octocat OR'), null);
  assert.equal(g.mapSignedResult({ title: 'Issue', html_url: 'https://github.com/octocat/app/issues/42' }).number, 42);
  assert.equal(g.mapSignedResult({ title: 'Issue', html_url: 'https://github.com.example/octocat/app/issues/42' }), null);
});

test('gaps break a contribution streak', () => {
  assert.equal(g.streakOf([{ date: '2026-12-17', level: 1 }, { date: '2026-12-19', level: 1 }], Date.UTC(2026, 11, 19)), 1);
  assert.equal(g.streakOf([{ date: '2026-12-14', level: 1 }], Date.UTC(2026, 11, 19)), 0);
  assert.deepEqual(g.rateLimitOf({ headers: new Headers() }), { left: null, resetAt: 0 });
});

test('a published all-branch dataset is shown as published, and only for its own user', () => {
  const json = { version: 1, login: 'Saji-d', utcOffsetMinutes: 360, github: { contributions: 9 }, totals: { total: 3 }, days: [{ date: '2026-12-20', total: 3 }] };
  const graph = g.fromStats(json, 'saji-d');
  assert.equal(graph.total, 3);
  assert.equal(graph.days[0].count, 3);
  assert.equal(g.fromStats(json, 'someone-else'), null);
  assert.equal(g.fromStats({ version: 2 }, 'saji-d'), null);
  // 20:00 UTC on the 20th is already the 21st in Dhaka, so the 20th is yesterday and still counts
  assert.equal(g.streakOf(graph.days, Date.UTC(2026, 11, 20, 20), 360), 1);
});
