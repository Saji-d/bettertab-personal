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
  const rawLeft = res.headers.get('x-ratelimit-remaining');
  const left = rawLeft == null ? NaN : Number(rawLeft);
  const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
  return { left: Number.isFinite(left) ? left : null, resetAt: Number.isFinite(reset) ? reset : 0 };
}
const rateKey = (path, token) => 'ghc:rate:' + (!token ? 'public' : path.startsWith('/search/') ? 'search' : 'signed');

async function api(path, { token = '', method = 'GET', body } = {}) {
  const key = rateKey(path, token);
  const rateError = (resetAt) => new GitHubError(
    `GitHub’s request limit is reached. Try again after ${new Date(resetAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`,
    { kind: 'rate', resetAt },
  );
  let blockedUntil;
  try { blockedUntil = Number(localStorage.getItem(key)); } catch { /* no cache */ }
  if (blockedUntil > Date.now()) throw rateError(blockedUntil);
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  let res;
  try { res = await fetch('https://api.github.com' + path, { method, headers, body, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: ctrl.signal }); }
  catch { throw new GitHubError('Couldn’t reach GitHub. You may be offline.', { kind: 'offline' }); }
  finally { clearTimeout(t); }
  const rl = rateLimitOf(res);
  if (res.status === 401) throw new GitHubError('GitHub didn’t accept that token. It may have expired or been revoked.', { kind: 'auth' });
  const retry = Number(res.headers.get('retry-after'));
  if (res.status === 429 || (res.status === 403 && (rl.left === 0 || retry))) {
    const at = Math.max(rl.left === 0 ? rl.resetAt : 0, Date.now() + (retry || 60) * 1000);
    try { localStorage.setItem(key, String(at)); } catch { /* no cache */ }
    throw rateError(at);
  }
  if (rl.left === 0 && rl.resetAt > Date.now()) {
    try { localStorage.setItem(key, String(rl.resetAt)); } catch { /* no cache */ }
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
  const graph = await signedInGraph(v, { force: true });
  if (graph.error) throw new GitHubError(graph.error);
  await store.set({ [TOKEN_KEY]: v });
  clearSignedCache();
  signedGraph = { token: v, result: graph };
}
export const clearToken = () => { clearSignedCache(); return store.remove(TOKEN_KEY); };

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
let signedGraph;
const BRANCH_TTL = 6 * 60 * 60 * 1000;
let branchRun;

/** Saved branch-only counts for this account; recounted in the background when old. */
function branchCounts(token, login, since) {
  const hit = readCache('branches', login);
  if (!fresh(hit, BRANCH_TTL) && !branchRun) {
    const ask = async (query, variables) => {
      const r = await api('/graphql', { token, method: 'POST', body: JSON.stringify({ query, variables }) });
      if (!r?.data) throw new GitHubError('GitHub didn’t return branch data.');
      return r.data;
    };
    branchRun = branchOnlyCommits(ask, since)
      .then((m) => writeCache('branches', login, { days: [...m] }))
      .catch(() => null) // GitHub's own graph is still right without them
      .finally(() => { branchRun = null; });
  }
  return { saved: hit && new Map(hit.days), pending: branchRun };
}

/**
 * GitHub's calendar skips commits that are only on a branch. This counts them: day → number.
 * A commit copied between repositories or rebased counts once; a branch already merged by PR
 * (squash included) is skipped, because the calendar has it. Newest 100 branches per repository.
 */
export async function branchOnlyCommits(ask, since) {
  const id = (await ask('{viewer{id}}')).viewer.id;
  const PAGE = 'pageInfo{hasNextPage endCursor} nodes{authoredDate messageHeadline}';
  const onDefault = new Set(), onBranch = new Map();
  const seen = new Set();
  // a page with nothing new means the rest of this branch is history already read
  const walk = async (commit, repoId, keep) => {
    let history = commit?.history;
    while (history) {
      let news = false;
      for (const c of history.nodes) {
        const key = `${c.authoredDate}|${c.messageHeadline}`;
        news ||= !seen.has(`${repoId}|${key}`);
        seen.add(`${repoId}|${key}`);
        keep(key, c.authoredDate.slice(0, 10));
      }
      if (!news || !history.pageInfo.hasNextPage) break;
      const d = await ask(`query($repo:ID!,$oid:GitObjectID!,$id:ID!,$since:GitTimestamp!,$after:String!){node(id:$repo){... on Repository{object(oid:$oid){... on Commit{history(first:100,after:$after,since:$since,author:{id:$id}){${PAGE}}}}}}}`,
        { repo: repoId, oid: commit.oid, id, since, after: history.pageInfo.endCursor });
      history = d.node?.object?.history;
    }
  };
  const ids = [];
  let after = null;
  do {
    const { viewer } = await ask('query($after:String){viewer{repositories(first:100,after:$after,affiliations:[OWNER,COLLABORATOR,ORGANIZATION_MEMBER],ownerAffiliations:[OWNER,COLLABORATOR,ORGANIZATION_MEMBER],orderBy:{field:PUSHED_AT,direction:DESC}){pageInfo{hasNextPage endCursor} nodes{id pushedAt}}}}', { after });
    const { nodes, pageInfo } = viewer.repositories;
    const recent = nodes.filter((r) => r?.pushedAt >= since);
    ids.push(...recent.map((r) => r.id));
    after = pageInfo.hasNextPage && recent.length === nodes.length ? pageInfo.endCursor : null;
  } while (after);
  const readRepo = async (repoId) => {
    const { node: repo } = await ask(`query($repo:ID!,$id:ID!,$since:GitTimestamp!){node(id:$repo){... on Repository{defaultBranchRef{name} refs(refPrefix:"refs/heads/",first:100){nodes{name associatedPullRequests(first:5,states:MERGED){nodes{headRefOid}}
      target{... on Commit{oid history(first:100,since:$since,author:{id:$id}){${PAGE}}}}}}}}}`, { repo: repoId, id, since });
    const isDefault = (ref) => ref.name === repo.defaultBranchRef?.name;
    for (const ref of [...(repo?.refs?.nodes ?? [])].sort((a, z) => isDefault(z) - isDefault(a))) {
      if (isDefault(ref)) await walk(ref.target, repoId, (key) => onDefault.add(key));
      else if (!ref.associatedPullRequests.nodes.some((p) => p.headRefOid === ref.target?.oid)) await walk(ref.target, repoId, (key, day) => onBranch.set(key, day));
    }
  };
  for (let i = 0; i < ids.length; i += 6) await Promise.all(ids.slice(i, i + 6).map(readRepo));
  const perDay = new Map();
  for (const [key, day] of onBranch) if (!onDefault.has(key)) perDay.set(day, (perDay.get(day) || 0) + 1);
  return perDay;
}

export async function signedInGraph(token, { force = false } = {}) {
  const hit = signedGraph?.token === token ? signedGraph.result : null;
  if (!force && fresh(hit, GRAPH_TTL)) return hit;
  try {
    const q = '{ viewer { login contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } } } }';
    const j = await api('/graphql', { token, method: 'POST', body: JSON.stringify({ query: q }) });
    const v = j?.data?.viewer;
    if (!v) throw new GitHubError('GitHub didn’t return contribution data for that token.');
    const cal = v.contributionsCollection.contributionCalendar;
    const flat = (cal?.weeks || []).flatMap((w) => w.contributionDays || []);
    let { saved, pending } = branchCounts(token, v.login, `${flat[0]?.date}T00:00:00Z`);
    // first time only: nothing saved yet, so wait for the count
    if (!saved && pending) saved = new Map((await pending)?.days);
    let added = 0;
    for (const d of flat) {
      const n = saved?.get(d.date) || 0;
      d.contributionCount += n;
      added += n;
    }
    const result = { user: v.login, days: daysFromCalendar(cal), total: (cal.totalContributions | 0) + added, source: 'signed-in', at: Date.now() };
    signedGraph = { token, result };
    return result;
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
  if (!force && fresh(hit, EVENTS_TTL) && Array.isArray(hit.commits)) return hit;
  try {
    const list = await api(`/users/${encodeURIComponent(user)}/events/public?per_page=30`);
    const items = (Array.isArray(list) ? list : []).map(mapEvent).filter(Boolean).slice(0, 12);
    const commits = (Array.isArray(list) ? list : []).map(mapPublicPush).filter(Boolean).slice(0, 8);
    return writeCache('events', user, { user, items, commits });
  } catch (e) { if (hit) return { ...hit, error: e.message, offline: e.kind === 'offline' }; throw e; }
}

export function mapPublicPush(event) {
  if (event?.type !== 'PushEvent') return null;
  const item = mapEvent(event);
  if (!item) return null;
  const { head, ref } = event.payload || {};
  const commit = /^[a-f0-9]{40}$/i.test(head || '') ? head : null;
  const branch = typeof ref === 'string' && ref.startsWith('refs/heads/') ? ref.slice(11) : '';
  return {
    ...item,
    text: commit ? `Commit ${commit.slice(0, 7)}` : item.text,
    branch,
    url: commit ? `${item.url}/commit/${commit}` : item.url,
  };
}

export function signedQuery(kind, user) {
  if (!validUser(user)) return null;
  if (kind === 'pulls') return `is:open is:pr author:${user}`;
  if (kind === 'issues') return `is:open is:issue assignee:${user}`;
  return null;
}

export function mapSignedResult(item) {
  const match = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(pull|issues)\/(\d+)$/.exec(item?.html_url || '');
  if (!match || !validRepo(match[1]) || typeof item.title !== 'string') return null;
  return { url: item.html_url, title: item.title, repo: match[1], number: Number(match[3]) };
}

let signedToken = '';
const signedSections = new Map();
function clearSignedCache() {
  signedToken = '';
  signedGraph = undefined;
  signedSections.clear();
  try { localStorage.removeItem('ghc:graph:@viewer'); for (const k of Object.keys(localStorage)) if (k.startsWith('ghc:branches:')) localStorage.removeItem(k); } catch { /* preview or unavailable storage */ }
}

export async function signedActivity(token, user, kind, { force = false } = {}) {
  const query = signedQuery(kind, user);
  if (!token || !query) throw new GitHubError('Connect GitHub to view this section.', { kind: 'auth' });
  if (signedToken !== token) { signedSections.clear(); signedToken = token; }
  const key = kind + ':' + user.toLowerCase();
  const current = signedSections.get(key);
  const hit = current?.hit;
  if (current?.pending) return current.pending;
  if (fresh(hit, force ? MIN_MANUAL_GAP : EVENTS_TTL)) return hit;
  const entry = { hit };
  const params = new URLSearchParams({ q: query, per_page: '5', sort: 'updated', order: 'desc' });
  entry.pending = api('/search/issues?' + params, { token }).then((data) => {
    entry.hit = {
      items: (data.items || []).map(mapSignedResult).filter(Boolean),
      total: data.total_count,
      incomplete: data.incomplete_results,
      at: Date.now(),
    };
    return entry.hit;
  }).catch((error) => {
    if (hit && error.kind !== 'auth') return { ...hit, error: error.message };
    throw error;
  }).finally(() => { entry.pending = null; });
  signedSections.set(key, entry);
  return entry.pending;
}

/* ---------- small helpers for drawing ---------- */
export function streakOf(days, now = Date.now()) {
  let i = days.length - 1;
  if (i < 0) return 0;
  const today = Math.floor(now / 86400000) * 86400000;
  if (days[i].date) {
    while (i >= 0 && Date.parse(days[i].date + 'T00:00:00Z') > today) i--;
    if (i < 0) return 0;
    const latest = Date.parse(days[i].date + 'T00:00:00Z');
    if (latest < today - 86400000) return 0;
    if (!days[i].level && latest === today) {
      i--;
      if (i < 0 || Date.parse(days[i].date + 'T00:00:00Z') !== today - 86400000) return 0;
    }
  } else if (!days[i].level) i--; // date-free input used by legacy callers
  let n = 0, previous;
  for (; i >= 0 && days[i].level; i--) {
    const next = Date.parse(days[i].date + 'T00:00:00Z');
    if (Number.isFinite(previous) && previous - next !== 86400000) break;
    previous = next;
    n++;
  }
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
