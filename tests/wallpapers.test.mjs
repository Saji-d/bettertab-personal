import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { WALLPAPERS } from '../js/wallpapers-catalog.js';

const budgets = { 480: 30_000, 1920: 250_000, 2560: 450_000, 3840: 900_000 };
const widths = [1920, 2560, 3840];

function webpInfo(bytes) {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  switch (bytes.toString('ascii', 12, 16)) {
    case 'VP8X':
      return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1, Boolean(bytes[20] & 0x10)];
    case 'VP8 ':
      assert.equal(bytes.readUIntLE(23, 3), 0x2a019d);
      return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff, false];
    case 'VP8L': {
      assert.equal(bytes[20], 0x2f);
      const info = bytes.readUInt32LE(21);
      return [(info & 0x3fff) + 1, ((info >>> 14) & 0x3fff) + 1, Boolean(info & 0x10000000)];
    }
    default:
      assert.fail('Unsupported WebP chunk');
  }
}

async function check(path, width, alpha = false) {
  assert.match(path, /^assets\/walls\/[a-z0-9-]+\.webp$/);
  const bytes = await readFile(new URL('../' + path, import.meta.url));
  assert(bytes.length <= budgets[width], `${path} is ${bytes.length} bytes (budget ${budgets[width]})`);
  assert.deepEqual(webpInfo(bytes), [width, width * 9 / 16, alpha], path);
}

test('wallpaper catalog has stable, distinct IDs and complete coverage', () => {
  const ids = WALLPAPERS.map(wallpaper => wallpaper.id);
  assert(WALLPAPERS.length >= 12);
  assert.equal(new Set(ids).size, ids.length);
  assert(WALLPAPERS.filter(wallpaper => wallpaper.fg).length >= 3);
  assert(new Set(WALLPAPERS.map(wallpaper => wallpaper.animated).filter(Boolean)).size >= 2);
  for (const wallpaper of WALLPAPERS) {
    assert.match(wallpaper.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert(wallpaper.name && wallpaper.category && wallpaper.mood);
    assert.equal(wallpaper.dark, true);
    assert.deepEqual(Object.keys(wallpaper.files).map(Number), widths);
    if (wallpaper.fg) assert.deepEqual(Object.keys(wallpaper.fg).map(Number), widths);
  }
});

for (const wallpaper of WALLPAPERS) {
  test(`${wallpaper.name} WebPs fit their dimensions, format, and byte budgets`, async () => {
    await check(wallpaper.thumb, 480);
    for (const width of widths) {
      await check(wallpaper.files[width], width);
      if (wallpaper.fg) await check(wallpaper.fg[width], width, true);
    }
  });
}
