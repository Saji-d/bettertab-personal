// "Update now": installs a new release straight from GitHub, for BetterTab loaded with
// "Load unpacked" (the browser doesn't update those by itself).
//
//  1. The first time, you pick the BetterTab folder and allow BetterTab to edit it (browsers never
//     let a page change files without that). The folder is remembered; the browser may ask to
//     allow editing again on a later update.
//  2. The release's zip is downloaded from GitHub and unpacked here, in the browser.
//  3. Its files are written into a staging folder. Only once that write finishes are they swapped
//     into the live folder (manifest.json last). A failed update leaves the installed files as they were.
//     Then BetterTab reloads itself.
//
// Your settings, notes and wallpapers live in the browser, not the folder, so they stay.
// Safety checks: the folder must be the BetterTab that's running (same name and version), it must
// not be a code project (no .git), and the zip must hold BetterTab at the release's version.
//
// Not for a store install: the Chrome Web Store doesn't allow extensions to replace their own code.
import { unzip } from './unzip.js';
import { compareVersions, currentVersion, freshRelease, isReleaseZip } from './updates.js';
import * as store from './store.js';

const DB = 'bettertab-updater', STORE = 'handles', KEY = 'folder';
export const JUST_UPDATED = 'upd:just';

/** True where "Update now" can work: an extension page in a browser with folder access. */
export const canUpdateInPlace = () => typeof window.showDirectoryPicker === 'function' && !!globalThis.chrome?.runtime?.reload;

/* ---------- the remembered folder (a handle kept in IndexedDB) ---------- */
function db() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function idb(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode), req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { d.close(); resolve(req?.result); };
    tx.onerror = () => { d.close(); reject(tx.error); };
  });
}
const savedFolder = () => idb('readonly', (s) => s.get(KEY)).catch(() => null);
const saveFolder = (h) => idb('readwrite', (s) => s.put(h, KEY));
export const forgetFolder = () => idb('readwrite', (s) => s.delete(KEY));
export async function folderName() { return (await savedFolder())?.name || ''; }

async function readText(dir, name) {
  try { return await (await (await dir.getFileHandle(name)).getFile()).text(); } catch { return null; }
}
async function hasEntry(dir, name) {
  try { await dir.getDirectoryHandle(name); return true; } catch { /* not a folder */ }
  try { await dir.getFileHandle(name); return true; } catch { return false; }
}

/** Is this the folder the running BetterTab is loaded from? Throws a message for the person if not. */
async function checkFolder(dir) {
  if (await hasEntry(dir, '.git')) throw new Error('That folder is a code project (it has .git). Update it with git instead, or pick the folder you installed BetterTab from.');
  let m = null;
  try { m = JSON.parse(await readText(dir, 'manifest.json')); } catch { /* not readable */ }
  if (!m || m.name !== 'BetterTab') throw new Error('That isn’t the BetterTab folder. Pick the folder that has BetterTab’s manifest.json in it.');
  const mine = await currentVersion();
  if (compareVersions(m.version, mine) !== 0) throw new Error(`That folder has BetterTab ${m.version}, but ${mine} is running. Pick the folder BetterTab is loaded from (see Details on the extensions page).`);
}

/** The BetterTab folder, with permission to edit it. Must start from a click (the browser asks).
    beforePick: shown before the folder picker opens (says which folder to choose); false cancels. */
async function folderToUpdate(beforePick) {
  let dir = await savedFolder();
  if (dir) {
    const perm = await dir.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted' && (await dir.requestPermission({ mode: 'readwrite' })) !== 'granted') dir = null;
    if (dir) {
      try { await checkFolder(dir); return dir; } catch { dir = null; } // moved or replaced: ask again
    }
  }
  if (beforePick && !(await beforePick())) throw new DOMException('Cancelled', 'AbortError');
  dir = await window.showDirectoryPicker({ id: 'bettertab', mode: 'readwrite' });
  await checkFolder(dir);
  await saveFolder(dir);
  return dir;
}

/* ---------- download, unpack, write ---------- */
async function download(url, onProgress) {
  const r = await fetch(url, { credentials: 'omit', cache: 'no-store' });
  if (!r.ok) throw new Error(`Couldn’t download the update (${r.status}).`);
  const total = +r.headers.get('content-length') || 0;
  if (!r.body || !total) return r.arrayBuffer();
  const reader = r.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    onProgress?.(got / total);
  }
  return new Blob(parts).arrayBuffer();
}

