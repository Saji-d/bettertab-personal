// "A new version is out": once a day BetterTab asks GitHub for the latest release and, when it's
// newer than the version installed, the new tab shows a small notice with What's new and Download.
// It can only tell you: an extension loaded with "Load unpacked" isn't updated by the browser.
//
// The only request is to api.github.com (public, no sign-in), and it sends nothing about you.
// Versions compare by their numbers: manifest "1.0.0" vs a release tagged "v1" or "v1.0.0".
import * as store from './store.js';
import { note } from './quiet-errors.js';

export const REPO = 'rahul-codes-insta/better-tab';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const PAGES = `https://github.com/${REPO}/releases`;
// The zip this repository publishes. v1 installs whichever asset is named like a zip and
// listed first; that release file is BetterTab.zip. Ask for it by name so a second zip
// uploaded ahead of it is not what gets installed.
export const RELEASE_ZIP = 'BetterTab.zip';
const zipFileName = (u) => {
  try { return new URL(u).pathname.split('/').pop().toLowerCase(); } catch { return ''; }
};
// Update now installs only BetterTab.zip from this repository's own releases, never another address.
export const isReleaseZip = (u) => typeof u === 'string' && u.startsWith(`${PAGES}/download/`) && zipFileName(u) === RELEASE_ZIP.toLowerCase();
/** The BetterTab.zip download on a GitHub release, or null when that asset isn't there. */
export function pickReleaseZip(assets) {
  const want = RELEASE_ZIP.toLowerCase();
  for (const a of assets || []) {
    if (typeof a?.name === 'string' && a.name.toLowerCase() === want && isReleaseZip(a.browser_download_url)) return a.browser_download_url;
  }
  return null;
}
const isReleasePage = (u) => typeof u === 'string' && (u === PAGES || u.startsWith(`${PAGES}/`));
const VERSION = /^\d+(\.\d+){0,3}$/;
/** A release record we're willing to show and install from, or null. */
function clean(rel) {
  if (!rel || typeof rel !== 'object' || !VERSION.test(String(rel.version || ''))) return null;
  return {
    version: String(rel.version),
    title: String(rel.title || `BetterTab ${rel.version}`).slice(0, 80),
    notes: isReleasePage(rel.notes) ? rel.notes : PAGES,
    download: isReleaseZip(rel.download) ? rel.download : (isReleasePage(rel.download) ? rel.download : PAGES),
  };
}
const KEY = 'upd:last';            // { at, latest } — the last check, so it runs once a day
const DISMISSED = 'upd:dismissed'; // the version whose notice you closed
const DAY = 24 * 60 * 60 * 1000;

/** The installed version, from the manifest. */
export async function currentVersion() {
  try { if (globalThis.chrome?.runtime?.getManifest) return chrome.runtime.getManifest().version; } catch { /* not an extension page */ }
  try { return (await (await fetch('manifest.json', { cache: 'no-store' })).json()).version; } catch { return '0'; }
}

const parts = (v) => String(v || '').replace(/^v/i, '').split(/[.-]/).map((n) => parseInt(n, 10) || 0);
/** > 0 when a is newer than b. "v1" equals "1.0.0". */
export function compareVersions(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length, 3); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d;
  }
  return 0;
}

async function latestRelease() {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' }, credentials: 'omit', cache: 'no-store', signal: ctrl.signal });
    if (!r.ok) throw new Error('GitHub releases ' + r.status);
    const j = await r.json();
    const zip = pickReleaseZip(j.assets);
    return clean({ version: String(j.tag_name || '').replace(/^v/i, ''), title: j.name || j.tag_name, notes: j.html_url, download: zip || j.html_url });
  } finally {
    clearTimeout(t);
  }
}

/**
 * The newer release, or null when you're up to date (or it's switched off / dismissed).
 * Asks GitHub at most once a day unless force is set (Settings → About → Check now).
 */
export async function checkForUpdate({ force = false, ignoreDismissed = false } = {}) {
  const got = await store.get([KEY, DISMISSED]);
  // The saved record is only trusted if it looks right and was saved in the last day (a date in
  // the future, or anything odd, means it didn't come from here: ask GitHub again).
  const at = Number(got[KEY]?.at) || 0;
  let latest = clean(got[KEY]?.latest);
  const stale = !latest || at > Date.now() + 60000 || Date.now() - at > DAY;
  if (force || stale) {
    try {
      latest = await latestRelease();
      await store.set({ [KEY]: { at: Date.now(), latest } });
    } catch (e) {
      note('update check failed', e);
      if (force) throw e;
    }
  }
  if (!latest?.version) return null;
  const mine = await currentVersion();
  if (compareVersions(latest.version, mine) <= 0) return null;
  if (!ignoreDismissed && got[DISMISSED] === latest.version) return null;
  return latest;
}

export const dismissUpdate = (version) => store.set({ [DISMISSED]: version });

/** The latest release straight from GitHub, ignoring anything saved (Update now uses this). */
export async function freshRelease() {
  const rel = await latestRelease();
  await store.set({ [KEY]: { at: Date.now(), latest: rel } });
  return rel;
}
