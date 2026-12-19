// Search bar: one box for your apps and the web.
// Typing shows matching apps; Enter opens the top app, or searches with the
// chosen service. Shift+Enter always searches. The chosen service is remembered.

import { ENGINES, engineById, parsePrefix, asUrl, searchUrl } from './search-core.js';
export { ENGINES };

const ICON = {
  search: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.5 4.5"/></g></svg>',
  chev: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M7 10l5 5 5-5"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};

/** How well an app matches what's typed (0 = no match). */
function score(app, q) {
  const n = app.name.toLowerCase();
  if (!q) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 90 - (n.length - q.length) * 0.1;
  const words = n.split(/[\s\-_.]+/);
  if (words.some((w) => w.startsWith(q))) return 80;
  let host = '';
  try { host = new URL(app.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
  if (host.startsWith(q)) return 72;
  if (n.includes(q)) return 60;
  if (words.map((w) => w[0]).join('').startsWith(q)) return 55;   // "pv" → Prime Video
  let i = 0;
  for (const ch of n) if (ch === q[i]) i++;
  return i === q.length ? 30 : 0;                                   // letters in order
}

export function createSearch({ root, getApps, iconFor, getEngine, setEngine, getOptions = () => ({}) }) {
  root.innerHTML = `
    <div class="sr-results" id="srResults" aria-live="polite"><div class="sr-label">Apps</div><div class="sr-apps" id="srApps" role="listbox" aria-label="Matching apps"></div></div>
    <div class="sr-menu" id="srMenu" role="listbox" aria-label="Search with"></div>
    <div class="sr-bar">
      <span class="sr-glass-icon">${ICON.search}</span>
      <input type="text" class="sr-input" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="srApps" spellcheck="false" autocomplete="off" aria-label="Search apps and the web">
      <button type="button" class="sr-engine" aria-label="Choose where to search" aria-haspopup="listbox" aria-controls="srMenu" aria-expanded="false"><span class="sr-ename"></span><span class="sr-chev">${ICON.chev}</span></button>
      <kbd class="sr-shortcut" aria-hidden="true">Alt+K</kbd>
    </div>
    <div class="sr-hint"><div class="sr-hint-inner"></div></div>`;
  const input = root.querySelector('.sr-input');
  const engineBtn = root.querySelector('.sr-engine');
  const engineName = engineBtn.querySelector('.sr-ename');
  const shortcutHint = root.querySelector('.sr-shortcut');
  const menu = root.querySelector('.sr-menu');
  const results = root.querySelector('.sr-results');
  const appsBox = results.querySelector('.sr-apps');
  const hint = root.querySelector('.sr-hint-inner');
  let matches = [];
  let sel = 0;            // index in matches; matches.length = the "search" option
  let lastKey = '';

  let slashStart = false; // opened with the / key: that first / may be the start of a /prefix, otherwise it is dropped
  const val = () => { const v = input.value; return slashStart && v.startsWith('/') && !/^\/(g|gh|c|a|ai|p)?$/i.test(v) ? v.slice(1) : v; };
  let temp = null; // a /prefix picks a service for this search only
  const engine = () => (temp ? engineById(temp) : engineById(getEngine()));

  function paintEngine() {
    const e = engine();
    engineName.textContent = e.name;
    shortcutHint.textContent = getOptions().shortcut || 'Alt+K';
    engineBtn.title = temp ? `${e.name} for this search (Backspace to undo)` : `Searching with ${e.name}`;
    engineBtn.classList.toggle('temp', !!temp);
    input.placeholder = root.classList.contains('open') ? e.ph : 'Search apps and the web';
  }

  function open() {
    if (root.hidden) return;
    root.classList.add('open');
    paintEngine();
    update();
  }

  function setMenu(open) {
    root.classList.toggle('menu-open', open);
    engineBtn.setAttribute('aria-expanded', String(open));
    input.setAttribute('aria-expanded', String(!open && matches.length > 0));
  }

  function close(force = false) {
    if (!force && input.value.trim()) return;
    root.classList.remove('open', 'has-results');
    if (force) { input.value = ''; temp = null; }
    if (!input.value) slashStart = false;
    matches = [];
    setMenu(false);
    input.removeAttribute('aria-activedescendant');
    paintEngine();
    renderHint();
  }

  /* ---------- engine menu ---------- */
  function renderMenu() {
    menu.innerHTML = '';
    for (const e of ENGINES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sr-opt';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(e.id === engine().id));
      b.innerHTML = `<span></span>${e.prefix && getOptions().prefixes !== false ? `<kbd class="sr-pfx">/${e.prefix}</kbd>` : ''}${e.id === engine().id ? ICON.check : ''}`;
      b.querySelector('span').textContent = e.name;
      b.addEventListener('click', () => {
        temp = null;
        setEngine(e.id);
        setMenu(false);
        paintEngine(); update();
        input.focus();
      });
      menu.append(b);
    }
  }
  engineBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const on = !root.classList.contains('menu-open');
    if (on) renderMenu();
    setMenu(on);
    if (on) {
      const selected = menu.querySelector('[aria-selected="true"]');
      selected?.scrollIntoView({ block: 'nearest' });
      if (ev.detail === 0) selected?.focus();
    }
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setMenu(false);
      engineBtn.focus();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const current = event.target.closest('.sr-opt');
      const next = event.key === 'ArrowUp' ? current?.previousElementSibling : current?.nextElementSibling;
      next?.focus();
    }
  });

  /* ---------- results ---------- */
  function update() {
    const q = val().trim().toLowerCase();
    const key = q;
    matches = q && getOptions().apps !== false ? getApps()
      .map((a) => ({ a, s: score(a, q) }))
      .filter((x) => x.s > 0)
      .sort((x, y) => y.s - x.s)
      .slice(0, 7)
      .map((x) => x.a) : [];
    if (key !== lastKey) sel = 0;
    lastKey = key;
    root.classList.toggle('has-results', matches.length > 0);
    input.setAttribute('aria-expanded', String(matches.length > 0 && !root.classList.contains('menu-open')));
    input.removeAttribute('aria-activedescendant');
    appsBox.replaceChildren(...matches.map((a, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.id = `srApp-${i}`;
      b.className = 'sr-app' + (i === sel ? ' sel' : '');
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(i === sel));
      b.innerHTML = '<img alt=""><span></span>';
      b.querySelector('img').src = iconFor(a);
      b.querySelector('span').textContent = a.name;
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => go(a.url));
      if (i === sel) input.setAttribute('aria-activedescendant', b.id);
      return b;
    }));
    appsBox.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
    renderHint();
  }

  function renderHint() {
    const q = val().trim();
    const e = engine();
    if (!q || getOptions().hints === false) { hint.innerHTML = ''; root.classList.remove('has-hint'); return; }
    root.classList.add('has-hint');
    const app = matches[sel];
    const link = asUrl(q);
    const copyNote = (e.ai && e.id !== 'perplexity') || e.copy ? `<span class="sr-sep">·</span><kbd>Ctrl</kbd> <kbd>Enter</kbd> copy &amp; open ${e.name}` : '';
    if (link) {
      let host = q; try { host = new URL(link).host; } catch { /* keep text */ }
      hint.innerHTML = `Press <kbd>Enter</kbd> to open <b></b><span class="sr-sep">·</span><kbd>Shift</kbd> <kbd>Enter</kbd> to search ${e.name}`;
      hint.querySelector('b').textContent = host;
    } else if (app) {
      hint.innerHTML = `Press <kbd>Enter</kbd> to open <b></b><span class="sr-sep">·</span><kbd>Shift</kbd> <kbd>Enter</kbd> to search ${e.name}`;
      hint.querySelector('b').textContent = app.name;
    } else {
      hint.innerHTML = `Press <kbd>Enter</kbd> to ${e.ai ? 'ask' : 'search'} ${e.name}${copyNote}`;
    }
  }

  /* ---------- go ---------- */
  function go(url) {
    if (getOptions().newTab) { window.open(url, '_blank', 'noopener'); close(true); input.blur(); } else location.assign(url);
  }
  async function search() {
    const q = val().trim();
    if (!q) return;
    const e = engine();
    if (e.copy) { try { await navigator.clipboard.writeText(q); } catch { /* no clipboard */ } }
    go(searchUrl(e, q));
  }
  // Ctrl/⌘+Enter: you asked for it, so your text goes to the clipboard and the service's own page opens.
  // Nothing is typed into the site and nothing is sent for you.
  async function copyAndOpen() {
    const q = val().trim();
    if (!q) return;
    try { await navigator.clipboard.writeText(q); } catch { /* no clipboard */ }
    go(engine().home);
  }
  function cycleEngine(dir) {
    const i = ENGINES.findIndex((x) => x.id === engine().id);
    temp = null;
    setEngine(ENGINES[(i + dir + ENGINES.length) % ENGINES.length].id);
    paintEngine(); update();
  }
  function applyPrefix() {
    if (getOptions().prefixes === false) return;
    const p = parsePrefix(input.value);
    if (!p) return;
    temp = p.engine; input.value = p.query; slashStart = false; paintEngine();
  }

  input.addEventListener('focus', open);
  root.querySelector('.sr-bar').addEventListener('click', () => input.focus());
  input.addEventListener('input', () => { setMenu(false); applyPrefix(); update(); });
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      if (ev.ctrlKey || ev.metaKey) { copyAndOpen(); return; }
      const link = asUrl(val());
      const app = matches[sel];
      if (link && !ev.shiftKey) go(link);
      else if (app && !ev.shiftKey) go(app.url);
      else search();
    } else if (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) {
      ev.preventDefault(); cycleEngine(ev.key === 'ArrowDown' ? 1 : -1);
    } else if (ev.key === 'Backspace' && temp && !input.value) {
      ev.preventDefault(); temp = null; paintEngine(); update();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      if (root.classList.contains('menu-open')) { setMenu(false); return; }
      close(true); input.blur();
    } else if ((ev.key === 'ArrowDown' && matches.length) || (ev.key === 'ArrowRight' && input.selectionStart === input.value.length && matches.length) || (ev.key === 'Tab' && !ev.shiftKey && matches.length)) {
      ev.preventDefault();
      sel = (sel + 1) % (matches.length + 1); update();
    } else if ((ev.key === 'ArrowUp' && matches.length) || (ev.key === 'ArrowLeft' && input.selectionStart === input.value.length && sel > 0) || (ev.key === 'Tab' && ev.shiftKey && matches.length)) {
      ev.preventDefault();
      sel = (sel - 1 + matches.length + 1) % (matches.length + 1); update();
    }
  });
  input.addEventListener('blur', () => setTimeout(() => {
    if (!root.contains(document.activeElement)) { setMenu(false); close(); }
  }, 120));
  document.addEventListener('pointerdown', (e) => {
    if (!root.contains(e.target) && root.classList.contains('open')) { input.blur(); close(true); }
  });

  // Start typing anywhere on the page to search.
  document.addEventListener('keydown', (e) => {
    if (root.hidden || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector('dialog[open], .notes-overlay:not([hidden])') || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.key === '/' || (getOptions().anywhere !== false && e.key.length === 1 && /\S/.test(e.key))) {
      if (e.key === '/') {
        e.preventDefault();
        input.focus();
        if (getOptions().prefixes !== false && !input.value) { input.value = '/'; slashStart = true; }
        return;
      }
      input.focus();
    }
  });

  // A command palette can claim Alt+K on document before search handles it here.
  window.addEventListener('keydown', (e) => {
    if (getOptions().shortcut || e.defaultPrevented || root.hidden || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyK') return;
    if (document.querySelector('dialog[open], .notes-overlay:not([hidden])')) return;
    e.preventDefault();
    input.focus();
  });

  paintEngine();
  return { refresh: () => { paintEngine(); if (root.classList.contains('open')) update(); } };
}
