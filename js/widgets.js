// Floating widgets with explicit layout editing.
//
// To add a widget type, add an entry to WIDGET_TYPES:
//   name, description, icon (svg), create() → initial data, mount(body, widget, api),
//   optional size: one of WIDGET_SIZES (otherwise 2×4),
//   optional sizes: the sizes it makes sense in, e.g. ['2x2', '4x2'] (otherwise all but the tall 2×4),
//   Sizes read columns × rows: 4x2 is 4 across and 2 down (wide), 2x4 is 2 across and 4 down (tall).
//   optional settings(widget) → extra rows for the widget's gear menu, each one of
//     { label, get(), set(v) }                 a toggle
//     { label, text: true, get(), set(v) }     a text field
//     { label, run() }                         a button (closes the menu)
// Every widget uses the same four sizes on one grid. Do not invent a new width.
//   2×2 small square, 2×4 wide (4 cells across, 2 down), 4×4 large square, 6×4 extra wide.
// 8×4 would cover the clock on a laptop, so the widest is 6×4.
// A 2×2 is about a fifth of the window's height, and the gap is a tenth of that.
// Layout controls whether drops snap to the grid.
// api: { save(), setCount(text), settings(), apps }
import { uiConfirm } from './ui-dialog.js';
import * as P from './pinterest.js';
import { extraWidgets } from './widgets-more.js';
import { focusWidget } from './focus.js';
import { teamWidgets } from './team-widgets.js';
import { googleWidgets } from './google-widget.js';
import { fmtTime, use24 } from './timefmt.js';
import { tidyHints } from './settings-ui.js';
import * as store from './store.js';
import {
  createLayoutStore, legacyPosition, nearestPlacement, overlaps, padRect,
  relativePosition, resolveLayout, viewportPosition,
} from './layout.js';

// Widgets have no name heading unless their type asks for one (showName: true, e.g. To-do).
// A type with its own switch (ownName, e.g. App folder) lets each widget choose.
const nameShown = (w) => {
  const t = WIDGET_TYPES[w.type];
  return t?.ownName ? !!w.showName : !!t?.showName;
};

export const WIDGET_SIZES = [['2x2', '2×2'], ['2x4', '2×4'], ['4x2', '4×2'], ['4x4', '4×4']];
const LEGACY_SIZE = { s: '2x2', m: '4x2', l: '4x4', xl: '4x4', '6x4': '4x4' }; // 6×4 is gone: 4×4 is the largest
const CELLS = { '2x2': [2, 2], '2x4': [2, 4], '4x2': [4, 2], '4x4': [4, 4], '6x4': [6, 4] }; // [across, down]
// The sizes a widget type offers (optional `sizes` on its entry), in WIDGET_SIZES order.
const sizesOf = (type) => WIDGET_SIZES.filter(([id]) => (WIDGET_TYPES[type]?.sizes ? WIDGET_TYPES[type].sizes.includes(id) : id !== '2x4'));
function applySize(w) {
  if (LEGACY_SIZE[w.size]) w.size = LEGACY_SIZE[w.size];
  // Before sizes read columns × rows, "2x4" meant the wide size; those become 4x2 once.
  if (!w.sz) { if (w.size === '2x4') w.size = '4x2'; w.sz = 2; }
  if (!sizesOf(w.type).some(([id]) => id === w.size)) w.size = WIDGET_TYPES[w.type]?.size || sizesOf(w.type)[0][0];
  delete w.shape; // every widget is the soft shape now
  delete w.hideButtons; // settings live in the right-click menu
  return w.size;
}

// Themes: a widget's own look, always called "Default" (optional `theme: {}` on its type, styled with
// .widget.type-<id>.theme-own) and then Glass, Dark and Clear (`noClear: true` drops Clear).
function themesOf(type) {
  return [...(type.theme ? [['own', 'Default']] : []), ['glass', 'Glass'], ['dark', 'Dark'], ...(type.noClear ? [] : [['clear', 'Clear']])];
}
function lookOf(w) {
  const type = WIDGET_TYPES[w.type];
  const ok = themesOf(type).map(([id]) => id);
  return ok.includes(w.bg) ? w.bg : ok[0];
}

const uid = () => Math.random().toString(36).slice(2, 10);

const ICONS = {
  todo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12.2l2.3 2.3 4.7-4.9"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.5 5.2 3.5 8.5s-1.1 6.2-3.5 8.5c-2.4-2.3-3.5-5.2-3.5-8.5s1.1-6.2 3.5-8.5z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-6"/><path d="M8.5 3.5h7l-1 6 3 3v2.5h-11V12.5l3-3z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></g></svg>',
  star: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="14" height="14"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6L6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/></g></svg>',
  moon: '<svg viewBox="0 0 24 24" width="14" height="14"><path fill="currentColor" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  up: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M6 15l6-6 6 6"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>',
  grip: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><g fill="currentColor"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></g></svg>',
};

/* ---------------- widget types ---------------- */

const HERE_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const MAX_CITIES = 4;

