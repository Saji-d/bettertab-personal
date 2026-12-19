// The "personal premium" layer: greeting, seconds, motion level, accent colour, minimal mode,
// dock magnification and pointer parallax. Everything here is small, optional, and driven by
// settings; nothing runs continuously unless Motion is set to Enhanced.

/* ---------- greeting ---------- */
export function greetingFor(name, now = new Date()) {
  const h = now.getHours();
  const part = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const n = String(name || '').trim().slice(0, 32);
  return n ? `${part}, ${n}` : part;
}

/* ---------- accent: a muted tone taken from the wallpaper ---------- */
function rgbOf(hex) { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ''); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null; }
function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) {
    s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
/** Soft, never neon: saturation capped, lightness held where text and focus rings stay readable. */
export function mutedAccent(hex, fallback = '#8da4cf') {
  const rgb = rgbOf(hex);
  if (!rgb) return fallback;
  const [h, s] = toHsl(rgb);
  return `hsl(${Math.round(h)} ${Math.round(Math.min(s, 0.42) * 100)}% 70%)`;
}
export function applyAccent(hexOrNull, auto = true) {
  const root = document.documentElement.style;
  if (auto && hexOrNull) root.setProperty('--bt-accent', mutedAccent(hexOrNull));
  else root.removeProperty('--bt-accent');
}

/* ---------- style hooks ---------- */
export const MOTION_LEVELS = ['off', 'subtle', 'enhanced'];
const CLOCK_FONTS = {
  inter: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
  oswald: "Oswald, 'Bebas Neue', Impact, sans-serif",
  mono: "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace",
};
export const CLOCK_FONT_OPTIONS = [['inter', 'Inter'], ['oswald', 'Oswald'], ['mono', 'Mono']];

let systemMotion;
let parallaxEnabled = false;
function syncPointerEffects() {
  const { dataset, classList } = document.body;
  setParallax(parallaxEnabled && dataset.motion !== 'off');
  setDockFx(classList.contains('dock-magnify'), dataset.motion);
}
export function applyPremiumStyle(st) {
  if (!systemMotion) {
    systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
    systemMotion.addEventListener('change', syncPointerEffects);
  }
  const b = document.body, root = document.documentElement.style;
  const level = MOTION_LEVELS.includes(st.motion) ? st.motion : 'subtle';
  b.dataset.motion = level;
  b.classList.toggle('minimal', !!st.minimal);
  b.classList.toggle('no-greeting', st.showGreeting === false);
  b.classList.toggle('dock-magnify', st.dockMagnify !== false && level !== 'off');
  b.classList.toggle('dock-autohide', !!st.dockAutoHide);
  root.setProperty('--clock-font', CLOCK_FONTS[st.clockFont] || CLOCK_FONTS.inter);
  root.setProperty('--clock-fs', String({ inter: 0.86, oswald: 1, mono: 0.8 }[st.clockFont] ?? 0.86));
  root.setProperty('--clock-opacity', String((st.clockOpacity ?? 100) / 100));
  root.setProperty('--wall-dim', String((st.wallDim ?? 0) / 100));
  root.setProperty('--wall-sat', String((st.wallSat ?? 100) / 100));
  root.setProperty('--wall-contrast', String((st.wallContrast ?? 100) / 100));
  parallaxEnabled = st.parallax === true;
  setAutoHide(!!st.dockAutoHide);
  syncPointerEffects();
}

/* ---------- dock magnification (transforms only: nothing reflows) ---------- */
let fx = null;
function setDockFx(on, level) {
  const track = document.getElementById('track');
  if (!track) return;
  if (!on || systemMotion.matches || !matchMedia('(pointer: fine)').matches) {
    if (fx) { fx.stop(); fx = null; }
    return;
  }
  if (fx) { fx.level = level; return; }
  let raf = 0, x = null, base = null;
  const state = { level, stop() { track.removeEventListener('pointerenter', measure); track.removeEventListener('pointermove', move); track.removeEventListener('pointerleave', leave); track.removeEventListener('scroll', drop); reset(); cancelAnimationFrame(raf); } };
  const tiles = () => [...track.querySelectorAll('.tile')];
  // Layout positions are read once when the pointer arrives (nothing is transformed yet), so the
  // maths never chases a half-finished animation.
  function measure() {
    base = tiles().map((t) => { const r = t.getBoundingClientRect(); return { t, c: r.left + r.width / 2, w: r.width }; });
  }
  const drop = () => { base = null; };
  function paint() {
    raf = 0;
    if (x == null || !base) { for (const t of tiles()) { t.style.removeProperty('--s'); t.style.removeProperty('--dx'); } return; }
    const peak = state.level === 'enhanced' ? 1.55 : 1.34, reach = state.level === 'enhanced' ? 130 : 110;
    const scales = base.map((b) => { const d = Math.abs(x - b.c) / reach; return d >= 1 ? 1 : 1 + (peak - 1) * (0.5 + 0.5 * Math.cos(Math.PI * d)); });
    const grow = scales.map((s, i) => (s - 1) * base[i].w);
    const total = grow.reduce((a, g) => a + g, 0);
    let before = 0;
    base.forEach((b, i) => {
      b.t.style.setProperty('--s', scales[i].toFixed(3));
      b.t.style.setProperty('--dx', (before + grow[i] / 2 - total / 2).toFixed(1) + 'px');
      before += grow[i];
    });
  }
  const move = (e) => { if (e.pointerType === 'touch') return; if (!base) measure(); x = e.clientX; track.classList.add('magnifying'); if (!raf) raf = requestAnimationFrame(paint); };
  const leave = () => { x = null; base = null; track.classList.remove('magnifying'); if (!raf) raf = requestAnimationFrame(paint); };
  const reset = () => { x = null; base = null; track.classList.remove('magnifying'); for (const t of tiles()) { t.style.removeProperty('--s'); t.style.removeProperty('--dx'); } };
  track.addEventListener('pointerenter', measure);
  track.addEventListener('pointermove', move, { passive: true });
  track.addEventListener('pointerleave', leave);
  track.addEventListener('scroll', drop, { passive: true });
  fx = state;
}

/* ---------- pointer parallax (one listener, only while on and the tab is visible) ---------- */
let par = null;
function setParallax(on) {
  if (!on || systemMotion.matches) {
    if (par) { removeEventListener('pointermove', par); par = null; document.documentElement.style.removeProperty('--px'); document.documentElement.style.removeProperty('--py'); }
    return;
  }
  if (par) return;
  let raf = 0, nx = 0, ny = 0;
  par = (e) => {
    nx = (e.clientX / innerWidth - 0.5) * 2; ny = (e.clientY / innerHeight - 0.5) * 2;
    if (raf || document.hidden) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const r = document.documentElement.style;
      r.setProperty('--px', nx.toFixed(3)); r.setProperty('--py', ny.toFixed(3));
    });
  };
  addEventListener('pointermove', par, { passive: true });
}

