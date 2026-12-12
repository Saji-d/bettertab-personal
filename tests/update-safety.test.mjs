// The three release fixes: Prime Video storefronts, unknown widgets, and a staged update.
// v1 (already released) installs the first zip and checks the manifest name and version.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

if (typeof globalThis.addEventListener !== 'function') globalThis.addEventListener = () => {};
if (typeof globalThis.window === 'undefined') globalThis.window = { addEventListener() {} };
if (typeof globalThis.matchMedia !== 'function') globalThis.matchMedia = () => ({ matches: false });

const { commitFiles } = await import('../js/updater.js');
const { pickReleaseZip, isReleaseZip, compareVersions, RELEASE_ZIP } = await import('../js/updates.js');

const enc = new TextEncoder();
const manifest = (version) => JSON.stringify({ name: 'BetterTab', version });
const zip = (name, tag = 'v9') => `https://github.com/rahul-codes-insta/better-tab/releases/download/${tag}/${name}`;

function toBytes(data) {
  if (typeof data === 'string') return enc.encode(data);
  if (data instanceof Uint8Array) return data.slice();
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  throw new Error('unsupported write');
}

/** A tiny stand-in for the folder picker: files and nested folders, writes finish on close(). */
function makeFs() {
  const log = [];
  function makeDir(prefix) {
    const entries = new Map();
    return {
      async getDirectoryHandle(name, opts = {}) {
        const hit = entries.get(name);
        if (hit?.kind === 'dir') return hit.handle;
        if (hit) throw new DOMException('not a directory', 'TypeMismatchError');
        if (!opts.create) throw new DOMException('not found', 'NotFoundError');
        const handle = makeDir(prefix ? `${prefix}/${name}` : name);
        entries.set(name, { kind: 'dir', handle });
        return handle;
      },
      async getFileHandle(name, opts = {}) {
        const hit = entries.get(name);
        if (hit?.kind === 'file') return hit.handle;
        if (hit) throw new DOMException('not a file', 'TypeMismatchError');
        if (!opts.create) throw new DOMException('not found', 'NotFoundError');
        const full = prefix ? `${prefix}/${name}` : name;
        const handle = {
          bytes: new Uint8Array(),
          failClose: name === 'boom.js',
          async getFile() {
            const bytes = handle.bytes;
            return {
              async text() { return new TextDecoder().decode(bytes); },
              async arrayBuffer() { return bytes.slice().buffer; },
            };
          },
          async createWritable() {
            let next = null;
            return {
              async write(data) { next = toBytes(data); },
              async close() {
                if (handle.failClose) { handle.failClose = false; throw new Error('disk full'); }
                if (next) handle.bytes = next;
                log.push(full);
              },
              async abort() { next = null; },
            };
          },
        };
        entries.set(name, { kind: 'file', handle });
        return handle;
      },
      async removeEntry(name) {
        if (!entries.has(name)) throw new DOMException('not found', 'NotFoundError');
        entries.delete(name);
      },
      names: () => [...entries.keys()],
    };
  }
  return { root: makeDir(''), log };
}

async function seed(root, path, text) {
  const parts = path.split('/');
  let d = root;
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
  const f = await d.getFileHandle(parts.at(-1), { create: true });
  f.bytes = enc.encode(text);
  return f;
}
async function textAt(root, path) {
  const parts = path.split('/');
  let d = root;
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
  return (await (await d.getFileHandle(parts.at(-1))).getFile()).text();
}
const filesOf = (entries) => new Map(entries.map(([path, text]) => [path, enc.encode(text)]));

test('v1 can still install BetterTab.zip, and a later update prefers that name', () => {
  const published = zip('BetterTab.zip', 'v1');
  // The check shipped in v1: a zip URL under this repo's releases.
  const v1Accepts = (u) => typeof u === 'string'
    && u.startsWith('https://github.com/rahul-codes-insta/better-tab/releases/download/')
    && /\.zip$/i.test(u);
  assert.equal(RELEASE_ZIP, 'BetterTab.zip');
  assert.equal(v1Accepts(published), true);
  assert.equal(isReleaseZip(published), true);
  assert.equal(isReleaseZip(zip('Source.zip')), false);
  assert.equal(isReleaseZip('https://example.com/BetterTab.zip'), false);
  assert.equal(pickReleaseZip([
    { name: 'Source.zip', browser_download_url: zip('Source.zip') },
    { name: 'BetterTab.zip', browser_download_url: zip('BetterTab.zip', 'v1.0.1') },
  ]), zip('BetterTab.zip', 'v1.0.1'));
  assert.equal(pickReleaseZip([{ name: 'Source.zip', browser_download_url: zip('Source.zip') }]), null);
  assert.equal(compareVersions('v1', '1.0.0'), 0);
  assert.equal(compareVersions('1', '1.0.0'), 0);
  assert.ok(compareVersions('1.0.1', '1.0.0') > 0);

  const man = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.equal(man.name, 'BetterTab');
  assert.match(man.version, /^\d+(\.\d+){0,3}$/);
});