export const WIDGET_TYPES = {
  /* ---------- to-do ---------- */
  todo: {
    showName: true, // the one widget with a title
    name: 'To-do',
    description: 'A checklist. Add it again for another list.',
    icon: ICONS.todo,
    size: '2x2', // new ones start small
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    theme: {}, // its own look ("Default"): white
    create: () => ({ items: [], title: 'To-do' }),
    mount(body, w, api) {
      const d = w.data;
      if (d.hideDone) { d.completed = 'hide'; delete d.hideDone; } // older setting
      if (d.completed === 'hide') d.completed = 'remove';
      if (d.completed === 'stay') d.completed = 'bottom';
      if (!d.title) d.title = 'To-do';
      const widget = body.closest('.widget');
      widget.classList.add('todo-widget');
      const name = widget.querySelector('.w-name');
      name.contentEditable = 'true';
      name.spellcheck = false;
      name.title = 'Click to rename';
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } });
      name.addEventListener('blur', () => {
        const v = name.textContent.replace(/\s+/g, ' ').trim().slice(0, 32) || 'To-do';
        name.textContent = v;
        if (v !== d.title) { d.title = v; api.save(); }
      });
      // Shows on hover, and always while the list is empty. While adding, it's the tick that saves.
      const PLUS = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M12 5v14M5 12h14"/></svg>';
      const TICK = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M5.5 12.5l4.2 4.2 8.8-9.2"/></svg>';
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'todo-fab';
      widget.append(plus);
      body.innerHTML = `
        <p class="todo-empty-message" hidden>Add a task to get started.</p>
        <div class="todo-progress" hidden><span></span></div>
        <div class="todo-scroll">
          <ul class="todo-list"></ul>
          <form class="todo-add" hidden><input type="text" placeholder="New task" maxlength="120" aria-label="New task"></form>
        </div>`;
      const scroller = body.querySelector('.todo-scroll');
      const list = body.querySelector('.todo-list');
      const form = body.querySelector('.todo-add');
      const input = form.querySelector('input');
      const progress = body.querySelector('.todo-progress');
      const empty = body.querySelector('.todo-empty-message');
      const items = () => (d.items = d.items || []);
      const removeDone = () => d.completed === 'remove';
      let dragId = null;

      // Starred first, then the list's own order; finished tasks sink to the bottom.
      function visible() {
        const rank = (x) => (x.done ? 2 : 0) + (x.star && !x.done && d.starFirst !== false ? -1 : 0);
        return items().map((x, i) => [x, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((p) => p[0]);
      }
      const commit = () => { api.save(); draw(); };
      // A finished task is crossed off first, then sinks or goes away.
      function toggle(li, it) {
        it.done = !it.done;
        api.save();
        li.classList.toggle('done', it.done);
        clearTimeout(li.settle);
        li.settle = setTimeout(() => {
          if (it.done && removeDone()) { d.items = items().filter((x) => x !== it); commit(); } else draw();
        }, it.done ? 320 : 0); // a moment to see the tick, then it sinks
      }

      function draw() {
        list.innerHTML = '';
        const shown = visible();
        for (const it of shown) {
          const li = document.createElement('li');
          li.className = 'todo-item' + (it.done ? ' done' : '') + (it.star ? ' starred' : '');
          li.draggable = true;
          li.innerHTML = `<span class="todo-check" aria-hidden="true"></span><span class="todo-text"></span><button type="button" class="todo-star" aria-pressed="${!!it.star}" aria-label="${it.star ? 'Unstar task' : 'Star task'}">${ICONS.star}</button><button type="button" class="todo-del" aria-label="Delete task">${ICONS.x}</button>`;
          li.setAttribute('role', 'checkbox');
          li.setAttribute('aria-checked', String(!!it.done));
          li.tabIndex = 0;
          const text = li.querySelector('.todo-text');
          text.textContent = it.text;
          text.title = it.text + ' · Double-click to edit';
          // One click ticks it straight away. A double-click on the text edits it instead
          // (and takes back the tick its first click made).
          li.addEventListener('click', (e) => {
            if (e.target.closest('button, input')) return;
            if (e.detail > 1) return;
            toggle(li, it);
          });
          li.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && e.target === li) { e.preventDefault(); toggle(li, it); } });
          li.querySelector('.todo-star').addEventListener('click', () => { it.star = !it.star; commit(); });
          li.querySelector('.todo-del').addEventListener('click', () => { d.items = items().filter((x) => x !== it); commit(); });
          text.addEventListener('dblclick', () => {
            clearTimeout(li.settle);
            it.done = !it.done; // undo the first click's tick
            api.save();
            li.classList.toggle('done', it.done);
            edit(li, it);
          });
          // drag to reorder
          li.addEventListener('dragstart', (e) => { dragId = it.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.text); li.classList.add('dragging'); });
          li.addEventListener('dragend', () => { dragId = null; draw(); });
          li.addEventListener('dragover', (e) => {
            if (!dragId || dragId === it.id) return;
            e.preventDefault();
            const r = li.getBoundingClientRect();
            list.querySelectorAll('.drop-above,.drop-below').forEach((x) => x.classList.remove('drop-above', 'drop-below'));
            li.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-above' : 'drop-below');
          });
          li.addEventListener('drop', (e) => {
            if (!dragId) return;
            e.preventDefault();
            const arr = items();
            const [moved] = arr.splice(arr.findIndex((x) => x.id === dragId), 1);
            arr.splice(arr.indexOf(it) + (li.classList.contains('drop-below') ? 1 : 0), 0, moved);
            api.save();
          });
          list.append(li);
        }
        const total = items().length, done = items().filter((x) => x.done).length;
        api.setCount(!d.count || !total ? '' : done === total ? 'All done' : `${total - done} left`);
        list.hidden = !shown.length;
        widget.classList.toggle('todo-empty', !total);
        empty.hidden = total > 0;
        progress.hidden = !d.progress || !total;
        progress.firstElementChild.style.width = total ? `${(done / total) * 100}%` : '0';
        requestAnimationFrame(fit);
      }

      // When the tasks don't fit, the list scrolls and stops halfway through a row, so it's
      // clear there's more. The space after the last row keeps it clear of the corner button.
      function fit() {
        const top = scroller.scrollTop;
        scroller.classList.remove('scrolls');
        scroller.style.height = '';
        const content = list.offsetHeight + (form.hidden ? 0 : form.offsetHeight + 4);
        const avail = scroller.clientHeight;
        const row = list.firstElementChild?.offsetHeight;
        if (content > avail + 1 && row) {
          scroller.classList.add('scrolls');
          scroller.style.height = (Math.max(1, Math.floor((avail - row / 2) / row)) + 0.5) * row + 'px';
        }
        scroller.scrollTop = top;
      }
      new ResizeObserver(() => fit()).observe(body);

      function setAdding(on) {
        form.hidden = !on;
        widget.classList.toggle('adding', on);
        plus.innerHTML = on ? TICK : PLUS;
        plus.title = on ? 'Save task' : 'Add a task';
        plus.setAttribute('aria-label', plus.title);
        fit();
      }
      setAdding(false);

      function edit(li, it) {
        const text = li.querySelector('.todo-text');
        const field = document.createElement('input');
        field.className = 'todo-edit';
        field.value = it.text;
        field.maxLength = 120;
        field.setAttribute('aria-label', 'Edit task');
        li.draggable = false;
        text.replaceWith(field);
        field.focus();
        field.select();
        let over = false;
        const finish = (keep) => {
          if (over) return;
          over = true;
          const v = field.value.trim();
          if (keep) { if (v) it.text = v; else d.items = items().filter((x) => x !== it); api.save(); }
          draw();
        };
        field.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); finish(true); }
          if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
        });
        field.addEventListener('blur', () => finish(true));
      }

      const reveal = () => requestAnimationFrame(() => { scroller.scrollTop = scroller.scrollHeight; });
      plus.addEventListener('pointerdown', (e) => { if (!form.hidden) e.preventDefault(); }); // keep typing focus
      plus.addEventListener('click', () => {
        if (form.hidden) { setAdding(true); input.focus(); reveal(); return; }
        if (input.value.trim()) form.requestSubmit();
        else setAdding(false);
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        const it = { id: uid(), text, done: false };
        if (d.newOnTop) items().unshift(it); else items().push(it);
        input.value = '';
        commit();
        input.focus();
        reveal();
      });
      input.addEventListener('blur', () => { if (!input.value.trim()) setAdding(false); });
      input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); input.value = ''; setAdding(false); input.blur(); } });
      draw();
    },
    chips: (w) => [
      { label: 'Tasks left', title: 'How many are left, next to the title', get: () => !!w.data.count, set: (v) => { w.data.count = v; } },
      { label: 'Progress bar', get: () => !!w.data.progress, set: (v) => { w.data.progress = v; } },
    ],
    settings: (w) => [
      { label: 'List name', text: true, max: 32, placeholder: 'To-do', get: () => w.data.title, set: (v) => { w.data.title = v || 'To-do'; } },
      { label: 'New tasks go', choice: [['top', 'Top'], ['bottom', 'Bottom']], get: () => (w.data.newOnTop ? 'top' : 'bottom'), set: (v) => { w.data.newOnTop = v === 'top'; } },
      { label: 'Done tasks', hint: 'Click a task to finish it', choice: [['bottom', 'Sink'], ['remove', 'Remove']], get: () => (w.data.completed === 'remove' ? 'remove' : 'bottom'), set: (v) => { w.data.completed = v; } },
      { label: 'Starred tasks first', get: () => w.data.starFirst !== false, set: (v) => { w.data.starFirst = v; } },
      {
        actions: [
          { label: 'Clear done', disabled: () => !(w.data.items || []).some((x) => x.done), run: () => { w.data.items = w.data.items.filter((x) => !x.done); } },
          {
            label: 'Delete all…', danger: true, disabled: () => !(w.data.items || []).length,
            run: async () => {
              const n = w.data.items.length;
              if (await uiConfirm({ title: 'Delete all tasks?', message: `All ${n} task${n === 1 ? '' : 's'} in this list are deleted.`, confirmLabel: 'Delete all', danger: true })) w.data.items = [];
            },
          },
        ],
      },
    ],
  },

  /* ---------- world clock ---------- */
  worldclock: {
    name: 'World clock',
    description: 'Times for up to 4 cities. One city gets a big clock with a day line.',
    icon: ICONS.clock,
    hideName: true, // the cities say what it is
    theme: {}, // its own look ("Default"): white card, dark type, a red "now" marker
    size: '4x2',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    // IANA zones, formatted with Intl: daylight saving is handled by the platform, never by fixed offsets.
    create: () => ({ clocks: [{ tz: 'Asia/Dhaka', label: 'Dhaka' }, { tz: 'Australia/Sydney', label: 'Sydney' }, { tz: 'America/New_York', label: 'New York' }] }),
    mount(body, w, api) {
      const d = migrateClock(w.data);
      body.innerHTML = '<ul class="wcx-list"></ul><div class="wc-empty" hidden>No cities yet. <button type="button">Choose cities</button></div>';
      const list = body.querySelector('.wcx-list');
      const empty = body.querySelector('.wc-empty');
      empty.querySelector('button').addEventListener('click', () => api.openSettings?.());
      const rows = () => [...(d.local ? [{ tz: HERE_TZ, label: 'My time', here: true }] : []), ...d.clocks];
      const TICKS = '<div class="wcx-ticks" aria-hidden="true"><span>12</span><span>6</span><span>12</span><span>6</span><span>12</span></div>';

      function draw() {
        list.innerHTML = '';
        const n = rows().length;
        // One city: the big clock with a day line. More: a stack of rows, each with its own day bar.
        const solo = n === 1;
        list.className = 'wcx-list' + (solo ? ' solo' : ' stack') + (!solo && d.layout === 'grid' ? ' grid' : '');
        for (const c of rows()) {
          const li = document.createElement('li');
          li.className = 'wcx-item' + (c.here ? ' here' : '');
          li.dataset.tz = c.tz;
          li.innerHTML = '<div class="wcx-place"><span class="wcx-city"></span><span class="wcx-meta"></span></div>'
            + '<div class="wcx-clock"><span class="wcx-time"></span><span class="wcx-ampm"></span></div>'
            + `<div class="wcx-day"><div class="wcx-track"><i class="wcx-dot"></i></div>${solo ? TICKS : ''}</div>`
            + (solo ? '<div class="wcx-now" aria-hidden="true"><i></i></div>' : '');
          li.querySelector('.wcx-city').textContent = c.label || cityOf(c.tz);
          list.append(li);
        }
        const across = w.size === '2x2' || w.size === '2x4' ? 1 : 2;
        const cols = !solo && d.layout === 'grid' ? Math.min(across, n) : 1;
        list.style.setProperty('--cols', String(cols));
        list.style.setProperty('--rows', String(Math.max(1, Math.ceil(n / cols)))); // text scales to fit the rows
        list.hidden = !n;
        empty.hidden = !!n;
        api.setCount('');
        tick();
      }

      const gmt = (raw) => {
        const min = Math.round(raw / 15) * 15; // offsets are whole quarter hours
        if (!min) return 'GMT';
        const h = Math.floor(Math.abs(min) / 60), m = Math.abs(min) % 60;
        return `GMT${min > 0 ? '+' : '−'}${h}${m ? ':' + String(m).padStart(2, '0') : ''}`;
      };

      function tick() {
        const now = new Date();
        const h12 = d.format === '12' ? true : d.format === '24' ? false : !use24();
        const here = offsetMin(now, HERE_TZ);
        for (const li of list.children) {
          const tz = li.dataset.tz;
          const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: d.seconds ? '2-digit' : undefined, hour12: h12 }).formatToParts(now);
          li.querySelector('.wcx-time').textContent = parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim();
          li.querySelector('.wcx-ampm').textContent = parts.find((p) => p.type === 'dayPeriod')?.value || '';
          const hm = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now);
          const hour = +hm.find((p) => p.type === 'hour').value, minute = +hm.find((p) => p.type === 'minute').value;
          li.style.setProperty('--t', String((hour * 60 + minute) / 1440)); // where now sits on the day line
          li.classList.toggle('off', !!d.workHours && (hour < 9 || hour >= 18));
          const meta = [gmt(offsetMin(now, tz))];
          const dd = dayDiff(now, tz);
          if (d.date) meta.push(now.toLocaleDateString([], { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short' }));
          if (!li.classList.contains('here') && d.diff !== false) {
            const m = offsetMin(now, tz) - here;
            if (m) meta.push(`${m > 0 ? '+' : '−'}${fmtHrs(Math.abs(m))}`);
          }
          if (!d.date && dd) meta.push(dd > 0 ? 'Tomorrow' : 'Yesterday');
          if (d.workHours && (hour < 9 || hour >= 18)) meta.push('Off hours');
          li.querySelector('.wcx-meta').textContent = meta.join(' · ');
        }
      }

      draw();
      const timer = setInterval(() => { if (!body.isConnected) clearInterval(timer); else tick(); }, d.seconds ? 1000 : 10000);
    },
    chips: (w) => {
      const d = migrateClock(w.data);
      return [
        { label: 'My time', title: 'Your own time zone, first', get: () => !!d.local, set: (v) => { d.local = v; } },
        { label: 'Date', get: () => !!d.date, set: (v) => { d.date = v; } },
        { label: 'Seconds', get: () => !!d.seconds, set: (v) => { d.seconds = v; } },
        { label: 'Difference', title: 'How far ahead or behind you', get: () => d.diff !== false, set: (v) => { d.diff = v; } },
        { label: 'Off hours', title: 'Dim cities outside 9 am – 6 pm their time', get: () => !!d.workHours, set: (v) => { d.workHours = v; } },
      ];
    },
    settings: (w) => {
      const d = migrateClock(w.data);
      return [
        { label: 'Cities', hint: 'Rename a city by typing over it', custom: (box, changed) => cityEditor(box, d, changed) },
        { label: 'Layout', choice: [['list', 'Stack'], ['grid', 'Grid']], hint: 'With two or more cities', get: () => d.layout || 'list', set: (v) => { d.layout = v; } },
        { label: 'Time format', hint: 'Auto follows the main clock', choice: [['auto', 'Auto'], ['12', '12h'], ['24', '24h']], get: () => d.format || 'auto', set: (v) => { d.format = v; } },
      ];
    },
  },

  /* ---------- app folder ---------- */
  // Two layouts (Settings → Layout):
  //   Expanded: grows on its own: 2×2 holds 4 apps, then 4×2, 4×4.
  //   Compact:  always 2×2. Three apps and a "More" tile that opens the whole folder in a popup
  //             (with Add there). With three apps or fewer, the last tile is Add instead.
  folder: {
    name: 'App folder',
    description: 'Shortcuts to your apps, grouped in a folder. They stay on the bar too.',
    icon: ICONS.folder,
    size: '2x2',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    dynamicSize: true,
    hideName: true, // the icons say what it is
    create: () => ({ ids: [] }),
    mount(body, w, api) {
      const d = w.data;
      body.innerHTML = '<div class="fd-grid"></div>';
      const grid = body.querySelector('.fd-grid');
      const all = () => api.apps?.all() || [];
      // Drop ids of apps that were deleted since.
      // Apps this mode has (a folder moved from another mode keeps the others for when it goes back).
      const mine = () => (d.ids || []).filter((id) => all().some((a) => a.id === id));
      const appIcon = (app) => { const img = document.createElement('img'); img.alt = ''; img.draggable = false; img.dataset.appIcon = app.id; img.src = api.apps.icon(app); return img; };
      const changed = () => { api.save(); api.apps.changed(); draw(); };
      const compact = () => !!d.compact;
      let dragId = null;

      function put(id) {
        if (!id || mine().includes(id) || !all().some((a) => a.id === id)) return;
        d.ids = d.ids || [];
        const before = w.size;
        if (!compact() && !api.fitFolder?.(mine().length + 1)) return; // grows if needed; refuses when there's no room
        d.ids.push(id);
        api.save();
        api.apps.changed();
        if (w.size !== before) api.refresh?.(); // rebuild so the widget's size class updates
        else draw();
      }
      // One app tile: icon, name, an × to take it out, and drag to reorder.
      function tile(id, list = grid) {
          const app = all().find((a) => a.id === id);
          const a = document.createElement('a');
          a.className = 'fd-app';
          a.href = app.url;
          a.title = app.name;
          if (d.newTab) { a.target = '_blank'; a.rel = 'noopener'; }
          a.append(appIcon(app));
          a.insertAdjacentHTML('beforeend', `<span class="fd-name"></span><button type="button" class="fd-out" title="Remove from folder">${ICONS.x}</button>`);
          a.querySelector('.fd-name').textContent = app.name;
          const out = a.querySelector('.fd-out');
          out.setAttribute('aria-label', `Remove ${app.name} from this folder`);
          out.addEventListener('click', (e) => {
            e.preventDefault(); e.stopPropagation();
            d.ids = (d.ids || []).filter((x) => x !== id);
            changed();
          });
          // drag to reorder inside the folder
          a.addEventListener('dragstart', (e) => { dragId = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/uri-list', app.url); a.classList.add('dragging'); });
          a.addEventListener('dragend', () => { dragId = null; draw(); });
          a.addEventListener('dragover', (e) => {
            if (!dragId || dragId === id) return;
            e.preventDefault();
            const r = a.getBoundingClientRect();
            grid.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after'));
            a.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-before' : 'drop-after');
          });
          a.addEventListener('drop', (e) => {
            if (!dragId) return;
            e.preventDefault();
            e.stopPropagation();
            const ids = mine().filter((x) => x !== dragId);
            ids.splice(ids.indexOf(id) + (a.classList.contains('drop-after') ? 1 : 0), 0, dragId);
            d.ids = ids;
            api.save();
            if (list !== grid) { draw(); pop?.redraw(); }
          });
          return a;
      }
      const addTile = (onClick) => {
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'fd-app fd-add';
        add.setAttribute('aria-label', 'Add apps');
        add.innerHTML = '<span class="fd-plus" aria-hidden="true">+</span><span class="fd-name">Add</span>';
        add.addEventListener('click', onClick);
        return add;
      };
      let pop = null; // the open "More" popup, if any

      function draw() {
        grid.innerHTML = '';
        const ids = mine(), n = ids.length;
        grid.className = `fd-grid icon-${d.size || 'm'}` + (d.hideNames ? ' no-names' : '');
        if (compact()) {
          // Three apps, then More (the rest are in the popup) or Add when there's room.
          const more = n > 3;
          for (const id of ids.slice(0, more ? 3 : n)) grid.append(tile(id));
          if (more) grid.append(moreTile(ids.slice(3)));
          else grid.append(addTile(() => api.openPicker?.()));
          grid.style.setProperty('--cols', '2');
          grid.style.setProperty('--rows', '2');
        } else {
          for (const id of ids) grid.append(tile(id));
          // + while there's a free slot. When full, Add app is on right-click.
          if (n < (api.folderCap?.(w.size) ?? 4)) grid.append(addTile(() => api.openPicker?.()));
          grid.style.setProperty('--cols', String(api.folderCols?.(w.size) ?? 2));
          grid.style.setProperty('--rows', String(api.folderRows?.(w.size) ?? 2));
        }
        api.setCount(n ? `${n} app${n === 1 ? '' : 's'}` : '');
      }
      // "More": a tiny preview of the next apps; opens the whole folder.
      function moreTile(rest) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fd-app fd-more';
        b.setAttribute('aria-label', `Show all ${mine().length} apps`);
        b.setAttribute('aria-haspopup', 'dialog');
        b.innerHTML = '<span class="fd-mini" aria-hidden="true"></span><span class="fd-name"></span>';
        b.querySelector('.fd-name').textContent = `+${rest.length} more`;
        const mini = b.querySelector('.fd-mini');
        for (const id of rest.slice(0, 4)) { const app = all().find((a) => a.id === id); if (app) mini.append(appIcon(app)); }
        b.addEventListener('click', () => openPop());
        return b;
      }

      // The whole folder in a popup that grows out of the widget, in the widget's own look.
      function openPop() {
        const cardEl = card();
        if (!cardEl || pop) return;
        const el = document.createElement('div');
        el.className = 'fd-pop ' + [...cardEl.classList].filter((c) => c.startsWith('bg-') || c === 'theme-own').join(' ');
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-label', d.title || 'App folder');
        el.innerHTML = '<div class="fd-pop-head"><span class="fd-pop-title"></span><span class="fd-pop-count"></span></div><div class="fd-grid fd-pop-grid"></div>';
        el.querySelector('.fd-pop-title').textContent = d.title || 'App folder';
        const list = el.querySelector('.fd-pop-grid');
        document.body.append(el);
        const redraw = () => {
          const ids = mine();
          list.className = `fd-grid fd-pop-grid icon-${d.size || 'm'}` + (d.hideNames ? ' no-names' : '');
          list.replaceChildren(...ids.map((id) => tile(id, list)), addTile(() => { closePop(); api.openPicker?.(); }));
          const k = ids.length + 1, cols = k <= 4 ? 2 : k <= 9 ? 3 : 4, rows = Math.ceil(k / cols);
          list.style.setProperty('--cols', cols);
          list.style.setProperty('--rows', rows);
          el.style.setProperty('--cols', cols);
          el.style.setProperty('--rows', rows);
          el.querySelector('.fd-pop-count').textContent = `${ids.length} app${ids.length === 1 ? '' : 's'}`;
          place();
        };
        // Centred on the widget, kept on screen.
        const place = () => {
          const r = cardEl.getBoundingClientRect(), pw = el.offsetWidth, ph = el.offsetHeight;
          el.style.left = Math.max(8, Math.min(r.left + r.width / 2 - pw / 2, innerWidth - pw - 8)) + 'px';
          el.style.top = Math.max(8, Math.min(r.top + r.height / 2 - ph / 2, innerHeight - ph - 8)) + 'px';
        };
        // Grows out of the widget's own box (and shrinks back into it).
        const fromCard = () => {
          const r = cardEl.getBoundingClientRect(), p = el.getBoundingClientRect();
          return `translate(${r.left - p.left}px, ${r.top - p.top}px) scale(${r.width / p.width}, ${r.height / p.height})`;
        };
        const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const onDown = (e) => { if (!el.contains(e.target) && !cardEl.contains(e.target)) closePop(); };
        const onKey = (e) => { if (e.key === 'Escape') closePop(); };
        function closePop() {
          if (!pop) return;
          pop = null;
          document.removeEventListener('pointerdown', onDown, true);
          document.removeEventListener('keydown', onKey);
          const done = () => { el.remove(); cardEl.classList.remove('fd-popped'); };
          if (still) return done();
          el.animate([{ transform: 'none', opacity: 1 }, { transform: fromCard(), opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.4,0,.2,1)' }).finished.then(done, done);
        }
        pop = { redraw, close: closePop };
        redraw();
        cardEl.classList.add('fd-popped'); // the widget's own tiles step back while the popup is open
        if (!still) el.animate([{ transform: fromCard(), opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.2,.9,.25,1)' });
        list.addEventListener('click', (e) => { if (e.target.closest('a.fd-app') && !e.target.closest('.fd-out')) closePop(); });
        list.addEventListener('click', (e) => { if (e.target.closest('.fd-out')) setTimeout(() => { draw(); pop?.redraw(); }, 0); });
        setTimeout(() => { document.addEventListener('pointerdown', onDown, true); document.addEventListener('keydown', onKey); }, 0);
        list.querySelector('.fd-app')?.focus({ preventScroll: true });
      }

      // Drag an app from the bar onto the folder.
      const card = () => body.closest('.widget');
      body.addEventListener('dragover', (e) => {
        if (!e.dataTransfer.types.includes('application/x-app-id')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        card()?.classList.add('fd-over');
      });
      body.addEventListener('dragleave', (e) => { if (!body.contains(e.relatedTarget)) card()?.classList.remove('fd-over'); });
      body.addEventListener('drop', (e) => {
        card()?.classList.remove('fd-over');
        const id = e.dataTransfer.getData('application/x-app-id');
        if (!id) return;
        e.preventDefault();
        put(id);
      });
      draw();
    },
    ownName: true, // its own "Show folder name" switch instead of the generic Name pill
    settings: (w, ctx) => [
      { label: 'Folder name', text: true, placeholder: 'App folder', get: () => w.data.title, set: (v) => { w.data.title = v; } },
      {
        label: 'Layout', choice: [['grow', 'Expanded'], ['compact', 'Compact']], redraw: true,
        hint: () => (w.data.compact ? 'A small square: three apps and More for the rest' : 'Grows to show every app'),
        get: () => (w.data.compact ? 'compact' : 'grow'),
        set: (v) => {
          if (v === 'compact') { w.data.compact = true; w.size = '2x2'; return; }
          w.data.compact = false;
          ctx.fitFolder?.((w.data.ids || []).length + 1); // grows back to fit them all
        },
      },
      { label: 'Show folder name', hint: 'Off hides the folder’s title bar', get: () => nameShown(w), set: (v) => { w.showName = v; } },
      { label: 'Show app names', hint: 'Icons shrink a little to make room', get: () => !w.data.hideNames, set: (v) => { w.data.hideNames = !v; } },
      { label: 'Open apps in a new tab', get: () => !!w.data.newTab, set: (v) => { w.data.newTab = v; } },
      { label: 'Icon size', choice: [['s', 'S'], ['m', 'M'], ['l', 'L']], get: () => w.data.size || 'm', set: (v) => { w.data.size = v; } },
      {
        actions: [
          { label: 'Add apps…', run: () => { setTimeout(() => ctx.openPicker?.(), 0); } },
          { label: 'Empty folder', disabled: () => !(w.data.ids || []).length, run: () => { w.data.ids = []; } },
        ],
      },
    ],
  },
};

/* ---------- Pinterest ---------- */
const pinMemo = new Map(); // widget id -> last pins, so a settings change redraws instantly

Object.assign(WIDGET_TYPES, extraWidgets, teamWidgets, googleWidgets);

let featureStyles;
export function loadFeatureStyles() {
  featureStyles ??= new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('../css/features.css', import.meta.url);
    link.onload = resolve;
    link.onerror = () => { featureStyles = undefined; link.remove(); resolve(); };
    document.head.append(link);
  });
  return featureStyles;
}

const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const FEATURE_ICONS = {
  projects: svg('<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v7.3a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>'),
  hours: svg('<circle cx="12" cy="13.5" r="7"/><path d="M12 9.5v4l2.6 1.6M9.5 3h5"/>'),
  snippets: svg('<path d="M9 4.5C7 4.5 6.5 5.5 6.5 7v2.2c0 1.3-.7 2.3-2 2.8 1.3.5 2 1.5 2 2.8V17c0 1.5.5 2.5 2.5 2.5M15 4.5c2 0 2.5 1 2.5 2.5v2.2c0 1.3.7 2.3 2 2.8-1.3.5-2 1.5-2 2.8V17c0 1.5-.5 2.5-2.5 2.5"/>'),
  toolbox: svg('<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5M13.5 5l-3 14"/>'),
};

function lazyWidget(id, name, description, size, load) {
  return {
    name, description, size, icon: FEATURE_ICONS[id],
    sizes: ['4x2', '4x4'],
    create: () => ({}),
    mount(body) {
      body.classList.add('btf-widget-body');
      let panel, disposed = false;
      body.textContent = 'Loading…';
      Promise.all([load(), loadFeatureStyles()]).then(([{ widget }]) => {
        if (disposed) return;
        body.replaceChildren();
        panel = widget.render(body);
        return panel.ready;
      }).catch(() => {
        if (!disposed) body.textContent = 'Could not open this widget. Try disabling and re-enabling it in Widget library.';
      });
      return () => { disposed = true; panel?.close(); };
    },
  };
}

Object.assign(WIDGET_TYPES, {
  'focus-task': focusWidget(extraWidgets.pomodoro),
  projects: lazyWidget('projects', 'Projects', 'Keep your project shortcuts together.', '4x2', () => import('./projects.js')),
  hours: lazyWidget('hours', 'Work hours', 'Track time by company and project.', '4x4', () => import('./hours.js')),
  snippets: lazyWidget('snippets', 'Snippets and prompts', 'Save reusable text and prompts.', '4x4', () => import('./snippets.js')),
  toolbox: lazyWidget('toolbox', 'Developer toolbox', 'Format and convert data locally.', '4x4', () => import('./toolbox.js')),
});


WIDGET_TYPES.pinterest = {
  name: 'Pinterest',
  description: 'Fresh pins from boards or accounts you pick.',
  icon: ICONS.pin,
  theme: {}, // its own look ("Default"): white
  size: '4x4',
  create: () => ({ source: 'links', links: [], count: 6, layout: 'grid', every: 60, titles: false }),
  mount(body, w, api) {
    const d = w.data;
    body.innerHTML = '<div class="pn-box"></div>';
    const box = body.querySelector('.pn-box');
    let pins = pinMemo.get(w.id) || [];
    let slide = 0;
    let note = '';

    const message = (text, action) => {
      box.innerHTML = `<div class="pn-msg">${action ? `<span class="pn-logo">${ICONS.pin}</span>` : ''}<p></p>${action ? '<button type="button"></button>' : ''}</div>`;
      box.querySelector('p').textContent = text;
      if (action) { const b = box.querySelector('button'); b.textContent = action; b.addEventListener('click', () => api.connect?.()); }
    };

    function draw() {
      if (!pins.length) return;
      const layout = d.layout || 'grid';
      const room = w.size === '2x2' ? 1 : w.size === '2x4' ? 2 : w.size === '4x2' ? 3 : w.size === '6x4' ? 10 : 6;
      const cols = w.size === '2x2' || w.size === '2x4' ? 1 : w.size === '6x4' ? 5 : 3;
      const shown = layout === 'grid' ? pins.slice(0, room) : [pins[slide % pins.length]];
      box.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.className = `pn-${layout === 'grid' ? 'grid' : 'one'}` + (d.titles ? ' titles' : '') + (d.showSource ? ' sources' : '');
      if (layout === 'grid') wrap.style.setProperty('--cols', String(cols));
      for (const p of shown) {
        const a = document.createElement('a');
        a.className = 'pn-pin';
        a.href = p.link;
        a.title = p.title || 'Open on Pinterest';
        a.innerHTML = '<img alt="" loading="lazy" referrerpolicy="no-referrer"><span class="pn-cap"><b></b><small></small></span>';
        a.querySelector('img').src = p.img;
        a.querySelector('img').alt = p.title || '';
        a.querySelector('b').textContent = p.title || '';
        a.querySelector('small').textContent = `${p.source} · ${ago(p.date)}`;
        wrap.append(a);
      }
      box.append(wrap);
      if (layout !== 'grid' && pins.length > 1) {
        const nav = document.createElement('div');
        nav.className = 'pn-nav';
        nav.innerHTML = `<button type="button" aria-label="Previous pin">${ICONS.up}</button><span>${(slide % pins.length) + 1} / ${pins.length}</span><button type="button" aria-label="Next pin">${ICONS.up}</button>`;
        const [prev, next] = nav.querySelectorAll('button');
        prev.addEventListener('click', () => { slide = (slide - 1 + pins.length) % pins.length; draw(); });
        next.addEventListener('click', () => { slide = (slide + 1) % pins.length; draw(); });
        box.append(nav);
      }
      if (note) { const n = document.createElement('p'); n.className = 'pn-note'; n.textContent = note; box.append(n); }
      api.setCount(pins[0]?.date ? `new ${ago(pins[0].date)}` : '');
    }

    async function load(force = false) {
      let feeds;
      if (d.source === 'account') {
        if (!(await P.isSignedIn())) return message('Sign in to Pinterest to see new pins from people you follow.', 'Connect Pinterest');
        try { feeds = await P.accountFeeds({ force }); } catch (e) { return message(e.message || 'Couldn’t reach Pinterest.', 'Settings'); }
        if (!feeds.length) return message('You don’t follow anyone on Pinterest yet, so there are no new pins to show.');
      } else {
        feeds = (d.links || []).map(P.toFeed).filter(Boolean);
        if (!feeds.length) return message('Fresh pins from the boards and people you like.', 'Connect Pinterest');
      }
      if (!pins.length) box.innerHTML = `<div class="pn-grid loading" style="--cols:3">${'<span class="pn-pin"></span>'.repeat(6)}</div>`;
      const { pins: got, failed } = await P.loadPins(feeds, { max: 24, force });
      if (!body.isConnected) return;
      note = failed.length && got.length ? `Couldn’t load ${failed.join(', ')}` : '';
      if (!got.length) return message(failed.length ? 'Couldn’t load those pins. Check the links in settings, or try again later.' : 'No pins yet.', 'Settings');
      pins = got;
      pinMemo.set(w.id, pins);
      draw();
    }

    const force = !!w._force; // "Refresh now" in settings
    delete w._force;
    if (pins.length) draw();
    load(force);
    const every = Math.max(15, d.every || 60) * 60 * 1000;
    const timer = setInterval(() => { if (!body.isConnected) return clearInterval(timer); load(); }, every);
    // Slideshow: next pin every 8 seconds, paused while the pointer is on it.
    const tick = setInterval(() => {
      if (!body.isConnected) return clearInterval(tick);
      if (d.layout === 'slides' && pins.length > 1 && !body.matches(':hover')) { slide = (slide + 1) % pins.length; draw(); }
    }, 8000);
  },
  chips: (w) => [
    { label: 'Titles', title: 'Always show pin titles (otherwise on hover)', get: () => !!w.data.titles, set: (v) => { w.data.titles = v; } },
    { label: 'Source', title: 'Which account or board each pin is from', get: () => !!w.data.showSource, set: (v) => { w.data.showSource = v; } },
  ],
  // Right-click → Settings, or the button in the widget.
  connect: {
    title: 'Connect Pinterest',
    render(box, w, { changed, redraw, close }) {
      const d = w.data;
      const acct = d.source === 'account';
      box.innerHTML = `
        <div class="wcn-tabs" role="tablist">
          <button type="button" role="tab" data-src="links" aria-selected="${!acct}">Boards &amp; people</button>
          <button type="button" role="tab" data-src="account" aria-selected="${acct}">My account</button>
        </div>
        ${acct
          ? '<ol class="wcn-steps"><li>Sign in with a Pinterest developer app (advanced).</li><li>New pins from everyone you follow show up here.</li></ol>'
          : '<ol class="wcn-steps"><li>Open a Pinterest profile or board you like.</li><li>Copy its address from the address bar, or just type <b>@name</b>.</li><li>Paste it below and press Enter. Add as many as you like.</li></ol>'}
        <div class="wcn-editor"></div>
        <div class="wcn-actions"><span></span><button type="button" class="btn primary wcn-done">Done</button></div>`;
      box.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', () => {
        if (b.dataset.src === (d.source || 'links')) return;
        d.source = b.dataset.src; changed(); redraw();
      }));
      (acct ? accountEditor : linkEditor)(box.querySelector('.wcn-editor'), w, changed, redraw);
      box.querySelector('.wcn-done').addEventListener('click', close);
      setTimeout(() => box.querySelector('.wcn-editor input')?.focus(), 50);
    },
  },
  settings: (w) => [
    { label: 'Layout', hint: 'The widget size decides how many pins fit', choice: [['grid', 'Grid'], ['one', 'One'], ['slides', 'Slides']], get: () => w.data.layout || 'grid', set: (v) => { w.data.layout = v; } },
    { label: 'Check for new pins', choice: [['30', '30m'], ['60', '1h'], ['180', '3h']], get: () => String(w.data.every || 60), set: (v) => { w.data.every = +v; } },
    { actions: [{ label: 'Refresh now', run: () => { pinMemo.delete(w.id); w._force = true; } }] },
  ],
};

