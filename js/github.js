// GitHub data for the GitHub widget. Three sources, never mixed up and never invented:
//
//   public graph    github.com/users/<name>/contributions   the page a profile shows; no sign-in
//   public events   api.github.com/users/<name>/events/public   recent public activity; no sign-in,
//                   60 requests an hour per network address, so everything here is cached
//   signed-in       api.github.com/graphql   exact counts for the token's own account (optional)
//
// The token (optional) is kept in browser storage under "ghauth:token", which backups leave out. It is only
// ever sent to api.github.com, in an Authorization header: never in a URL, a log line or the page.
import * as store from './store.js';

export const TOKEN_KEY = 'ghauth:token';
export const GRAPH_TTL = 30 * 60 * 1000;  // public graph and signed-in graph
export const EVENTS_TTL = 15 * 60 * 1000; // recent activity
export const MIN_MANUAL_GAP = 20 * 1000;  // Refresh can't be mashed

export class GitHubError extends Error {
  constructor(message, { kind = 'error', resetAt = 0 } = {}) { super(message); this.kind = kind; this.resetAt = resetAt; }
}

export const validUser = (s) => /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(String(s || ''));
export const validRepo = (s) => /^[\w.-]{1,100}\/[\w.-]{1,100}$/.test(String(s || '')) && String(s).split('/').every((p) => !/^\.+$/.test(p));
export const repoUrl = (r) => (validRepo(r) ? `https://github.com/${r}` : null);
/** "a/b, https://github.com/c/d  e/f" → ['a/b', 'c/d', 'e/f'] (valid ones only, at most 4). */
export function parseRepos(text) {
  const out = [];
  for (const part of String(text || '').split(/[\s,]+/)) {
    const r = part.replace(/^https?:\/\/github\.com\//i, '').split(/[?#]/)[0].split('/').slice(0, 2).join('/');
    if (validRepo(r) && !out.includes(r)) out.push(r);
    if (out.length === 4) break;
  }
  return out;
}

/** Remove anything that looks like a token from text that might be logged or shown. */
export const scrub = (text) => String(text ?? '').replace(/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, '[token]').replace(/Bearer\s+\S+/gi, 'Bearer [token]');

export function rateLimitOf(res) {
  const left = Number(res.headers.get('x-ratelimit-remaining'));
  const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
  return { left: Number.isFinite(left) ? left : null, resetAt: Number.isFinite(reset) ? reset : 0 };
}
async function api(path, { token = '', method = 'GET', body } = {}) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  let res;
  try { res = await fetch('https://api.github.com' + path, { method, headers, body, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctrl.signal }); }
  catch { throw new GitHubError('Couldn’t reach GitHub. You may be offline.', { kind: 'offline' }); }
  finally { clearTimeout(t); }
  const rl = rateLimitOf(res);
  if (res.status === 401) throw new GitHubError('GitHub didn’t accept that token. It may have expired or been revoked.', { kind: 'auth' });
  if ((res.status === 403 || res.status === 429) && (rl.left === 0 || res.headers.get('retry-after'))) {
    const at = rl.resetAt || Date.now() + (Number(res.headers.get('retry-after')) || 60) * 1000;
    throw new GitHubError(`GitHub’s request limit is reached. Try again after ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`, { kind: 'rate', resetAt: at });
  }
  if (res.status === 404) throw new GitHubError('No GitHub user with that name.', { kind: 'missing' });
  if (!res.ok) throw new GitHubError(`GitHub answered ${res.status}.`);
  return res.json();
}

/* ---------- cache (this computer only) ---------- */
const cacheKey = (kind, who) => `ghc:${kind}:${String(who).toLowerCase()}`;
export function readCache(kind, who) {
  try { const v = JSON.parse(localStorage.getItem(cacheKey(kind, who))); return v && typeof v === 'object' ? v : null; } catch { return null; }
}
function writeCache(kind, who, data) {
  const v = { ...data, at: Date.now() };
  try { localStorage.setItem(cacheKey(kind, who), JSON.stringify(v)); } catch { /* storage full: still works, just not cached */ }
  return v;
}
export const fresh = (hit, ttl) => !!hit && Date.now() - hit.at < ttl && hit.at <= Date.now() + 60000;
export const stale = (hit) => !!hit;

/* ---------- token ---------- */
export async function getToken() { try { return String((await store.get(TOKEN_KEY))[TOKEN_KEY] || ''); } catch { return ''; } }
export async function setToken(t) {
  const v = String(t || '').trim();
  if (!/^[A-Za-z0-9_]{20,255}$/.test(v)) throw new GitHubError('That doesn’t look like a GitHub token.');
  await store.set({ [TOKEN_KEY]: v });
}
export const clearToken = () => store.remove(TOKEN_KEY);

