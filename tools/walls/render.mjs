import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
import { WALLPAPERS } from '../../js/wallpapers-catalog.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const scratch = await mkdtemp(join(tmpdir(), 'bettertab-wallpapers-'));
const chromeBinary = '/opt/google/chrome/google-chrome';
const port = process.env.BETTERTAB_WALLS_PORT || '8851';
const url = `http://127.0.0.1:${port}/tools/walls/preview.html`;
const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
let chrome;
let socket;
let browserSocket;

function send(method, params = {}, connection = socket) {
  const id = ++send.id;
  return new Promise((resolve, reject) => {
    function receive({ data }) {
      const message = JSON.parse(data);
      if (message.id !== id) return;
      connection.removeEventListener('message', receive);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    }
    connection.addEventListener('message', receive);
    connection.send(JSON.stringify({ id, method, params }));
  });
}
send.id = 0;

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}

async function waitFor(read) {
  for (let tries = 0; tries < 100; tries++) {
    const value = await Promise.resolve().then(read).catch(() => null);
    if (value) return value;
    await delay(100);
  }
  throw new Error('Local preview did not become ready');
}

async function proof(mode, path, width) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1500, height: mode === 'depth' ? 400 : 1320, deviceScaleFactor: 1, mobile: false,
  });
  await evaluate(`proof(${JSON.stringify(mode)}, ${width})`);
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
  await writeFile(path, Buffer.from(data, 'base64'));
}

async function generate(ids) {
  for (const id of ids) assert(WALLPAPERS.some((wall) => wall.id === id), `Unknown wallpaper: ${id}`);
  const budgets = { 1920: 250_000, 2560: 450_000, 3840: 900_000, 480: 30_000 };
  for (const wallpaper of WALLPAPERS.filter((wall) => !ids.length || ids.includes(wall.id))) {
    for (const width of [1920, 2560, 3840, 480]) {
      const depth = Boolean(wallpaper.fg && width !== 480);
      const paths = [wallpaper.files[width] || wallpaper.thumb, depth && wallpaper.fg[width]];
      const budget = budgets[width];
      let files;
      for (const quality of [0.90, 0.85, 0.80, 0.75, 0.70, 0.65]) {
        const { bg, fg } = await evaluate(`renderWallpaper(${JSON.stringify(wallpaper.id)}, ${width}, ${Boolean(wallpaper.fg)}, ${quality}, ${depth})`);
        files = [bg, fg].filter(Boolean).map(data => Buffer.from(data, 'base64'));
        if (files.every(file => file.byteLength <= budget)) break;
      }
      assert(files.every(file => file.byteLength <= budget), `Budget exceeded for ${wallpaper.id} at ${width}`);
      await Promise.all(files.map((file, index) => writeFile(join(root, paths[index]), file)));
      console.log(wallpaper.id, width, files.map(file => file.byteLength).join(' / '));
    }
  }
}

async function benchmark() {
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Performance.enable');
  const stats = async () => {
    const { metrics } = await send('Performance.getMetrics');
    const { processInfo } = await send('SystemInfo.getProcessInfo', {}, browserSocket);
    return {
      ...Object.fromEntries(metrics.map(({ name, value }) => [name, value])),
      cpuSeconds: processInfo.reduce((total, process) => total + process.cpuTime, 0),
    };
  };
  async function sample(seconds) {
    const count = await evaluate('window.wallpaperFrameCount || 0');
    const before = await stats();
    await delay(seconds * 1000);
    const after = await stats();
    const frames = (await evaluate('window.wallpaperFrameCount || 0')) - count;
    return {
      fps: +(frames / seconds).toFixed(1),
      chromeCpuPercent: +((after.cpuSeconds - before.cpuSeconds) * 100 / seconds).toFixed(2),
      taskMsPerSecond: +((after.TaskDuration - before.TaskDuration) * 1000 / seconds).toFixed(2),
      scriptMsPerSecond: +((after.ScriptDuration - before.ScriptDuration) * 1000 / seconds).toFixed(2),
    };
  }
  await evaluate("showAnimationBackdrop('grid-drift')");
  await delay(750);
  console.log('idle', await sample(5));
  for (const { animated } of WALLPAPERS.filter(wallpaper => wallpaper.animated)) {
    const size = await evaluate(`animationProof('${animated}')`);
    await delay(750);
    const measured = await sample(5);
    assert(measured.fps > 10 && measured.fps <= 30);
    console.log(animated, size, measured);

    // Simulate the browser updating document.hidden and firing visibilitychange.
    await evaluate("Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))");
    assert.equal((await sample(1)).fps, 0);
    await evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))");
    assert((await sample(1)).fps > 10);

    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await delay(200);
    assert.equal((await sample(1)).fps, 0);
    await send('Emulation.setEmulatedMedia', { features: [] });
    assert((await sample(1)).fps > 10);
    await evaluate('stopWallpaper()');
    assert.equal((await sample(1)).fps, 0);
  }
  console.log('Visibility pause and resume, reduced motion, and stop passed for both animations.');
}

try {
  await waitFor(async () => {
    if (server.exitCode !== null) throw new Error('Preview server exited');
    const response = await fetch(url);
    return response.ok;
  });
  chrome = spawn(chromeBinary, [
    '--headless=new', '--no-sandbox', '--disable-extensions', '--no-first-run',
    '--disable-background-networking', '--remote-debugging-port=0', `--user-data-dir=${scratch}`, url,
  ], { cwd: root, stdio: 'ignore' });
  const [debuggingPort, browserPath] = (await waitFor(() => readFile(join(scratch, 'DevToolsActivePort'), 'utf8'))).trim().split('\n');
  const target = await waitFor(async () => {
    const response = await fetch(`http://127.0.0.1:${debuggingPort}/json/list`);
    return (await response.json()).find(page => page.url === url);
  });
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await once(socket, 'open');
  await waitFor(() => evaluate("typeof window.proof === 'function'"));

  const [mode = 'generate', path, width = '1920'] = process.argv.slice(2);
  switch (mode) {
    case 'generate': await generate(process.argv.slice(3)); break;
    case 'benchmark':
      browserSocket = new WebSocket(`ws://127.0.0.1:${debuggingPort}${browserPath}`);
      await once(browserSocket, 'open');
      await benchmark();
      break;
    case 'draft':
    case 'final':
    case 'depth': await proof(mode, path || join(root, `tools/walls/${mode}.jpg`), Number(width)); break;
    default: throw new Error(`Unknown mode: ${mode}`);
  }
} finally {
  socket?.close();
  browserSocket?.close();
  if (chrome?.exitCode === null) {
    chrome.kill();
    await once(chrome, 'exit');
  }
  server.kill();
  await rm(scratch, { recursive: true, force: true, maxRetries: 5 });
}