/** The zip's files with its top folder ("BetterTab/…") taken off. */
export function stripTop(files) {
  const names = [...files.keys()];
  const top = names.length && names.every((n) => n.includes('/')) ? names[0].split('/')[0] + '/' : '';
  if (!top || !names.every((n) => n.startsWith(top))) return files;
  return new Map(names.map((n) => [n.slice(top.length), files.get(n)]));
}

// Hidden folders used only while installing. They are removed when the update finishes or fails.
const STAGING = '.bettertab-staging';
const BACKUP = '.bettertab-backup';

/** Path segments inside the BetterTab folder, or null when the path could leave it. */
function partsOf(path) {
  const parts = String(path).split('/').filter(Boolean);
  if (!parts.length || parts.some((p) => p === '.' || p === '..')) return null;
  return parts;
}
async function discard(dir, name) {
  try { await dir.removeEntry(name, { recursive: true }); } catch { /* not there */ }
}
async function subdir(dir, parts, create) {
  let d = dir;
  for (const p of parts) d = await d.getDirectoryHandle(p, { create });
  return d;
}
async function hasFile(dir, parts) {
  try {
    await (await subdir(dir, parts.slice(0, -1), false)).getFileHandle(parts.at(-1));
    return true;
  } catch { return false; }
}
async function readBytes(dir, parts) {
  const fh = await (await subdir(dir, parts.slice(0, -1), false)).getFileHandle(parts.at(-1));
  return new Uint8Array(await (await fh.getFile()).arrayBuffer());
}
async function removeFile(dir, parts) {
  await (await subdir(dir, parts.slice(0, -1), false)).removeEntry(parts.at(-1));
}
/** Replace one file only when close() finishes, so a failed write keeps the previous bytes. */
async function writeBytes(dir, parts, bytes) {
  const existed = await hasFile(dir, parts);
  const parent = await subdir(dir, parts.slice(0, -1), true);
  const fh = await parent.getFileHandle(parts.at(-1), { create: true });
  let w;
  try {
    w = await fh.createWritable();
    await w.write(bytes);
    await w.close();
  } catch (err) {
    if (w) await w.abort?.().catch(() => {});
    // getFileHandle({ create: true }) already made an empty file. If this was new and the
    // writable never finished, remove it. If it cannot be removed, the caller must not claim
    // the folder was left unchanged.
    if (!existed) {
      try { await parent.removeEntry(parts.at(-1)); }
      catch {
        const fail = new Error('The new file could not be removed.');
        fail.incomplete = true;
        throw fail;
      }
    }
    throw err;
  }
}
const samePath = (a, b) => a.length === b.length && a.every((p, i) => p === b[i]);

// One install at a time across open new tabs. The lock covers the swap and its cleanup,
// so one tab cannot delete the staging or backup folder another tab is still using.
const UPDATE_LOCK = 'bettertab-update';
export function withUpdateLock(fn, locks = globalThis.navigator?.locks) {
  if (!locks?.request) return fn();
  return locks.request(UPDATE_LOCK, fn);
}

/** Write files (path → bytes) into dir, making folders as needed. manifest.json goes last. */
export async function writeFiles(dir, files, onProgress) {
  const order = [...files.keys()].filter((n) => n !== 'manifest.json' && partsOf(n));
  if (files.has('manifest.json') && partsOf('manifest.json')) order.push('manifest.json');
  let i = 0;
  for (const path of order) {
    const parts = partsOf(path);
    await writeBytes(dir, parts, files.get(path));
    onProgress?.(++i / order.length);
  }
}

/**
 * Write the release into a staging folder, and only then swap it into the live folder.
 * If the staging write fails, the live folder is not touched. If the swap fails, the
 * previous files are put back, so old and new copies are not mixed.
 */