/* ---------- animation pauses while the tab is hidden ---------- */
document.addEventListener('visibilitychange', () => document.body.classList.toggle('doc-hidden', document.hidden));

/* ---------- minimal mode: Alt+M toggles, Escape leaves ---------- */
export function bindMinimal(get, set) {
  addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyM') { e.preventDefault(); set(!get()); }
    else if (e.key === 'Escape' && get() && !document.querySelector('dialog[open]') && !e.target.closest?.('input, textarea')) set(false);
  });
}

/* ---------- dock auto-hide: slides away, returns when the pointer reaches the bottom edge ---------- */
let hideOn = null;
export function setAutoHide(on) {
  const b = document.body;
  if (!on) { if (hideOn) { removeEventListener('pointermove', hideOn); hideOn = null; } b.classList.remove('dock-reveal'); return; }
  if (hideOn) return;
  hideOn = (e) => {
    const near = e.clientY > innerHeight - Math.max(96, innerHeight * 0.12);
    if (near !== b.classList.contains('dock-reveal') && !b.querySelector('.dock:focus-within')) b.classList.toggle('dock-reveal', near);
  };
  addEventListener('pointermove', hideOn, { passive: true });
}

/* ---------- time-based mode switching (off by default) ---------- */
const hm = (s, d) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim()); const h = m ? +m[1] : NaN, mi = m ? +m[2] : NaN; return h >= 0 && h < 24 && mi >= 0 && mi < 60 ? h * 60 + mi : d; };
/** Work during [start, end) on weekdays, Chill otherwise. until = the next moment that answer changes. */
export function scheduledMode(now, { start = '09:00', end = '18:00' } = {}) {
  const s = hm(start, 540), e = hm(end, 1080);
  const at = (d, mins) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setMinutes(mins); return x; };
  const weekday = (d) => d.getDay() >= 1 && d.getDay() <= 5;
  const mins = now.getHours() * 60 + now.getMinutes();
  const working = e > s && weekday(now) && mins >= s && mins < e;
  if (working) return { mode: 'work', until: at(now, e) };
  for (let i = 0; i < 8; i++) { // next time work starts: DST-safe because each day is built from its own date
    const d = new Date(now); d.setDate(d.getDate() + i);
    if (weekday(d) && e > s && at(d, s) > now) return { mode: 'chill', until: at(d, s) };
  }
  return { mode: 'chill', until: new Date(now.getTime() + 864e5) };
}
