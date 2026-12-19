// Positions store the widget's top-left as fractions of its viewport.
export const layoutKey = (mode) => 'layout:v1:' + encodeURIComponent(mode);
const point = (x, y) => ({ x, y });
const validPoint = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const limit = (n, min, max) => Math.min(Math.max(min, n), Math.max(min, max));

export function relativePosition(rect, viewport) {
  return point(rect.x / viewport.width, rect.y / viewport.height);
}

export function viewportPosition(position, viewport) {
  return point(position.x * viewport.width, position.y * viewport.height);
}

export function clampPosition(position, size, bounds) {
  return {
    ...size,
    x: limit(position.x, bounds.left, bounds.right - size.width),
    y: limit(position.y, bounds.top, bounds.bottom - size.height),
  };
}

export function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x &&
    a.y < b.y + b.height && a.y + a.height > b.y;
}

export function hasRoom(rect, bounds, obstacles) {
  const epsilon = 1e-7;
  return rect.x >= bounds.left - epsilon && rect.y >= bounds.top - epsilon &&
    rect.x + rect.width <= bounds.right + epsilon && rect.y + rect.height <= bounds.bottom + epsilon &&
    !obstacles.some((other) => overlaps(rect, other));
}

export function padRect(rect, gap) {
  return { x: rect.x - gap, y: rect.y - gap, width: rect.width + 2 * gap, height: rect.height + 2 * gap };
}

// Free mode searches the obstacle and viewport edges for the nearest legal rectangle.
// The grid uses the same bounds and collision rules, with the far edge as a snap line too.
export function nearestPlacement(want, size, bounds, obstacles, pitch = 0) {
  const ideal = clampPosition(want, size, bounds);
  if (!pitch && hasRoom(ideal, bounds, obstacles)) return ideal;
  if (size.width > bounds.right - bounds.left || size.height > bounds.bottom - bounds.top) return null;

  const axis = (start, end, preferred, startKey, sizeKey, extent) => {
    if (pitch) {
      const count = Math.floor((end - start) / pitch);
      return [...Array.from({ length: count + 1 }, (_, i) => start + i * pitch), end];
    }
    return [preferred, ...obstacles.flatMap((r) => [
      limit(r[startKey] - extent, start, end),
      limit(r[startKey] + r[sizeKey], start, end),
    ])];
  };
  const xs = axis(bounds.left, bounds.right - size.width, ideal.x, 'x', 'width', size.width);
  const ys = axis(bounds.top, bounds.bottom - size.height, ideal.y, 'y', 'height', size.height);
  let best = null;
  let distance = Infinity;
  for (const x of xs) for (const y of ys) {
    const candidate = { ...size, x, y };
    const d = (x - ideal.x) ** 2 + (y - ideal.y) ** 2;
    if (d < distance && hasRoom(candidate, bounds, obstacles)) {
      best = candidate;
      distance = d;
    }
  }
  return best;
}

// Reserve valid saved positions first. A cramped viewport can reflow into the gaps or
// overflow into the widget shelf. The saved fractions stay available for a larger window.
export function resolveLayout(items, bounds, protectedZones, pitch, gap) {
  const obstacles = [...protectedZones];
  const placed = new Map();
  const order = [...items].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const place = (item, rect) => {
    placed.set(item.id, rect);
    obstacles.push(padRect(rect, gap));
  };
  for (const item of order) {
    if (!item.priority) continue;
    const rect = clampPosition(item.want, item.size, bounds);
    if (hasRoom(rect, bounds, obstacles)) place(item, rect);
  }
  for (const item of order) {
    if (placed.has(item.id)) continue;
    const rect = nearestPlacement(item.want, item.size, bounds, obstacles, pitch)
      ?? nearestPlacement(item.want, item.size, bounds, obstacles);
    if (rect) place(item, rect);
  }
  return { placed, overflow: items.filter((item) => !placed.has(item.id)).map((item) => item.id) };
}

export function legacyPosition(widget, grid) {
  if (validPoint(widget)) return point(widget.x, widget.y);
  if (Number.isFinite(widget.gx) && Number.isFinite(widget.gy) && grid) {
    return relativePosition({
      x: grid.left + widget.gx * grid.pitch,
      y: grid.top + widget.gy * grid.pitchY,
    }, grid.viewport);
  }
  return null;
}

export function readLayout(value) {
  const layout = { positions: {} };
  if (!value || typeof value !== 'object') return layout;
  if (Number.isFinite(value.resetAt)) layout.resetAt = value.resetAt;
  for (const option of ['locked', 'free']) {
    const entry = value[option];
    if (typeof entry?.value === 'boolean' && Number.isFinite(entry.at)) layout[option] = entry;
  }
  layout.positions = Object.fromEntries(Object.entries(value.positions ?? {})
    .filter(([, entry]) => validPoint(entry) && Number.isFinite(entry.at))
    .map(([id, entry]) => [id, { ...point(entry.x, entry.y), at: entry.at }]));
  return layout;
}

function setPosition(layout, id, position, at) {
  Object.defineProperty(layout.positions, id, {
    value: { ...position, at }, enumerable: true, configurable: true,
  });
}

export function updateLayout(current, change) {
  const layout = readLayout(current);
  if (change.legacy && !layout.resetAt) {
    for (const [id, position] of Object.entries(change.legacy)) {
      if (!Object.hasOwn(layout.positions, id)) setPosition(layout, id, position, 1);
    }
  }
  if (change.position && change.at > (layout.resetAt ?? 0)) {
    const prev = Object.hasOwn(layout.positions, change.id) && layout.positions[change.id];
    if (!prev || change.at >= prev.at) {
      setPosition(layout, change.id, change.position, change.at);
    }
  }
  if (change.reset && change.at > (layout.resetAt ?? 0)) {
    layout.resetAt = change.at;
    for (const [id, entry] of Object.entries(layout.positions)) {
      if (entry.at <= change.at) delete layout.positions[id];
    }
  }
  if (change.option && change.at >= (layout[change.option]?.at ?? 0)) {
    layout[change.option] = { at: change.at, value: change.value };
  }
  return layout;
}

// Chrome storage does not offer a read/modify/write transaction. The origin-wide lock
// makes concurrent updates merge by mode and widget id across extension pages.
export function createLayoutStore(store, onChange) {
  const layouts = new Map();
  const writer = crypto.randomUUID();
  const accept = (key, record) => layouts.set(key, record ?? { positions: {} });
  store.onChange(async (changes) => {
    for (const key of Object.keys(changes).filter((key) => key.startsWith('layout:v1:'))) {
      await navigator.locks.request(key, async () => {
        const record = (await store.get(key))[key];
        if (record?.writer === writer && record.sequence === layouts.get(key)?.sequence) return;
        accept(key, record);
        onChange();
      });
    }
  });
  let sequence = 0;
  return {
    async load(modes) {
      const keys = modes.map(layoutKey);
      const records = await store.get(keys);
      for (const key of keys) accept(key, records[key]);
    },
    get(mode) {
      return layouts.get(layoutKey(mode)) ?? { positions: {} };
    },
    change(mode, change) {
      const key = layoutKey(mode);
      const at = performance.timeOrigin + performance.now();
      return navigator.locks.request(key, async () => {
        const current = (await store.get(key))[key];
        const next = { ...updateLayout(current, { ...change, at }), writer, sequence: ++sequence };
        await store.set({ [key]: next });
        accept(key, next);
        onChange();
      });
    },
  };
}