function ago(t) {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return `${Math.max(1, m)}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  const days = Math.round(h / 24);
  return days < 60 ? `${days}d ago` : new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

// Links mode: paste profiles or boards.
function linkEditor(box, w, changed) {
  const d = w.data;
  box.className = 'pn-edit';
  const draw = (err = '') => {
    box.innerHTML = '';
    (d.links || []).forEach((l, i) => {
      const f = P.toFeed(l);
      const row = document.createElement('div');
      row.className = 'pn-edit-row';
      row.innerHTML = `<span></span><button type="button" class="wc-edit-btn" title="Remove">${ICONS.x}</button>`;
      row.querySelector('span').textContent = f?.label || l;
      row.querySelector('button').setAttribute('aria-label', `Remove ${f?.label || l}`);
      row.querySelector('button').addEventListener('click', () => { d.links.splice(i, 1); changed(); draw(); });
      box.append(row);
    });
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'w-input';
    input.placeholder = 'Paste a profile or board link, or @name';
    input.setAttribute('aria-label', 'Add a Pinterest account or board');
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const f = P.toFeed(input.value);
      if (!f) return draw('That doesn’t look like a Pinterest profile or board link.');
      d.links = d.links || [];
      if (d.links.some((x) => P.toFeed(x)?.feed === f.feed)) return draw('Already added.');
      d.links.push(input.value.trim());
      changed(); draw();
      box.querySelector('input')?.focus();
    });
    box.append(input);
    const hint = document.createElement('p');
    hint.className = 'pn-hint' + (err ? ' err' : '');
    hint.textContent = err || 'Press Enter to add. Works with any public account or board, no sign-in needed.';
    box.append(hint);
    if (err) input.focus();
  };
  draw();
}

// Account mode: sign in with your own Pinterest developer app.
async function accountEditor(box, w, changed, redraw) {
  box.className = 'pn-edit';
  box.innerHTML = '<p class="pn-hint">Loading…</p>';
  const auth = await P.getAuth();
  box.innerHTML = '';
  if (!P.canSignIn()) {
    box.innerHTML = '<p class="pn-hint">Sign-in works when BetterTab runs as a Chrome extension.</p>';
    return;
  }
  if (auth.token) {
    let n = '';
    try { n = `Following ${(await P.followingFeeds()).length} accounts and boards.`; } catch (e) { n = e.message; }
    box.innerHTML = '<p class="pn-hint pn-who"></p><div class="w-actions-inline"></div>';
    box.querySelector('.pn-who').textContent = `Signed in as @${auth.username || 'you'}. ${n}`;
    const acts = box.querySelector('.w-actions-inline');
    const btn = (label, fn, danger) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'w-menu-btn' + (danger ? ' danger' : '');
      b.textContent = label;
      b.addEventListener('click', async () => { b.disabled = true; try { await fn(); } finally { redraw(); changed(); } });
      acts.append(b);
    };
    btn('Update who I follow', () => P.followingFeeds({ force: true }));
    btn('Sign out', () => P.signOut(), true);
    return;
  }
  box.innerHTML = `
    <p class="pn-hint">Pinterest only lets apps sign in through your own free developer app:<br>
      1. Create an app at <a href="https://developers.pinterest.com/apps/" target="_blank" rel="noopener">developers.pinterest.com</a><br>
      2. Add this redirect URL to it:</p>
    <div class="pn-copy"><input type="text" class="w-input" readonly aria-label="Redirect URL"><button type="button" class="w-menu-btn">Copy</button></div>
    <p class="pn-hint">3. Paste its App ID and App secret here:</p>
    <input type="text" class="w-input pn-id" placeholder="App ID" autocomplete="off" spellcheck="false">
    <input type="password" class="w-input pn-secret" placeholder="App secret" autocomplete="off">
    <button type="button" class="w-menu-btn pn-connect">Sign in to Pinterest</button>
    <p class="pn-hint err" hidden></p>`;
  const url = box.querySelector('.pn-copy input');
  url.value = P.redirectUrl();
  box.querySelector('.pn-copy button').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(url.value); e.target.textContent = 'Copied'; } catch { url.select(); }
  });
  box.querySelector('.pn-id').value = auth.appId || '';
  box.querySelector('.pn-secret').value = auth.secret || '';
  const err = box.querySelector('.err');
  const go = box.querySelector('.pn-connect');
  go.addEventListener('click', async () => {
    go.disabled = true;
    go.textContent = 'Waiting for Pinterest…';
    err.hidden = true;
    try {
      await P.signIn(box.querySelector('.pn-id').value, box.querySelector('.pn-secret').value);
      redraw(); changed();
    } catch (e) {
      err.textContent = e.message || 'Sign-in didn’t work.';
      err.hidden = false;
      go.disabled = false;
      go.textContent = 'Sign in to Pinterest';
    }
  });
}

/* ---------------- world clock helpers ---------------- */

// Older versions kept plain time zones and "hideDiff".
function migrateClock(d) {
  if (d.zones) { d.clocks = d.zones.map((tz) => ({ tz })); delete d.zones; }
  if (d.hideDiff) { d.diff = false; delete d.hideDiff; }
  d.clocks = d.clocks || [];
  return d;
}
const cityOf = (tz) => CITIES.find((c) => c[1] === tz)?.[0] || tz.split('/').pop().replace(/_/g, ' ');

// The city list inside the world clock's settings: rename, reorder, remove, add.
function cityEditor(box, d, changed) {
  box.className = 'wc-edit';
  const draw = () => {
    box.innerHTML = '';
    d.clocks.forEach((c, i) => {
      const row = document.createElement('div');
      row.className = 'wc-edit-row';
      row.innerHTML = `<input type="text" maxlength="24"><button type="button" class="wc-edit-btn" title="Move up">${ICONS.up}</button><button type="button" class="wc-edit-btn" title="Remove">${ICONS.x}</button>`;
      const [up, rm] = row.querySelectorAll('button');
      const input = row.querySelector('input');
      input.value = c.label || '';
      input.placeholder = cityOf(c.tz);
      input.setAttribute('aria-label', `Label for ${cityOf(c.tz)}`);
      input.addEventListener('change', () => { c.label = input.value.trim() || undefined; changed(); });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
      up.setAttribute('aria-label', `Move ${cityOf(c.tz)} up`);
      rm.setAttribute('aria-label', `Remove ${cityOf(c.tz)}`);
      up.disabled = i === 0;
      up.addEventListener('click', () => { [d.clocks[i - 1], d.clocks[i]] = [d.clocks[i], d.clocks[i - 1]]; changed(); draw(); });
      rm.addEventListener('click', () => { d.clocks.splice(i, 1); changed(); draw(); });
      box.append(row);
    });
    if (d.clocks.length < MAX_CITIES) {
      const wrap = document.createElement('div');
      wrap.className = 'wc-search';
      wrap.innerHTML = `<input type="search" class="w-input" placeholder="Search a city or time zone (${d.clocks.length} of ${MAX_CITIES})" aria-label="Search for a city to add" autocomplete="off" spellcheck="false"><div class="wc-results" role="listbox" hidden></div>`;
      const q = wrap.querySelector('input');
      const res = wrap.querySelector('.wc-results');
      let found = [];
      const pickCity = (tz) => { d.clocks.push({ tz }); changed(); draw(); box.querySelector('.wc-search input')?.focus(); };
      const show = () => {
        found = findCities(q.value, d.clocks.map((c) => c.tz));
        res.hidden = !q.value.trim();
        res.innerHTML = found.length ? '' : '<div class="wc-none">No match. Try a bigger city nearby.</div>';
        const now = new Date();
        found.forEach(([name, tz], i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'wc-result' + (i === 0 ? ' sel' : '');
          b.setAttribute('role', 'option');
          b.innerHTML = '<span class="wc-r-name"></span><span class="wc-r-sub"></span>';
          b.firstChild.textContent = name;
          b.lastChild.textContent = `${tz.split('/')[0].replace(/_/g, ' ')} · ${fmtTime(now, { tz })}`;
          b.addEventListener('click', () => pickCity(tz));
          res.append(b);
        });
      };
      q.addEventListener('input', show);
      q.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && found[0]) { e.preventDefault(); pickCity(found[0][1]); }
        if (e.key === 'Escape' && q.value) { e.stopPropagation(); q.value = ''; show(); }
      });
      box.append(wrap);
    } else {
      box.insertAdjacentHTML('beforeend', `<p class="wc-edit-note">That's the most: ${MAX_CITIES} cities. Remove one to add another.</p>`);
    }
  };
  draw();
}