/* ---------- public graph (no sign-in) ---------- */
export async function publicGraph(user, { force = false } = {}) {
  const hit = readCache('graph', user);
  if (!force && fresh(hit, GRAPH_TTL)) return hit;
  let r;
  try { r = await fetch(`https://github.com/users/${encodeURIComponent(user)}/contributions`, { credentials: 'omit', referrerPolicy: 'no-referrer' }); }
  catch { if (hit) return { ...hit, offline: true }; throw new GitHubError('Couldn’t reach GitHub. You may be offline.', { kind: 'offline' }); }
  if (r.status === 404) throw new GitHubError('No GitHub user with that name.', { kind: 'missing' });
  if (!r.ok) { if (hit) return { ...hit, offline: true }; throw new GitHubError('Couldn’t reach GitHub.'); }
  const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
  const days = [...doc.querySelectorAll('[data-date][data-level]')]
    .map((td) => ({ date: td.getAttribute('data-date'), level: Math.min(4, +td.getAttribute('data-level') || 0) }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!days.length) throw new GitHubError('Couldn’t read that contribution graph.');
  const total = +((doc.querySelector('h2')?.textContent || '').replace(/[^\d]/g, '')) || 0;
  return writeCache('graph', user, { user, days, total, source: 'public' });
}

/* ---------- signed-in graph (optional token) ---------- */
export function levelFor(count, max) {
  if (!count) return 0;
  const q = count / Math.max(1, max);
  return q > 0.75 ? 4 : q > 0.5 ? 3 : q > 0.25 ? 2 : 1;
}
export function daysFromCalendar(cal) {
  const flat = (cal?.weeks || []).flatMap((w) => w.contributionDays || []).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d.date));
  const max = flat.reduce((m, d) => Math.max(m, d.contributionCount | 0), 0);
  return flat.map((d) => ({ date: d.date, count: d.contributionCount | 0, level: levelFor(d.contributionCount | 0, max) })).sort((a, b) => (a.date < b.date ? -1 : 1));
}
export async function signedInGraph(token, { force = false } = {}) {
  const hit = readCache('graph', '@viewer');
  if (!force && fresh(hit, GRAPH_TTL)) return hit;
  try {
    const q = '{ viewer { login contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } } } }';
    const j = await api('/graphql', { token, method: 'POST', body: JSON.stringify({ query: q }) });
    const v = j?.data?.viewer;
    if (!v) throw new GitHubError('GitHub didn’t return contribution data for that token.');
    const cal = v.contributionsCollection.contributionCalendar;
    return writeCache('graph', '@viewer', { user: v.login, days: daysFromCalendar(cal), total: cal.totalContributions | 0, source: 'signed-in' });
  } catch (e) { if (hit && e.kind !== 'auth') return { ...hit, offline: e.kind === 'offline', error: e.message }; throw e; }
}

/* ---------- recent public activity ---------- */
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** One public event → { text, repo, url, at } or null for kinds we don't show. Text is plain: it is never HTML. */
export function mapEvent(e) {
  const repo = e?.repo?.name;
  if (!validRepo(repo) || !e.created_at) return null;
  const p = e.payload || {};
  let text = null, url = repoUrl(repo);
  switch (e.type) {
    case 'PushEvent': { const n = p.size ?? p.commits?.length ?? 0; text = n ? `Pushed ${plural(n, 'commit')}` : 'Pushed'; break; }
    case 'PullRequestEvent': text = `${p.action === 'closed' && p.pull_request?.merged ? 'Merged' : p.action === 'closed' ? 'Closed' : p.action === 'opened' ? 'Opened' : 'Updated'} PR #${p.number | 0}`; url = `${url}/pull/${p.number | 0}`; break;
    case 'PullRequestReviewEvent': text = `Reviewed PR #${p.pull_request?.number | 0}`; url = `${url}/pull/${p.pull_request?.number | 0}`; break;
    case 'IssuesEvent': text = `${p.action === 'opened' ? 'Opened' : p.action === 'closed' ? 'Closed' : 'Updated'} issue #${p.issue?.number | 0}`; url = `${url}/issues/${p.issue?.number | 0}`; break;
    case 'IssueCommentEvent': text = `Commented on #${p.issue?.number | 0}`; url = `${url}/issues/${p.issue?.number | 0}`; break;
    case 'CreateEvent': text = p.ref_type === 'repository' ? 'Created repository' : `Created ${p.ref_type === 'tag' ? 'tag' : 'branch'}`; break;
    case 'ReleaseEvent': text = 'Published a release'; url = `${url}/releases`; break;
    case 'ForkEvent': text = 'Forked'; break;
    case 'WatchEvent': text = 'Starred'; break;
    default: return null;
  }
  return { text, repo, url, at: new Date(e.created_at).getTime() || 0 };
}
export async function publicEvents(user, { force = false } = {}) {
  const hit = readCache('events', user);
  if (!force && fresh(hit, EVENTS_TTL)) return hit;
  try {
    const list = await api(`/users/${encodeURIComponent(user)}/events/public?per_page=30`);
    const items = (Array.isArray(list) ? list : []).map(mapEvent).filter(Boolean).slice(0, 12);
    return writeCache('events', user, { user, items });
  } catch (e) { if (hit) return { ...hit, error: e.message, offline: e.kind === 'offline' }; throw e; }
}

/* ---------- small helpers for drawing ---------- */
export function streakOf(days) {
  let i = days.length - 1;
  if (i >= 0 && !days[i].level) i--; // today can still be empty
  let n = 0;
  for (; i >= 0 && days[i].level; i--) n++;
  return n;
}
export function ago(ms, now = Date.now()) {
  const m = Math.max(0, Math.round((now - ms) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}
