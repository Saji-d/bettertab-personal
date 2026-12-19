const painters = {
  'grid-drift'(ctx, width, height, time) {
    const glow = ctx.createLinearGradient(0, height * 0.5, 0, height);
    glow.addColorStop(0, 'rgba(143, 174, 188, 0)');
    glow.addColorStop(0.65, 'rgba(143, 174, 188, 0.12)');
    glow.addColorStop(1, 'rgba(143, 174, 188, 0)');
    const phase = (time / 11000) % 1;
    ctx.beginPath();
    for (let line = 0; line < 7; line++) {
      const distance = (line + phase) / 7;
      const y = height * (0.5 + distance ** 2 * 0.55);
      ctx.moveTo(0, y + width * 0.025);
      ctx.quadraticCurveTo(width * 0.48, y - width * 0.045, width, y + width * 0.015);
    }
    ctx.strokeStyle = glow;
    ctx.lineWidth = 0.6;
    ctx.stroke();
  },
  'aurora-drift'(ctx, width, height, time) {
    const x = width * (0.62 + Math.sin(time / 17000) * 0.24);
    const y = height * (0.70 + Math.cos(time / 13000) * 0.09);
    const radius = Math.max(width, height) * 0.46;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, 'rgba(112, 146, 156, 0.16)');
    glow.addColorStop(0.52, 'rgba(100, 137, 149, 0.08)');
    glow.addColorStop(1, 'rgba(100, 137, 149, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  },
};

let dispose;

// The caller owns the canvas and positions it over the static wallpaper, below the clock.
export function start(canvas, id, { fps = 12 } = {}) {
  stop();
  if (!Object.hasOwn(painters, id) || !canvas?.getContext) return false;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const paint = painters[id];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const interval = 1000 / Math.min(30, Math.max(1, Number(fps) || 15));
  let timer;
  let elapsed = 0;
  let previous;
  let needsResize = true;

  function frame(now = performance.now()) {
    if (needsResize) {
      const width = canvas.clientWidth || 480;
      const height = canvas.clientHeight || 270;
      const scale = Math.min(1, 480 / width, 270 / height);
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      needsResize = false;
    }
    elapsed += now - previous;
    previous = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    paint(ctx, canvas.width, canvas.height, elapsed);
  }

  function sync() {
    clearInterval(timer);
    if (document.hidden || motion.matches) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    previous = performance.now();
    frame(previous);
    timer = setInterval(frame, Math.ceil(interval));
  }

  const resize = new ResizeObserver(() => { needsResize = true; });
  resize.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
  dispose = () => {
    clearInterval(timer);
    resize.disconnect();
    document.removeEventListener('visibilitychange', sync);
    motion.removeEventListener('change', sync);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
  sync();
  return !document.hidden && !motion.matches;
}

export function stop() {
  dispose?.();
  dispose = undefined;
}