// [city, IANA time zone]
const CITIES = [
  ['Honolulu', 'Pacific/Honolulu'], ['Anchorage', 'America/Anchorage'], ['Los Angeles', 'America/Los_Angeles'],
  ['Vancouver', 'America/Vancouver'], ['Denver', 'America/Denver'], ['Mexico City', 'America/Mexico_City'],
  ['Chicago', 'America/Chicago'], ['Toronto', 'America/Toronto'], ['New York', 'America/New_York'],
  ['Bogotá', 'America/Bogota'], ['São Paulo', 'America/Sao_Paulo'], ['Buenos Aires', 'America/Argentina/Buenos_Aires'],
  ['Reykjavík', 'Atlantic/Reykjavik'], ['London', 'Europe/London'], ['Lisbon', 'Europe/Lisbon'], ['Lagos', 'Africa/Lagos'],
  ['Paris', 'Europe/Paris'], ['Berlin', 'Europe/Berlin'], ['Amsterdam', 'Europe/Amsterdam'], ['Madrid', 'Europe/Madrid'],
  ['Rome', 'Europe/Rome'], ['Stockholm', 'Europe/Stockholm'], ['Cairo', 'Africa/Cairo'], ['Johannesburg', 'Africa/Johannesburg'],
  ['Athens', 'Europe/Athens'], ['Istanbul', 'Europe/Istanbul'], ['Moscow', 'Europe/Moscow'], ['Nairobi', 'Africa/Nairobi'],
  ['Riyadh', 'Asia/Riyadh'], ['Dubai', 'Asia/Dubai'], ['Karachi', 'Asia/Karachi'], ['Delhi', 'Asia/Kolkata'],
  ['Kathmandu', 'Asia/Kathmandu'], ['Dhaka', 'Asia/Dhaka'], ['Bangkok', 'Asia/Bangkok'], ['Jakarta', 'Asia/Jakarta'],
  ['Singapore', 'Asia/Singapore'], ['Hong Kong', 'Asia/Hong_Kong'], ['Shanghai', 'Asia/Shanghai'], ['Manila', 'Asia/Manila'],
  ['Seoul', 'Asia/Seoul'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney'], ['Melbourne', 'Australia/Melbourne'],
  ['Auckland', 'Pacific/Auckland'],
];

// Every city the browser knows a time zone for, plus the friendlier names in CITIES.
let ALL_ZONES = null;
function zoneList() {
  if (!ALL_ZONES) {
    const seen = new Set(CITIES.map((c) => c[1]));
    let zones = [];
    try { zones = Intl.supportedValuesOf('timeZone'); } catch { /* older browser */ }
    ALL_ZONES = [...CITIES, ...zones.filter((tz) => tz.includes('/') && !seen.has(tz)).map((tz) => [tz.split('/').pop().replace(/_/g, ' '), tz])];
  }
  return ALL_ZONES;
}
function findCities(text, taken) {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const score = ([name, tz]) => {
    const n = name.toLowerCase(), z = tz.toLowerCase().replace(/_/g, ' ');
    if (n === q) return 4;
    if (n.startsWith(q)) return 3;
    if (n.split(/[\s-]/).some((x) => x.startsWith(q))) return 2;
    return z.includes(q) ? 1 : 0;
  };
  return zoneList().filter((c) => !taken.includes(c[1])).map((c) => [c, score(c)]).filter((x) => x[1] > 0)
    .sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0]);
}