export async function commitFiles(dir, files, onProgress) {
  const paths = [...files.keys()].map(partsOf).filter(Boolean);
  const order = [...paths.filter((p) => !(p.length === 1 && p[0] === 'manifest.json')), ...paths.filter((p) => p.length === 1 && p[0] === 'manifest.json')];
  await discard(dir, STAGING);
  await discard(dir, BACKUP);
  const staging = await dir.getDirectoryHandle(STAGING, { create: true });
  const leftAsItWas = 'The update didn’t finish writing. Installed BetterTab was left as it was.';
  try {
    await writeFiles(staging, files, (f) => onProgress?.(f * 0.85));
    const staged = await readText(staging, 'manifest.json');
    const expected = files.has('manifest.json') ? new TextDecoder().decode(files.get('manifest.json')) : '';
    let parsed = null;
    try { parsed = JSON.parse(staged); } catch { /* checked below */ }
    if (!staged || staged !== expected || !parsed || parsed.name !== 'BetterTab') throw new Error(leftAsItWas);
  } catch (err) {
    await discard(dir, STAGING);
    if (err instanceof Error && err.message === leftAsItWas) throw err;
    throw new Error(leftAsItWas);
  }
  const backup = await dir.getDirectoryHandle(BACKUP, { create: true });
  const had = [];
  const placed = [];
  try {
    for (const parts of paths) {
      if (await hasFile(dir, parts)) {
        await writeBytes(backup, parts, await readBytes(dir, parts));
        had.push(parts);
      }
    }
    let n = 0;
    for (const parts of order) {
      await writeBytes(dir, parts, await readBytes(staging, parts));
      placed.push(parts);
      onProgress?.(0.85 + (++n / order.length) * 0.15);
    }
  } catch (err) {
    let undone = !err?.incomplete;
    try {
      for (const parts of placed) {
        if (had.some((p) => samePath(p, parts))) await writeBytes(dir, parts, await readBytes(backup, parts));
        else await removeFile(dir, parts);
      }
    } catch {
      undone = false;
    }
    if (!undone) throw new Error('The update stopped halfway and could not be undone. Download BetterTab.zip and replace the folder by hand.');
    await discard(dir, STAGING);
    await discard(dir, BACKUP);
    throw new Error('The update didn’t finish installing. Installed BetterTab was left as it was.');
  }
  await discard(dir, STAGING).catch(() => {});
  await discard(dir, BACKUP).catch(() => {});
}

/**
 * Install release rel ({ version, download }). onStep(text, fraction) reports progress
 * (fraction 0–1 of the whole update, or null while waiting on you).
 * Resolves just before BetterTab reloads itself; throws an Error with a message for the person.
 */
export async function installUpdate(rel, onStep = () => {}, { beforePick } = {}) {
  if (!canUpdateInPlace()) throw new Error('This browser can’t update BetterTab in place. Use Download instead.');
  // Never install from a saved record (it could have come from an imported file): ask GitHub now,
  // and only accept a zip from this repository's own releases.
  onStep('Checking GitHub…', null);
  rel = await freshRelease().catch(() => null);
  if (!rel) throw new Error('Couldn’t reach GitHub to check the release. Try again in a moment.');
  if (!isReleaseZip(rel.download)) throw new Error('This release has no BetterTab zip to install. Use Download instead.');
  if (compareVersions(rel.version, await currentVersion()) <= 0) throw new Error('You already have the latest version.');
  onStep('Choose your BetterTab folder…', null);
  const dir = await folderToUpdate(beforePick);
  onStep('Downloading…', 0);
  const buf = await download(rel.download, (f) => onStep(`Downloading… ${Math.round(f * 100)}%`, f * 0.7));
  onStep('Unpacking…', 0.72);
  const files = stripTop(await unzip(buf));
  let m = null;
  try { m = JSON.parse(new TextDecoder().decode(files.get('manifest.json'))); } catch { /* checked below */ }
  if (!m || m.name !== 'BetterTab') throw new Error('The download isn’t a BetterTab release.');
  if (compareVersions(m.version, await currentVersion()) <= 0) throw new Error(`The download is BetterTab ${m.version}, which isn’t newer than what you have.`);
  if (compareVersions(m.version, rel.version) !== 0) throw new Error('The download doesn’t match the release on GitHub. Use Download instead.');
  onStep('Installing…', 0.75);
  if (globalThis.navigator?.locks?.query) {
    const { held } = await navigator.locks.query();
    if (held?.some((l) => l.name === UPDATE_LOCK)) onStep('Waiting for the other update to finish…', null);
  }
  await withUpdateLock(async () => {
    // Another tab may have finished while this one was downloading. The folder on disk is what
    // matters: the running manifest does not change until reload.
    let disk = null;
    try { disk = JSON.parse(await readText(dir, 'manifest.json')); } catch { /* checked below */ }
    const mine = await currentVersion();
    if (!disk || disk.name !== 'BetterTab' || compareVersions(disk.version, mine) !== 0) {
      throw new Error('The BetterTab folder changed while this update was downloading. Try again.');
    }
    if (compareVersions(m.version, disk.version) <= 0) throw new Error('You already have the latest version.');
    await commitFiles(dir, files, (f) => onStep(`Installing… ${Math.round(f * 100)}%`, 0.75 + f * 0.25));
    await store.set({ [JUST_UPDATED]: m.version }); // the next new tab says "Updated to …"
    onStep('Restarting BetterTab…', 1);
    await new Promise((resolve) => setTimeout(() => { try { chrome.runtime.reload(); } finally { resolve(); } }, 600));
  });
}