test('Prime Video matches cover watched storefronts and not other Amazon pages', () => {
  const man = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  const prime = man.content_scripts.find((s) => (s.js || []).includes('js/watch-prime.js'));
  const hosts = ['amazon.ca', 'amazon.com.au', 'amazon.com.mx', 'amazon.co.jp', 'amazon.fr', 'amazon.es', 'amazon.it', 'amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.in'];
  for (const host of hosts) {
    assert.ok(prime.matches.some((m) => m === `*://*.${host}/gp/video/*`), host);
  }
  assert.ok(prime.matches.includes('*://*.primevideo.com/*'));
  for (const m of prime.matches) {
    assert.ok(m.includes('primevideo.com') || m.includes('/gp/video/'), m);
    assert.equal(m.includes('*://*.amazon.com/*'), false);
  }
});

test('a failed staging write does not touch the installed files', async () => {
  const { root, log } = makeFs();
  await seed(root, 'manifest.json', manifest('1.0.0'));
  await seed(root, 'js/app.js', 'old');
  await seed(root, 'keep.txt', 'stay');
  const files = filesOf([
    ['js/app.js', 'new'],
    ['js/boom.js', 'nope'],
    ['manifest.json', manifest('1.0.1')],
  ]);
  await assert.rejects(commitFiles(root, files), /left as it was/);
  assert.equal(await textAt(root, 'manifest.json'), manifest('1.0.0'));
  assert.equal(await textAt(root, 'js/app.js'), 'old');
  assert.equal(await textAt(root, 'keep.txt'), 'stay');
  assert.equal(root.names().includes('.bettertab-staging'), false);
  assert.equal(root.names().includes('.bettertab-backup'), false);
  assert.ok(log.every((p) => p.startsWith('.bettertab-staging/')));
});

test('a failed swap puts the previous files back and does not leave a new file behind', async () => {
  const { root, log } = makeFs();
  const liveManifest = await seed(root, 'manifest.json', manifest('1.0.0'));
  liveManifest.failClose = true;
  await seed(root, 'js/app.js', 'old');
  await seed(root, 'keep.txt', 'stay');
  const files = filesOf([
    ['js/app.js', 'new'],
    ['js/extra.js', 'extra'],
    ['manifest.json', manifest('1.0.1')],
    ['../secret', 'nope'],
  ]);
  await assert.rejects(commitFiles(root, files), /left as it was/);
  assert.equal(await textAt(root, 'manifest.json'), manifest('1.0.0'));
  assert.equal(await textAt(root, 'js/app.js'), 'old');
  assert.equal(await textAt(root, 'keep.txt'), 'stay');
  await assert.rejects(textAt(root, 'js/extra.js'));
  assert.equal(root.names().includes('secret'), false);
  assert.equal(root.names().includes('..'), false);
  assert.equal(root.names().includes('.bettertab-staging'), false);
  assert.equal(root.names().includes('.bettertab-backup'), false);
  const liveWrites = log.filter((p) => !p.startsWith('.bettertab-'));
  assert.equal(liveWrites.includes('manifest.json'), false);
});

test('a finished staging write is swapped in, manifest last, and extra files stay', async () => {
  const { root, log } = makeFs();
  await seed(root, 'manifest.json', manifest('1.0.0'));
  await seed(root, 'js/app.js', 'old');
  await seed(root, 'keep.txt', 'stay');
  const files = filesOf([
    ['manifest.json', manifest('1.0.1')],
    ['js/app.js', 'new'],
    ['js/extra.js', 'extra'],
  ]);
  await commitFiles(root, files);
  assert.equal(await textAt(root, 'manifest.json'), manifest('1.0.1'));
  assert.equal(await textAt(root, 'js/app.js'), 'new');
  assert.equal(await textAt(root, 'js/extra.js'), 'extra');
  assert.equal(await textAt(root, 'keep.txt'), 'stay');
  assert.equal(root.names().includes('.bettertab-staging'), false);
  assert.equal(root.names().includes('.bettertab-backup'), false);
  const stagedManifest = log.indexOf('.bettertab-staging/manifest.json');
  const liveWrites = log.filter((p) => !p.startsWith('.bettertab-'));
  const firstLive = log.findIndex((p) => !p.startsWith('.bettertab-'));
  assert.ok(stagedManifest !== -1 && firstLive !== -1 && stagedManifest < firstLive);
  assert.equal(liveWrites.at(-1), 'manifest.json');
  assert.ok(liveWrites.indexOf('js/app.js') < liveWrites.indexOf('manifest.json'));
});

test('an unknown widget type is ignored and v1 widget types still count as known', async () => {
  const { WIDGET_TYPES } = await import('../js/widgets.js');
  // Same rule as backup import and boot: a known type is kept, anything else is skipped.
  const keep = (w) => !!(w && typeof w === 'object' && typeof w.id === 'string' && typeof w.type === 'string' && WIDGET_TYPES[w.type]);
  const v1 = ['todo', 'worldclock', 'folder', 'pinterest', 'pomodoro', 'notes', 'capture', 'calendar', 'agenda', 'github', 'forecast', 'gitlab', 'jira', 'gaccounts'];
  const widgets = [
    ...v1.map((type) => ({ id: type, type, data: { title: type } })),
    { id: 'x', type: 'nope', data: {} },
    { id: 'y' },
  ];
  const kept = widgets.filter(keep);
  assert.deepEqual(kept.map((w) => w.type), v1);
  for (const type of v1) assert.equal(typeof WIDGET_TYPES[type].mount, 'function');
  assert.equal(WIDGET_TYPES.nope, undefined);
});