// Minutes ahead of UTC in a time zone right now.
function offsetMin(date, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(date).map((x) => [x.type, +x.value]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - date.getTime()) / 60000);
}
// -1, 0 or 1: the zone's calendar day compared with here.
function dayDiff(date, tz) {
  const ymd = (o) => new Intl.DateTimeFormat('en-CA', { ...o, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  const a = ymd({ timeZone: tz }), b = ymd({});
  return a === b ? 0 : a > b ? 1 : -1;
}
function fmtHrs(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/* ---------------- layer ---------------- */

/** A widget type this build can draw. Inherited names such as "constructor" are not types. */
export const isKnownWidget = (type) => typeof type === 'string' && Object.hasOwn(WIDGET_TYPES, type);

export function createWidgetLayer({ layer, toolbar, getList, getMode, save, getBounds, getSettings, apps, modes }) {
  const mounted = new Map();
  const gap = 16;
  layer.innerHTML = '<div class="w-slot"></div><div class="w-protected"></div><div class="w-free"></div><div class="w-shelf" role="region" aria-label="Widgets" hidden></div>';
  const free = layer.querySelector('.w-free');
  const slot = layer.querySelector('.w-slot');
  const protectedEl = layer.querySelector('.w-protected');
  const shelf = layer.querySelector('.w-shelf');
  const layoutStore = createLayoutStore(store, render);
  let editing = false;
  let showShelf = false;
  let activeMode;
  let drag;
  let needsReset = false;
  let visibleRects = new Map();
  const migrating = new Set();
  const layout = () => layoutStore.get(getMode());
  const freeMode = () => layout().free?.value ?? !!getSettings()?.widgetsFree;
  const locked = () => !!layout().locked?.value;
  const compact = () => innerWidth <= 720 || innerHeight < 480;
  const change = async (patch, mode = getMode()) => {
    try {
      await layoutStore.change(mode, patch);
      return true;
    } catch {
      showNoRoom('Could not save the layout. Try again.');
      return false;
    }
  };

  // Legacy fractional positions take precedence. For early saves with only grid coordinates,
  // translate from the old grid geometry (including its screen-based cell sizing).
  function legacyGrid(b, list, viewport) {
    const chromeHeight = Math.max(0, outerHeight - innerHeight);
    const fullW = Math.max(innerWidth, screen.availWidth || innerWidth);
    const fullH = Math.max(innerHeight, (screen.availHeight || innerHeight) - chromeHeight);
    const width = b.right - b.left + fullW - innerWidth;
    const height = b.bottom - b.top + fullH - innerHeight;
    const ratio = 2 / 9;
    const small = Math.min(212, Math.max(150, fullH * 0.2));
    const across = fullW < 1600 ? 14 : Math.max(14, Math.floor((width / (small * 0.45) + ratio) / (1 + ratio)));
    const fullUnit = width / (across + (across - 1) * ratio);
    let rows = Math.floor((height + fullUnit * ratio) / (fullUnit * (1 + ratio)));
    let unit = fullUnit;
    let ratioY = ratio;
    if (rows % 2 === 1) {
      const next = rows + 1;
      const tight = Math.min(unit, height / (next + (next - 1) * ratio * 0.6));
      if (tight >= unit * 0.93) {
        rows = next;
        unit = tight;
        ratioY = (height - rows * unit) / ((rows - 1) * unit);
      }
    }
    const ratioX = (width - across * unit) / ((across - 1) * unit);
    const down = Math.max(2, rows, ...list.filter((w) => Number.isFinite(w.gy)).map((w) => w.gy + (CELLS[w.size] || CELLS["4x2"])[1]));
    const viewW = b.right - b.left;
    unit = Math.max(
      Math.min(unit, viewW / (across + (across - 1) * ratioX), (b.bottom - b.top) / (down + (down - 1) * ratioY)),
      Math.min(unit, 140 / (2 + ratioX)),
    );
    const pitch = unit * (1 + ratioX);
    const left = b.left + Math.max(0, (viewW - across * pitch + unit * ratioX) / 2);
    return { left, top: b.top, pitch, pitchY: unit * (1 + ratioY), viewport };
  }

  function geometry(bounds = getBounds()) {
    const viewport = { width: innerWidth, height: innerHeight };
    const unit = Math.max(28, Math.min(91, viewport.height * 0.095, (bounds.right - bounds.left) / 20.8));
    const gutter = gap;
    const pitch = unit + gutter;
    const zones = ['#greetText', '#clock', '#date', '#search'].flatMap((selector) => {
      const el = document.querySelector(selector);
      const r = el?.getBoundingClientRect();
      if (!r?.width || !r.height) return [];
      const parent = el.offsetParent;
      // Measure the settled boxes. Clock entrance and search FLIP animations
      // move the painted elements without changing their layout offsets.
      if (parent?.classList.contains('time')) {
        return [padRect({ x: r.x, y: parent.offsetTop + el.offsetTop, width: r.width, height: r.height }, gap)];
      }
      if (parent?.classList.contains('dock-wrap')) {
        return [padRect({
          x: parent.offsetLeft + el.offsetLeft, y: parent.offsetTop + el.offsetTop,
          width: el.offsetWidth, height: el.offsetHeight,
        }, gap)];
      }
      return [padRect(r, gap)];
    });
    return { bounds, viewport, unit, gutter, pitch, zones };
  }

  function widgetSize(size, g) {
    const [cols, rows] = CELLS[size] || CELLS['4x2'];
    return { width: cols * g.pitch - g.gutter, height: rows * g.pitch - g.gutter };
  }

  function anchor(w, size, g, hint = w.layoutHint) {
    const side = hint?.side ?? w.dock;
    if (side === 'center') return { x: (g.viewport.width - size.width) / 2, y: (g.bounds.top + g.bounds.bottom - size.height) / 2 };
    const left = side === 'left';
    return {
      x: left ? g.bounds.left : g.bounds.right - size.width,
      y: g.bounds.top + (hint?.row ?? 0) * g.pitch,
    };
  }

  function placements(list, g, record = layout()) {
    list = list.filter((w) => !w.libraryDisabled);
    const oldGrid = !record.resetAt && list.some(needsLegacyGrid)
      ? legacyGrid(g.bounds, list, g.viewport) : null;
    const items = list.map((w) => {
      const size = widgetSize(w.size, g);
      const saved = Object.hasOwn(record.positions ?? {}, w.id) && record.positions[w.id];
      const legacy = !record.resetAt && legacyPosition(w, oldGrid);
      const position = saved || legacy;
      return {
        id: w.id, size, priority: saved?.at ?? (legacy ? 1 : 0),
        want: position ? viewportPosition(position, g.viewport) : anchor(w, size, g),
      };
    });
    return resolveLayout(items, g.bounds, g.zones, g.pitch, gap);
  }

  const needsLegacyGrid = (w) => !(Number.isFinite(w.x) && Number.isFinite(w.y)) &&
    Number.isFinite(w.gx) && Number.isFinite(w.gy);

  function migrateGridPositions(list, g) {
    const mode = getMode();
    const record = layout();
    if (record.resetAt || migrating.has(mode) || innerWidth < 1100 || g.bounds.bottom <= g.bounds.top) return;
    const missing = list.filter((w) => needsLegacyGrid(w) && !Object.hasOwn(record.positions ?? {}, w.id));
    if (!missing.length) return;
    const grid = legacyGrid(g.bounds, list, g.viewport);
    const legacy = Object.fromEntries(missing.map((w) => [w.id, legacyPosition(w, grid)]));
    migrating.add(mode);
    change({ legacy }, mode).finally(() => migrating.delete(mode));
  }

  function obstaclesFor(id, g) {
    return [...g.zones, ...Array.from(visibleRects, ([other, rect]) => other === id ? null : padRect(rect, gap)).filter(Boolean)];
  }

  // App folder: how many apps fit, and the next size up when it's full.
  const FOLDER_SIZES = ['2x2', '4x2', '4x4'];
  const folderCols = (size) => (size === '6x4' ? 6 : size === '2x2' || size === '2x4' ? 2 : 4);
  const folderRows = (size) => (size === '2x2' || size === '4x2' ? 2 : 4);
  const folderCap = (size) => folderCols(size) * folderRows(size);
  // Grow the folder until it can hold n apps. False when the page has no room.
  function fitFolder(w, n) {
    while (folderCap(w.size) < n) {
      const i = FOLDER_SIZES.indexOf(w.size === '2x4' ? '4x2' : w.size); // tall grows to 4x4 next
      if (i < 0 || i >= FOLDER_SIZES.length - 1) { showNoRoom(); return false; }
      if (!resizeTo(w, FOLDER_SIZES[i + 1])) return false;
    }
    return true;
  }

  // Size changes from the gear menu. False when the bigger size has no room.
  function resizeTo(w, size) {
    const g = geometry();
    const next = widgetSize(size, g);
    const current = visibleRects.get(w.id) ?? anchor(w, next, g);
    if (!compact() && !nearestPlacement(current, next, g.bounds, obstaclesFor(w.id, g))) {
      showNoRoom();
      return false;
    }
    w.size = size;
    return true;
  }

  function build(w) {
    if (!isKnownWidget(w.type)) return null; // a type this build doesn't know is not drawn
    const type = WIDGET_TYPES[w.type];
    const el = document.createElement('section');
    applySize(w);
    const look = lookOf(w);
    el.className = `widget type-${w.type} size-${w.size}`
      + (nameShown(w) ? '' : ' no-name')
      + (look === 'own' ? ' theme-own' : look !== 'glass' ? ' bg-' + look : '');
    el.dataset.id = w.id;
    // Every widget gets this same header: icon, name, count. Settings open from the right-click menu.
    el.innerHTML = `<header class="w-head" title="Right-click for settings"><span class="w-icon">${type.icon}</span><span class="w-name"></span><span class="w-count"></span></header><div class="w-body"></div>`;
    el.querySelector('.w-name').textContent = w.data.title || type.name;
    const count = el.querySelector('.w-count');
    if (['meetings', 'calendar', 'focus-task'].includes(w.type)) loadFeatureStyles();
    el.disposeWidget = type.mount(el.querySelector('.w-body'), w, {
      featureStyles: loadFeatureStyles,
      save, settings: getSettings, apps,
      setCount: (t) => { count.textContent = t; },
      openSettings: () => openConnect(w), // empty states ('Choose cities' etc.) open Settings
      folderCap, folderCols, folderRows, fitFolder: (n) => fitFolder(w, n),
      openPicker: (at) => openPicker(w, at),
      refresh: () => refresh(w),
      connect: () => openConnect(w),
      // 'Settings' from inside a widget (e.g. an empty world clock's 'Choose cities')
    });
    addHandle(el, w, type.name);
    return el;
  }

  async function remove(w) {
    const hasData = w.type === 'todo' && w.data.items?.length;
    if (hasData && !(await uiConfirm({ title: 'Remove this widget?', message: 'Its tasks are removed too.', confirmLabel: 'Remove', danger: true }))) return;
    const list = getList();
    const index = list.findIndex((item) => item.id === w.id);
    if (index < 0) return;
    list.splice(index, 1);
    save(); render();
  }

  // Redraw one widget after a setting changed, keeping its place.
  function refresh(w) {
    const old = mounted.get(w.id);
    if (!old) return;
    const el = build(w);
    if (!el) return;
    old.disposeWidget?.();
    old.replaceWith(el);
    mounted.set(w.id, el);
    render();
    if (menuFor === w) { el.classList.add('w-editing'); placeMenu(w); }
  }

  /* ---------- settings menu (one, shared by every widget) ---------- */
  const menu = document.createElement('div');
  menu.className = 'menu w-menu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Appearance');
  menu.hidden = true;
  document.body.append(menu);
  let menuFor = null;
  /* ---------- Settings (what the widget shows) and Appearance (how it looks) ---------- */
  // Both open beside the widget. Settings is wider when it needs to be (connecting a calendar, Pinterest).
  // A type with `connect: { title, render(box, w, { done, close, changed, redraw }) }` shows that first in Settings.
  let menuMode = 'settings';
  const canEdit = (type) => !!(type?.connect || type?.settings || type?.editFocus);
  function openConnect(w, at = null) {
    const type = WIDGET_TYPES[w.type];
    // Nothing to set: Settings just puts you in the widget (e.g. a sticky note's text).
    if (!type?.connect && !type?.settings) {
      closeMenu();
      mounted.get(w.id)?.querySelector(type?.editFocus || 'textarea, input')?.focus();
      return;
    }
    openMenu(w, at, 'edit');
  }

  function closeMenu() {
    if (menu.hidden) return;
    mounted.get(menuFor?.id)?.classList.remove('w-editing');
    menu.hidden = true;
    menuFor = null;
  }
  document.addEventListener('pointerdown', (e) => { if (!menu.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  function openMenu(w, at = null, mode = 'settings') {
    closeMenu();
    menuMode = mode;
    menu.classList.toggle('w-menu-edit', mode === 'edit' && !!WIDGET_TYPES[w.type]?.connect);
    menuFor = w;
    mounted.get(w.id)?.classList.add('w-editing');
    drawMenu(w);
    menu.hidden = false;
    placeMenu(w, at);
    menu.querySelector('input, button:not(:disabled), select')?.focus({ preventScroll: true });
  }

  // Beside the widget (the side with more room) so changes stay visible while you make them.
  // A popup that grows or shrinks after it opens (a connect panel filling in, a setting that adds rows,
  // a fold-out) is placed again: moved up as far as the top of the screen so it fits, and only when it's
  // taller than the screen does it scroll (its max-height is the screen's height).
  const refit = (box, getW) => {
    let last = 0;
    const again = () => {
      const w = getW();
      if (box.hidden || !w) return;
      tidyHints(box);
      const h = box.offsetHeight;
      if (h === last) return;
      last = h;
      placeMenu(w, null, box);
    };
    new ResizeObserver(again).observe(box);
    addEventListener('resize', () => { last = 0; again(); });
  };

  function placeMenu(w, at = null, box = menu) {
    const el = mounted.get(w.id);
    const mw = box.offsetWidth, mh = box.offsetHeight, gap = 12;
    const clampTop = (t) => Math.max(8, Math.min(t, innerHeight - mh - 8));
    const r = el?.getBoundingClientRect();
    if (r?.width) {
      const roomR = innerWidth - r.right - gap - 8, roomL = r.left - gap - 8;
      if (roomR >= mw || roomL >= mw) {
        box.style.left = (roomR >= roomL ? r.right + gap : r.left - gap - mw) + 'px';
        box.style.top = clampTop(r.top) + 'px';
        return;
      }
      const left = Math.max(8, Math.min(r.left, innerWidth - mw - 8)) + 'px';
      if (innerHeight - r.bottom - gap - 8 >= mh) { box.style.left = left; box.style.top = r.bottom + gap + 'px'; return; }
      if (r.top - gap - 8 >= mh) { box.style.left = left; box.style.top = r.top - gap - mh + 'px'; return; }
    }
    // No room around it: at the pointer, or over the widget's corner.
    const x = at?.clientX ?? r?.right ?? innerWidth / 2;
    const y = at?.clientY ?? r?.top ?? 8;
    box.style.left = Math.max(8, Math.min(x - mw, innerWidth - mw - 8)) + 'px';
    box.style.top = clampTop(y) + 'px';
  }

  function drawMenu(w) {
    if (!isKnownWidget(w.type)) return;
    const type = WIDGET_TYPES[w.type];
    // The widget's own settings first, then how it looks. On/off things share one row of pills.
    const own = type.settings?.(w, { apps, openPicker: () => openPicker(w), fitFolder: (n) => fitFolder(w, n) }) || [];
    const sizes = type.dynamicSize && w.data.compact ? [] : sizesOf(w.type); // a compact folder is always 2×2
    if (menuMode === 'edit') return drawEdit(w, type, own);
    menu.setAttribute('aria-label', 'Appearance');
    const rows = [
      ...(sizes.length > 1 ? [{
        label: 'Size', choice: sizes, redraw: true, get: () => w.size,
        ...(type.dynamicSize ? { hint: 'Grows by itself when it fills up' } : {}),
        set: (v) => {
          // A folder can't shrink below the apps in it.
          const n = (w.data.ids || []).length;
          if (type.dynamicSize && folderCap(v) < n) { showNoRoom(`That size holds ${folderCap(v)} apps. Take some out first.`); return; }
          resizeTo(w, v);
        },
      }] : []),
      { label: 'Theme', choice: themesOf(type), get: () => lookOf(w), set: (v) => { w.bg = v; } },
    ];
    const chips = [
      ...(type.chips?.(w) || []),
    ];
    if (chips.length) rows.push({ label: 'Show', chips });
    menu.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'w-menu-head';
    head.innerHTML = `<span class="w-menu-icon">${type.icon}</span><div class="w-menu-titles"><div class="w-menu-title"></div><div class="w-menu-kind"></div></div>`;
    head.querySelector('.w-menu-title').textContent = w.data.title || type.name;
    head.querySelector('.w-menu-kind').textContent = w.data.title && w.data.title !== type.name ? type.name : 'Appearance';
    menu.append(head);
    for (const it of rows) menu.append(menuRow(w, it));
    const foot = menuRow(w, { actions: [{ label: 'Remove widget', danger: true, run: () => remove(w), keepClosed: true }] });
    foot.classList.add('w-menu-foot');
    menu.append(foot);
  }

  function drawEdit(w, type, own) {
    menu.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'w-menu-head';
    menu.setAttribute('aria-label', 'Settings');
    head.innerHTML = `<span class="w-menu-icon">${type.icon}</span><div class="w-menu-titles"><div class="w-menu-title"></div><div class="w-menu-kind">Settings</div></div>`;
    head.querySelector('.w-menu-title').textContent = type.connect?.title || w.data.title || type.name;
    menu.append(head);
    if (type.connect) {
      const box = document.createElement('div');
      box.className = 'wcn-body';
      menu.append(box);
      type.connect.render(box, w, {
        changed: () => { save(); refresh(w); },
        done: () => { save(); refresh(w); closeMenu(); },
        close: () => closeMenu(),
        redraw: () => { if (menuFor === w) { drawMenu(w); placeMenu(w); } },
      });
    }
    if (own.length && type.connect) menu.append(Object.assign(document.createElement('div'), { className: 'w-menu-section', textContent: 'More' }));
    for (const it of own) menu.append(menuRow(w, it));
  }

  /* ---------- App folder: "Add apps" popup (same look as the settings menu) ---------- */
  const picker = document.createElement('div');
  picker.className = 'menu w-menu fd-picker';
  picker.setAttribute('role', 'dialog');
  picker.setAttribute('aria-label', 'Add apps to the folder');
  picker.hidden = true;
  document.body.append(picker);
  refit(menu, () => menuFor);
  refit(picker, () => pickFor);
  let pickFor = null;
  function closePicker() {
    if (picker.hidden) return;
    mounted.get(pickFor?.id)?.classList.remove('w-editing');
    picker.hidden = true;
    pickFor = null;
  }
  document.addEventListener('pointerdown', (e) => { if (!picker.contains(e.target) && !e.target.closest?.('.fd-add')) closePicker(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePicker(); });

  function openPicker(w, at = null) {
    if (pickFor === w) return closePicker();
    closeMenu(); closePicker();
    pickFor = w;
    mounted.get(w.id)?.classList.add('w-editing');
    picker.innerHTML = `
      <div class="w-menu-head"><span class="w-menu-icon">${WIDGET_TYPES.folder.icon}</span><div class="w-menu-titles"><div class="w-menu-title">Add apps</div><div class="w-menu-kind"></div></div></div>
      <input type="search" class="w-input fd-find" placeholder="Search your apps" aria-label="Search your apps" autocomplete="off" spellcheck="false">
      <div class="fd-pick-list" role="listbox" aria-multiselectable="true"></div>
      <div class="s-row w-actions w-menu-foot"><button type="button" class="w-menu-btn fd-done">Done</button></div>`;
    picker.querySelector('.w-menu-kind').textContent = `to ${w.data.title || 'App folder'}`;
    const find = picker.querySelector('.fd-find');
    find.addEventListener('input', () => drawPicker(w));
    picker.querySelector('.fd-done').addEventListener('click', closePicker);
    drawPicker(w);
    picker.hidden = false;
    placeMenu(w, at, picker);
    find.focus({ preventScroll: true });
  }

  // This folder's apps (ticked) first, then the rest of your apps, filtered by the search box.
  function drawPicker(w) {
    const list = picker.querySelector('.fd-pick-list');
    const q = picker.querySelector('.fd-find').value.trim().toLowerCase();
    const mine = (w.data.ids || []).filter((id) => apps.all().some((a) => a.id === id));
    const rows = [...mine.map((id) => apps.all().find((a) => a.id === id)), ...apps.all().filter((a) => !mine.includes(a.id))]
      .filter((a) => !q || a.name.toLowerCase().includes(q));
    list.innerHTML = rows.length ? '' : `<p class="fd-empty">${q ? 'No app matches that.' : 'No apps yet. Add some to the bar with + first.'}</p>`;
    for (const app of rows) {
      const on = mine.includes(app.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fd-pick-row';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(on));
      b.innerHTML = '<img alt="" draggable="false"><span></span><i class="fd-tick" aria-hidden="true"></i>';
      b.querySelector('img').src = apps.icon(app);
      b.querySelector('span').textContent = app.name;
      b.addEventListener('click', () => {
        const ids = w.data.ids = w.data.ids || [];
        const here = ids.filter((id) => apps.all().some((a) => a.id === id)).length;
        if (on) w.data.ids = ids.filter((id) => id !== app.id);
        else { if (!w.data.compact && !fitFolder(w, here + 1)) return; ids.push(app.id); }
        save(); apps.changed(); refresh(w);
        mounted.get(w.id)?.classList.add('w-editing');
        drawPicker(w);
        placeMenu(w, null, picker);
      });
      list.append(b);
    }
  }

  // Rows are built from the main Settings page's own pieces (s-row, s-title, s-hint, toggle, s-seg).
  function menuRow(w, it) {
    let hintEl = null;
    const commit = (v) => {
      it.set(v); save(); refresh(w);
      if (it.redraw) return drawMenu(w);
      if (hintEl && typeof it.hint === 'function') { hintEl.textContent = it.hint(); hintEl.hidden = !hintEl.textContent; }
    };
    const labelBlock = () => {
      const l = document.createElement('div');
      l.className = 's-label';
      l.innerHTML = '<div class="s-title"></div>';
      l.firstChild.textContent = it.label;
      const hint = typeof it.hint === 'function' ? it.hint() : it.hint;
      if (hint !== undefined) { hintEl = document.createElement('div'); hintEl.className = 's-hint'; hintEl.textContent = hint || ''; hintEl.hidden = !hint; l.append(hintEl); }
      if (it.title) l.title = it.title;
      return l;
    };
    if (it.note) {
      const p = document.createElement('p');
      p.className = 'w-menu-note';
      p.textContent = it.note;
      return p;
    }
    if (it.section) {
      const h = document.createElement('div');
      h.className = 'w-menu-section';
      h.textContent = it.section;
      return h;
    }
    if (it.custom) {
      const row = document.createElement('div');
      row.className = 's-row w-wrap w-custom';
      if (it.label) row.append(labelBlock());
      const box = document.createElement('div');
      it.custom(box, () => { save(); refresh(w); }, () => { if (menuFor === w) drawMenu(w); });
      box.classList.add('w-custom-box');
      row.append(box);
      return row;
    }
    if (it.chips) {
      const row = document.createElement('div');
      row.className = 's-row w-wrap';
      const box = document.createElement('div');
      box.className = 'w-chips';
      for (const c of it.chips) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'w-chip';
        b.textContent = c.label;
        if (c.title) b.title = c.title;
        b.setAttribute('aria-pressed', String(!!c.get()));
        b.addEventListener('click', () => {
          const on = b.getAttribute('aria-pressed') !== 'true';
          b.setAttribute('aria-pressed', String(on));
          it.set = (v) => c.set(v);
          commit(on);
        });
        box.append(b);
      }
      row.append(labelBlock(), box);
      return row;
    }
    if (it.actions) {
      const row = document.createElement('div');
      row.className = 's-row w-actions';
      for (const a of it.actions) row.append(menuRow(w, a));
      return row;
    }
    if (it.run) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'w-menu-btn' + (it.danger ? ' danger' : '');
      b.textContent = it.label;
      if (it.title) b.title = it.title;
      b.disabled = !!it.disabled?.();
      b.addEventListener('click', async () => {
        if (it.keepClosed) { closeMenu(); return it.run(); }
        await it.run();
        save(); refresh(w);
        if (menuFor === w) drawMenu(w);
      });
      return b;
    }
    const row = document.createElement(it.choice ? 'div' : 'label');
    row.className = 's-row';
    if (it.stepper) {
      // − value + : for numbers like minutes
      const { min = 0, max = 99, step = 1, unit = '', zero } = it.stepper;
      const row = document.createElement('div');
      row.className = 's-row';
      const box = document.createElement('div');
      box.className = 'w-stepper';
      box.innerHTML = '<button type="button" aria-label="Less">−</button><output></output><button type="button" aria-label="More">+</button>';
      const [less, more] = box.querySelectorAll('button');
      const out = box.querySelector('output');
      const show = () => {
        const v = it.get();
        out.textContent = v === 0 && zero ? zero : `${v} ${unit}`.trim();
        less.disabled = v <= min; more.disabled = v >= max;
      };
      const bump = (dir) => { const v = Math.min(max, Math.max(min, it.get() + dir * step)); if (v !== it.get()) { commit(v); show(); } };
      less.addEventListener('click', () => bump(-1));
      more.addEventListener('click', () => bump(1));
      show();
      row.append(labelBlock(), box);
      return row;
    }
    if (it.choice) {
      const seg = document.createElement('div');
      seg.className = 's-seg';
      seg.setAttribute('role', 'radiogroup');
      seg.setAttribute('aria-label', it.label);
      const cur = it.get();
      for (const [value, label] of it.choice) {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(value === cur));
        b.textContent = label;
        b.addEventListener('click', () => {
          seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
          commit(value);
        });
        seg.append(b);
      }
      if (it.choice.reduce((n, c) => n + c[1].length, 0) > 14) row.classList.add('w-wrap'); // long options go under the label
      row.append(labelBlock(), seg);
      return row;
    }
    const input = document.createElement('input');
    if (it.text) {
      row.classList.add('w-wrap');
      input.type = 'text';
      input.className = 'w-input';
      input.maxLength = it.max || 40;
      input.value = it.get() || '';
      input.placeholder = it.placeholder || '';
      input.addEventListener('change', () => commit(input.value.trim()));
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    } else {
      input.type = 'checkbox';
      input.className = 'toggle';
      input.checked = !!it.get();
      input.addEventListener('change', () => commit(input.checked));
    }
    row.append(labelBlock(), input);
    return row;
  }

  function render() {
    const mode = getMode();
    if (!mode) return;
    if (mode !== activeMode) {
      activeMode = mode;
      editing = false;
      showShelf = mode === 'focus' && compact();
      needsReset = true;
    }
    if (locked() || compact() || layer.classList.contains('hidden-widgets')) editing = false;
    if (drag) {
      if (!editing) drag.cancel();
      else return; // finish against fresh geometry, without remounting a captured pointer
    }
    if (needsReset) {
      for (const el of mounted.values()) { el.disposeWidget?.(); el.remove(); }
      mounted.clear();
      needsReset = false;
    }
    const list = getList().filter((w) => isKnownWidget(w?.type) && !w.libraryDisabled);
    list.forEach(applySize);
    const ids = new Set(list.map((w) => w.id));
    for (const [id, el] of mounted) if (!ids.has(id)) { el.disposeWidget?.(); el.remove(); mounted.delete(id); }
    const g = geometry();
    const { placed, overflow } = compact()
      ? { placed: new Map(), overflow: list.map((w) => w.id) }
      : placements(list, g);
    visibleRects = placed;
    if (!compact() && !layer.classList.contains('w-hold')) migrateGridPositions(list, g);
    layer.style.setProperty('--wu', g.unit + 'px');
    layer.style.setProperty('--wg', g.gutter + 'px');
    layer.classList.toggle('layout-editing', editing);
    layer.classList.toggle('layout-compact', compact());
    const show = showShelf && overflow.length > 0;
    shelf.hidden = !show;
    shelf.style.top = g.bounds.top + 'px';
    shelf.style.bottom = Math.max(8, innerHeight - g.bounds.bottom) + 'px';

    for (const w of list) {
      const el = mounted.get(w.id) || build(w);
      mounted.set(w.id, el);
      const rect = placed.get(w.id);
      const parent = rect ? free : shelf;
      el.classList.toggle('free', !!rect);
      if (el.parentNode !== parent) parent.append(el);
      if (rect) drawRect(el, rect);
      else for (const key of ['left', 'top', 'width', 'height']) el.style[key] = '';
    }
    protectedEl.replaceChildren();
    if (editing) for (const zone of g.zones.filter((z) => overlaps(z, {
      x: g.bounds.left, y: g.bounds.top, width: g.bounds.right - g.bounds.left, height: g.bounds.bottom - g.bounds.top,
    }))) {
      const guide = document.createElement('span');
      drawRect(guide, zone);
      protectedEl.append(guide);
    }
    syncToolbar(overflow.length);
  }

  function drawRect(el, rect) {
    Object.assign(el.style, {
      left: rect.x + 'px', top: rect.y + 'px',
      width: rect.width + 'px', height: rect.height + 'px',
    });
  }

  const toast = document.createElement('div');
  toast.className = 'w-toast';
  toast.setAttribute('role', 'status');
  layer.append(toast);
  let toastTimer;
  function showNoRoom(text = 'No space for this widget') {
    toast.textContent = text;
    toast.classList.add('in');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('in'), 2200);
  }

  function addHandle(el, w, name) {
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'w-drag-handle';
    handle.title = 'Drag or use arrow keys to move';
    handle.setAttribute('aria-label', 'Move ' + name);
    handle.innerHTML = ICONS.grip;
    el.append(handle);
    handle.addEventListener('pointerdown', (e) => {
      if (!editing || drag || e.button !== 0 || !e.isPrimary) return;
      startDrag(el, handle, w.id, e);
    });
    handle.addEventListener('keydown', (e) => {
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      const rect = visibleRects.get(w.id);
      if (!delta || !rect || !editing || drag) return;
      e.preventDefault();
      e.stopPropagation();
      const g = geometry();
      const step = freeMode() ? (e.shiftKey ? 1 : 16) : g.pitch;
      const want = { x: rect.x + delta[0] * step, y: rect.y + delta[1] * step };
      const target = dropPlacement(w.id, want, rect, g);
      if (target && (target.x !== rect.x || target.y !== rect.y)) {
        change({ id: w.id, position: relativePosition(target, g.viewport) });
      }
    });
  }

  function dropPlacement(id, want, size, g) {
    return nearestPlacement(want, size, g.bounds, obstaclesFor(id, g), freeMode() ? 0 : g.pitch);
  }

  function startDrag(el, handle, id, e) {
    const rect = visibleRects.get(id);
    if (!rect) return;
    const mode = getMode();
    const pointer = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    const stop = new AbortController();
    const opts = { signal: stop.signal };
    let moved = false;
    handle.setPointerCapture(pointer);
    const preview = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      moved ||= Math.hypot(dx, dy) >= 4;
      if (!moved) return null;
      const g = geometry();
      // Storage or geometry can change during a press. Resolve again with current obstacles.
      const current = placements(getList(), g).placed;
      const blocked = [...g.zones, ...Array.from(current, ([other, r]) => other === id ? null : padRect(r, gap)).filter(Boolean)];
      const item = getList().find((w) => w.id === id);
      if (!item) return null;
      const size = widgetSize(item.size, g);
      const want = { x: rect.x + dx, y: rect.y + dy };
      const target = nearestPlacement(want, size, g.bounds, blocked, freeMode() ? 0 : g.pitch);
      slot.classList.toggle('on', !!target);
      if (target) drawRect(slot, target);
      return target && { rect: target, viewport: g.viewport };
    };
    const finish = async (ev) => {
      if (ev.pointerId !== pointer || drag?.saving) return;
      const result = editing && mode === getMode() && ev.type === 'pointerup' ? preview(ev) : null;
      const target = result?.rect;
      if (target && (rect.x !== target.x || rect.y !== target.y)) {
        drag.saving = true;
        await change({ id, position: relativePosition(target, result.viewport) }, mode);
      } else if (!target && moved && ev.type === 'pointerup') {
        showNoRoom();
      }
      cancel();
    };
    const cancel = () => {
      if (!drag) return;
      stop.abort();
      drag = null;
      if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
      slot.classList.remove('on');
      el.classList.remove('layout-dragging');
      render();
    };
    drag = { cancel };
    el.classList.add('layout-dragging');
    // Window listeners also handle mouse movement outside the handle when capture is unavailable.
    addEventListener('pointermove', (ev) => {
      if (ev.pointerId === pointer && !drag?.saving) preview(ev);
    }, opts);
    addEventListener('pointerup', finish, opts);
    addEventListener('pointercancel', finish, opts);
  }

  const { button, panel, edit, lock, snap, reset, overflowButton, library } = toolbar;
  function syncToolbar(overflow) {
    button.classList.toggle('layout-active', editing);
    edit.textContent = editing ? 'Done editing' : 'Edit Layout';
    edit.disabled = locked() || compact() || layer.classList.contains('hidden-widgets');
    lock.textContent = locked() ? 'Unlock layout' : 'Lock layout';
    snap.checked = !freeMode();
    snap.disabled = locked();
    reset.disabled = locked();
    overflowButton.hidden = !overflow;
    overflowButton.textContent = showShelf ? 'Close widget shelf' : `Show widgets (${overflow})`;
    overflowButton.setAttribute('aria-expanded', String(showShelf && overflow > 0));
  }
  function openPanel(open) {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }
  button.addEventListener('click', () => {
    if (!getMode()) return;
    openPanel(panel.hidden);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!panel.contains(e.target) && !button.contains(e.target)) openPanel(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || document.querySelector('dialog[open]') || e.key !== 'Escape' || (panel.hidden && !editing && !showShelf)) return;
    if (drag) { drag.cancel(); return; }
    openPanel(false);
    editing = false;
    showShelf = false;
    render();
    button.focus();
  });
  edit.addEventListener('click', () => {
    editing = !editing;
    openPanel(false);
    render();
    button.focus();
  });
  lock.addEventListener('click', () => change({ option: 'locked', value: !locked() }));
  snap.addEventListener('change', () => setFree(!snap.checked));
  overflowButton.addEventListener('click', () => {
    showShelf = !showShelf;
    openPanel(false);
    render();
    button.focus();
  });
  reset.addEventListener('click', async () => {
    const mode = getMode();
    openPanel(false);
    if (!(await uiConfirm({
      title: 'Reset widget layout?',
      message: 'Widgets in this mode return to automatic positions. Widget content is kept.',
      confirmLabel: 'Reset layout',
      danger: true,
    }))) return;
    if (!layoutStore.get(mode).locked?.value) await change({ reset: true }, mode);
  });

  async function setFree(value) {
    if (locked()) return;
    await change({ option: 'free', value });
    render();
  }

  /* ---------- right-click menu ---------- */
  const ctxMenu = document.createElement('div');
  ctxMenu.className = 'menu';
  ctxMenu.setAttribute('role', 'menu');
  ctxMenu.hidden = true;
  document.body.append(ctxMenu);
  let ctxFor = null, ctxAt = null;
  const closeCtx = () => { ctxMenu.hidden = true; };
  document.addEventListener('pointerdown', (e) => { if (!ctxMenu.contains(e.target)) closeCtx(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCtx(); });
  layer.addEventListener('contextmenu', (e) => {
    const el = e.target.closest('.widget');
    // keep the normal menu for typing (a sticky note is all text, so it gets the widget menu)
    if (!el || (e.target.closest('input, textarea, select') && !e.target.closest('.sn-text'))) return;
    const w = getList().find((x) => x.id === el.dataset.id);
    if (!w) return;
    e.preventDefault();
    closeMenu();
    ctxFor = w;
    ctxAt = { clientX: e.clientX, clientY: e.clientY, pointerId: -1 };
    // Folder: Add app first when the grid is full (no + tile left).
    const folderFull = w.type === 'folder' && !w.data.compact && (w.data.ids || []).length >= folderCap(w.size);
    // Other modes: "Move to Work" when there's one, "Move to…" (then pick) when there are several.
    const others = modes?.others() || [];
    const moveItem = others.length === 1
      ? `<button type="button" role="menuitem" data-act="mode" data-mode="${others[0].id}"></button>`
      : others.length > 1 ? '<button type="button" role="menuitem" data-act="move-to">Move to…</button>' : '';
    // Types with colours (sticky note): a row of swatches first.
    const colors = WIDGET_TYPES[w.type]?.colors;
    const swatches = colors ? '<div class="ctx-swatches" role="radiogroup" aria-label="Colour">'
      + colors.map(([c, name]) => `<button type="button" role="radio" data-act="color" data-color="${c}" title="${name}" aria-label="${name}" aria-checked="${(w.data.color || colors[0][0]) === c}" style="--sw:${c}"></button>`).join('')
      + '</div><hr>' : '';
    ctxMenu.innerHTML = swatches + (folderFull ? '<button type="button" role="menuitem" data-act="add-app">Add app</button><hr>' : '')
      + (canEdit(WIDGET_TYPES[w.type]) ? '<button type="button" role="menuitem" data-act="edit">Settings</button>' : '')
      + '<button type="button" role="menuitem" data-act="settings">Appearance</button>' + moveItem
      + '<hr><button type="button" role="menuitem" data-act="remove" class="danger">Remove widget</button>';
    if (others.length === 1) ctxMenu.querySelector('[data-act="mode"]').textContent = `Move to ${others[0].name}`;
    ctxMenu.hidden = false;
    const mw = ctxMenu.offsetWidth, mh = ctxMenu.offsetHeight;
    ctxMenu.style.left = Math.min(e.clientX, innerWidth - mw - 8) + 'px';
    ctxMenu.style.top = Math.max(8, Math.min(e.clientY, innerHeight - mh - 8)) + 'px';
    ctxMenu.querySelector('button').focus();
  });
  ctxMenu.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    const act = btn?.dataset.act;
    const w = ctxFor;
    if (!act || !w) return;
    if (act === 'color') {
      // Recolour in place and keep the menu open, so shades can be compared.
      w.data.color = btn.dataset.color;
      layer.querySelector(`.widget[data-id="${w.id}"]`)?.style.setProperty('--note', w.data.color);
      ctxMenu.querySelectorAll('[data-act="color"]').forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
      save();
      return;
    }
    if (act === 'move-to') {
      // Swap the menu for the list of modes, in place.
      ctxMenu.innerHTML = '<div class="ctx-title">Move to</div>';
      for (const m of modes.others()) {
        const b = document.createElement('button');
        b.type = 'button'; b.setAttribute('role', 'menuitem');
        b.dataset.act = 'mode'; b.dataset.mode = m.id; b.textContent = m.name;
        ctxMenu.append(b);
      }
      const mh = ctxMenu.offsetHeight;
      ctxMenu.style.top = Math.max(8, Math.min(parseFloat(ctxMenu.style.top), innerHeight - mh - 8)) + 'px';
      ctxMenu.querySelector('[data-act="mode"]')?.focus();
      return;
    }
    closeCtx();
    if (act === 'mode') moveToMode(w, btn.dataset.mode);
    if (act === 'settings') openMenu(w, ctxAt);
    if (act === 'edit') openConnect(w, ctxAt);
    if (act === 'remove') remove(w);
    if (act === 'add-app') {
      openPicker(w, ctxAt);
    }
  });

  function moveToMode(w, modeId) {
    const target = modes?.listOf(modeId);
    if (!target) return;
    const list = getList();
    const index = list.findIndex((item) => item.id === w.id);
    if (index < 0) return;
    target.push(list.splice(index, 1)[0]);
    save();
    render();
    if (w.type === 'folder') apps?.changed?.();
    const name = modes?.others().find((m) => m.id === modeId)?.name;
    showNoRoom(name ? `Moved to ${name}` : 'Moved to another mode');
  }

  function newWidget(type, hint, id = 'w_' + uid()) {
    const spec = WIDGET_TYPES[type];
    const w = { id, type, sz: 2, data: spec.create() };
    if (hint) w.layoutHint = hint;
    if (getSettings()?.widgetDefaultLook !== 'own') w.bg = 'glass';
    if (spec.size) w.size = spec.size;
    if (spec.hideName) w.showName = false;
    applySize(w);
    return w;
  }

  function seed(list) {
    for (const [type, side, row] of [
      ['worldclock', 'left', 0], ['todo', 'left', 2],
      ['github', 'right', 0], ['pomodoro', 'right', 2],
    ]) {
      const id = 'starter_' + type;
      if (!list.some((w) => w.id === id)) list.push(newWidget(type, { side, row }, id));
    }
  }

  function add(type) {
    const w = newWidget(type);
    getList().push(w);
    save();
    render();
    const el = mounted.get(w.id);
    el?.classList.add('just-added');
    setTimeout(() => el?.classList.remove('just-added'), 700);
    if (shelf.contains(el) && shelf.hidden) {
      showShelf = true;
      render();
    }
    el?.querySelector('input')?.focus();
  }

  const enabled = (type) => getList().some((w) => w.type === type && !w.libraryDisabled);
  function setEnabled(type, value) {
    const copies = getList().filter((w) => w.type === type);
    if (value && !copies.length) { add(type); return; }
    for (const widget of copies) {
      if (value) delete widget.libraryDisabled;
      else widget.libraryDisabled = true;
    }
    save();
    render();
  }

  let libraryOpen = false;
  async function openLibrary(mode) {
    if (libraryOpen || document.querySelector('.btf-library[open]')) return;
    libraryOpen = true;
    openPanel(false);
    try {
      const [{ openWidgetLibrary }] = await Promise.all([import('./widget-library.js'), loadFeatureStyles()]);
      openWidgetLibrary({ types: WIDGET_TYPES, enabled, setEnabled, mode });
    } finally { libraryOpen = false; }
  }
  library.addEventListener('click', () => openLibrary(library.dataset.mode));

  // Keep watching can reserve more room only if every currently placed widget still fits.
  function fitsAbove(bottom) {
    return Array.from(visibleRects.values()).every((rect) => rect.y + rect.height <= bottom + 1);
  }

  return {
    render, add, seed, fitsAbove, setFree, freeMode, locked, enabled, setEnabled, openLibrary,
    make: newWidget, editLayout: () => { if (!edit.disabled) edit.click(); },
    toggleLock: () => lock.click(),
    loadLayouts: layoutStore.load,
    reset: () => { needsReset = true; render(); },
  };
}
