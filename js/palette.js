import * as store from './store.js';
import { asUrl, engineById, parsePrefix, searchUrl } from './search-core.js';
import { evaluateCalculation, formatCalculation } from './calc.js';

const HISTORY = 'bt:palette';
const GROUPS = ['Favorites', 'Recent', 'Calculator', 'Apps', 'Search', 'Projects', 'Snippets', 'Commands', 'Developer tools'];
const TOOLS = [
  ['uuid', 'UUID'], ['json', 'JSON'], ['base64', 'Base64'], ['url', 'URL'],
  ['time', 'Unix time'], ['color', 'Colour'], ['case', 'Text case'], ['diff', 'Line diff'],
];
const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
// A soft accent per category, so results scan by colour as well as by heading.
const GROUP_STYLE = {
  Favorites: ['#ffd36e', svg('<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z"/>')],
  Recent: ['#aab4c8', svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')],
  Calculator: ['#8fe3a0', svg('<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M8.5 8h7M9 12.5h.01M12 12.5h.01M15 12.5h.01M9 16h.01M12 16h.01M15 16h.01"/>')],
  Apps: ['#8fb4ff', svg('<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>')],
  Search: ['#7fd0ff', svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>')],
  Projects: ['#ffb878', svg('<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v7.3a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>')],
  Snippets: ['#ff9fb8', svg('<path d="M9 4.5C7 4.5 6.5 5.5 6.5 7v2.2c0 1.3-.7 2.3-2 2.8 1.3.5 2 1.5 2 2.8V17c0 1.5.5 2.5 2.5 2.5M15 4.5c2 0 2.5 1 2.5 2.5v2.2c0 1.3.7 2.3 2 2.8-1.3.5-2 1.5-2 2.8V17c0 1.5-.5 2.5-2.5 2.5"/>')],
  Commands: ['#b7a4ff', svg('<path d="M5 7l5 5-5 5M12.5 17H19"/>')],
  'Developer tools': ['#6fe0d4', svg('<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5M13.5 5l-3 14"/>')],
};
const copy = (value) => navigator.clipboard.writeText(value);

function linkAction(id, group, title, value, detail = '', image = '') {
  const url = asUrl(value);
  if (!url) return null;
  return { id, group, title, detail, image, run: () => window.open(url, '_blank', 'noopener'), alt: () => copy(url) };
}

export function toolCommand(query) {
  const match = /^(uuid|json|base64|url|time|color|case|diff)(?:\s+(.*))?$/is.exec(query);
  if (!match) return null;
  let input = match[2] || '';
  const verb = /^(encode|decode)(?:\s+|$)/i.exec(input);
  if (verb && ['base64', 'url'].includes(match[1].toLowerCase())) input = input.slice(verb[0].length);
  return { tool: match[1].toLowerCase(), input, operation: verb?.[1].toLowerCase() };
}

function actions(ctx, saved, query) {
  const calc = evaluateCalculation(query);
  const prefix = parsePrefix(query);
  const engine = engineById(prefix?.engine || ctx.engine());
  const search = prefix?.query || query;
  const parsedTool = toolCommand(query);
  const matches = ({ title, detail }) => !query || query.toLowerCase().split(/\s+/).every((term) =>
    (title + ' ' + (detail || '')).toLowerCase().includes(term));
  const list = [
    ...ctx.apps().map((item) => item.builtin === 'notes'
      ? { id: 'app:' + item.id, group: 'Apps', title: item.name, image: item.iconSrc, run: ctx.openNotes }
      : linkAction('app:' + item.id, 'Apps', item.name, item.url, '', item.iconSrc)),
    ...(saved['bt:projects'] || []).flatMap((project) => (project.links || []).map((link) =>
      linkAction(`project:${project.id}:${link.kind}:${link.url}`, 'Projects', project.name, link.url, link.label || link.kind))),
    ...(saved['bt:snippets'] || []).map((snippet) => ({
      id: 'snippet:' + snippet.id, group: 'Snippets', title: snippet.title,
      detail: [snippet.category, ...(snippet.tags || [])].filter(Boolean).join(' · '),
      run: () => copy(snippet.text),
    })),
    ...ctx.commands().map(([id, title, run]) => ({ id: 'command:' + id, group: 'Commands', title, run })),
    ...TOOLS.map(([id, title]) => ({
      id: 'tool:' + id, group: 'Developer tools', title, detail: id === 'uuid' ? 'Generate identifier' : 'Open in toolbox',
      run: () => ctx.toolbox(parsedTool?.tool === id ? parsedTool : { tool: id }),
    })),
  ].filter(Boolean);
  const history = saved[HISTORY] || {};
  const byId = new Map(list.map((item) => [item.id, item]));
  const historyRows = (ids, group) => (ids || []).map((id) => byId.get(id)).filter(Boolean).filter(matches)
    .map((item) => ({ ...item, group }));
  const matching = list.filter((item) => matches(item) || (parsedTool && item.id === 'tool:' + parsedTool.tool));
  if (parsedTool?.tool) matching.sort((a, b) => Number(b.id === 'tool:' + parsedTool.tool) - Number(a.id === 'tool:' + parsedTool.tool));
  const queryRows = [];
  if (calc) {
    const result = formatCalculation(calc);
    queryRows.push({ group: 'Calculator', title: result, detail: 'Copy result', run: () => copy(result) });
  }
  if (search.trim()) {
    const copyAndOpen = () => {
      const pending = copy(search);
      window.open(engine.home, '_blank', 'noopener');
      return pending;
    };
    queryRows.push({
      group: 'Search', title: 'Search with ' + engine.name, detail: search,
      run: engine.copy ? copyAndOpen : () => window.open(searchUrl(engine, search), '_blank', 'noopener'),
      alt: engine.ai ? copyAndOpen : () => copy(searchUrl(engine, search)),
    });
  }
  return [
    ...queryRows.filter((row) => row.group === 'Calculator'),
    ...historyRows(history.favorites, 'Favorites'), ...historyRows(history.recent, 'Recent'),
    ...(parsedTool ? matching.filter((item) => item.id === 'tool:' + parsedTool.tool) : []),
    ...matching.filter((item) => !parsedTool || item.id !== 'tool:' + parsedTool.tool),
    ...queryRows.filter((row) => row.group === 'Search'),
  ];
}

export async function openPalette(ctx) {
  if (document.querySelector('.btf-palette[open]')) return;
  const saved = await store.get([HISTORY, 'bt:projects', 'bt:snippets']);
  if (document.querySelector('.btf-palette[open]')) return;
  const history = saved[HISTORY] ??= { recent: [], favorites: [] };
  const dialog = document.createElement('dialog');
  dialog.className = 'btf-panel btf-dialog btf-palette';
  dialog.setAttribute('aria-label', 'Command palette');
  dialog.innerHTML = `
    <header class="btf-palette-head">
      <input autofocus type="search" role="combobox" aria-label="Search commands" aria-autocomplete="list" aria-controls="palette-results" aria-expanded="true" placeholder="Search apps, commands or the web…" autocomplete="off">
      <kbd class="btf-palette-shortcut"></kbd>
    </header>
    <nav class="btf-palette-filters" aria-label="Filter results"></nav>
    <div id="palette-results" class="btf-palette-results" role="listbox"></div>
    <footer><span>↑ ↓ Navigate</span><span>↵ Open</span><span>Ctrl ↵ Alternate</span><span>Tab Filter</span><span>Ctrl D Favorite</span><span>Esc Close</span></footer>`;
  const input = dialog.querySelector('input');
  const results = dialog.querySelector('.btf-palette-results');
  const filters = dialog.querySelector('nav');
  dialog.querySelector('.btf-palette-shortcut').textContent = ctx.shortcut;
  let rows = [], group = 'All', active = 0;
  const persist = () => store.set({ [HISTORY]: history }).catch(() => {});
  function favorite(item) {
    if (!item?.id) return;
    const previous = history.favorites || [];
    history.favorites = previous.includes(item.id) ? previous.filter((id) => id !== item.id) : [item.id, ...previous];
    persist();
    draw();
  }
  function activate(item, alternate = false) {
    if (!item) return;
    if (item.id) {
      history.recent = [item.id, ...(history.recent || []).filter((id) => id !== item.id)].slice(0, 12);
      persist();
    }
    dialog.close();
    Promise.resolve().then(alternate && item.alt ? item.alt : item.run).catch(ctx.onError);
  }
  function select(index, scroll = true) {
    active = Math.min(Math.max(index, 0), rows.length - 1);
    for (const row of results.querySelectorAll('[role=option]')) {
      row.setAttribute('aria-selected', String(row.id === 'palette-result-' + active));
    }
    if (active < 0) { input.removeAttribute('aria-activedescendant'); return; }
    input.setAttribute('aria-activedescendant', 'palette-result-' + active);
    if (scroll) document.getElementById('palette-result-' + active)?.scrollIntoView({ block: 'nearest' });
  }
  function draw(reset = false) {
    const all = actions(ctx, saved, input.value.trim());
    const available = ['All', ...GROUPS.filter((key) => all.some((item) => item.group === key))];
    if (!available.includes(group)) group = 'All';
    filters.replaceChildren(...available.map((name) => {
      const button = document.createElement('button');
      button.textContent = name;
      button.setAttribute('aria-pressed', String(group === name));
      button.onclick = () => { group = name; draw(true); input.focus(); };
      return button;
    }));
    filters.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    rows = (group === 'All' ? all : all.filter((item) => item.group === group)).slice(0, 150);
    results.replaceChildren();
    let last;
    rows.forEach((item, index) => {
      if (item.group !== last) {
        const label = document.createElement('div');
        label.className = 'btf-palette-label';
        label.textContent = last = item.group;
        label.style.setProperty('--ic', (GROUP_STYLE[item.group] || GROUP_STYLE.Commands)[0]);
        results.append(label);
      }
      const row = document.createElement('div');
      row.className = 'btf-palette-result';
      row.innerHTML = '<i class="btf-palette-icon" aria-hidden="true"></i><span></span><small></small>';
      row.id = 'palette-result-' + index;
      row.setAttribute('role', 'option');
      const [accent, glyph] = GROUP_STYLE[item.group] || GROUP_STYLE.Commands;
      row.firstElementChild.style.setProperty('--ic', accent);
      if (item.image) {
        const img = document.createElement('img');
        img.alt = '';
        img.src = item.image;
        row.firstElementChild.classList.add('has-image');
        row.firstElementChild.append(img);
      } else row.firstElementChild.innerHTML = glyph;
      row.querySelector('span').textContent = item.title;
      row.querySelector('small').textContent = item.detail || '';
      row.onclick = () => activate(item);
      if (item.id) {
        const star = document.createElement('button');
        const starred = history.favorites?.includes(item.id);
        star.tabIndex = -1;
        star.textContent = starred ? '★' : '☆';
        star.setAttribute('aria-label', starred ? 'Remove favorite' : 'Add favorite');
        star.onclick = (event) => { event.stopPropagation(); favorite(item); input.focus(); };
        row.append(star);
      }
      results.append(row);
    });
    if (!rows.length) results.textContent = 'No matches';
    select(reset ? 0 : active, reset);
  }
  input.oninput = () => draw(true);
  dialog.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    switch (event.key) {
      case 'ArrowDown': select(active + 1); break;
      case 'ArrowUp': select(active - 1); break;
      case 'Enter': if (event.target !== input) return; activate(rows[active], event.ctrlKey || event.metaKey); break;
      case 'Tab': {
        const available = [...filters.children].map((button) => button.textContent);
        const next = available.indexOf(group) + (event.shiftKey ? -1 : 1);
        group = available[(next + available.length) % available.length];
        draw(true);
        input.focus();
        break;
      }
      case 'd':
        if (!event.ctrlKey && !event.metaKey) return;
        favorite(rows[active]);
        break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  draw(true);
}
