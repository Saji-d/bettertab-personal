import * as store from './store.js';

export const STORAGE_KEY = 'bt:snippets';
export const CATEGORIES = ['Terminal', 'SQL', 'Code', 'Claude Code', 'Codex', 'Instructions'];

export function seedSnippets() {
  return [
    ['git-status', 'Review working tree', 'Terminal', ['git'], 'git status --short --branch\ngit diff --stat', true],
    ['sql-count', 'Count rows by status', 'SQL', ['aggregation'], 'SELECT status, COUNT(*) AS total\nFROM tasks\nGROUP BY status\nORDER BY total DESC;', false],
    ['js-unique', 'Remove duplicate values', 'Code', ['javascript'], 'const unique = [...new Set(values)];', false],
    ['claude-review', 'Review a code change', 'Claude Code', ['review'], 'Review the current diff. List correctness risks and missing coverage with file and line references.', false],
    ['codex-repro', 'Investigate a regression', 'Codex', ['testing'], 'Find the smallest reproduction using the existing test runner. Explain where the behavior changed.', false],
    ['check-release', 'Check a release locally', 'Instructions', ['release'], 'Review the changelog. Run the test suite. Verify the version in the built artifact.', false],
  ].map(([id, title, category, tags, text, favorite]) => ({ id, title, category, tags, text, favorite }));
}

export function detectSecrets(text) {
  const patterns = [
    ['Private key', /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/],
    ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,})\b/],
    ['API key', /\b(?:sk_(?:live|test)_[\w-]{16,}|sk-[\w-]{20,}|AIza[\w-]{30,}|(?:AKIA|ASIA)[A-Z0-9]{16})\b/],
    ['Slack token', /\bxox[baprs]-[\w-]{12,}\b/],
    ['JSON web token', /\beyJ[\w-]{4,}\.eyJ[\w-]{4,}\.[\w-]{8,}\b/],
    ['Bearer token', /\bBearer\s+[\w.+/=-]{16,}/i],
    ['Credential assignment', /\b(?:api[_-]?key|password|passwd|secret(?:[_-]?key)?|(?:access[_-]?)?token)["']?\s*[:=]\s*["']?(?!\$)[\w!@#$%^&*().+/=-]{8,}/i],
    ['URL credentials', /\b[a-z][a-z0-9+.-]*:\/\/[^\s/@:]+:[^\s/@]+@/i],
  ];
  return patterns.filter(([, pattern]) => pattern.test(text)).map(([label]) => label);
}

export function normalizeSnippet(input) {
  if (!input || typeof input.title !== 'string' || typeof input.text !== 'string') throw new Error('Each snippet needs a title and text.');
  const title = input.title.trim();
  const text = input.text;
  const category = typeof input.category === 'string' ? input.category.trim() || 'Other' : 'Other';
  const rawTags = Array.isArray(input.tags) ? input.tags : typeof input.tags === 'string' ? input.tags.split(',') : [];
  const tags = [...new Set(rawTags.map((tag) => typeof tag === 'string' ? tag.trim().toLowerCase() : '').filter(Boolean))];
  if (!title || !text.trim()) throw new Error('Each snippet needs a title and text.');
  return { id: input.id ?? crypto.randomUUID(), title, category, tags, text, favorite: input.favorite === true };
}

export function filterSnippets(snippets, { search = '', category = '', favorites = false } = {}) {
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return snippets.filter((item) => {
    if (favorites && !item.favorite) return false;
    if (category && item.category !== category) return false;
    const haystack = [item.title, item.category, ...item.tags, item.text].join(' ').toLowerCase();
    return terms.every((term) => haystack.includes(term));
  }).sort((a, b) => Number(b.favorite) - Number(a.favorite));
}

export function exportSnippets(snippets) {
  return JSON.stringify({ version: 1, snippets }, null, 2);
}

export function importSnippets(json) {
  const data = JSON.parse(json);
  const entries = Array.isArray(data) ? data : data?.version === 1 ? data.snippets : null;
  if (!Array.isArray(entries)) throw new Error('Choose a BetterTab snippets JSON file.');
  return entries.map((entry) => normalizeSnippet(entry && { ...entry, id: undefined }));
}

export async function loadSnippets(storage = store) {
  const saved = (await storage.get(STORAGE_KEY))[STORAGE_KEY];
  return Array.isArray(saved) ? saved : seedSnippets();
}

function flagged(item) {
  return detectSecrets([item.title, item.category, ...item.tags, item.text].join('\n'));
}

const panels = new WeakMap();
const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
};
function action(text, callback, className) {
  const button = el('button', text, className);
  button.type = 'button';
  button.addEventListener('click', callback);
  return button;
}
function field(label, control, value = '') {
  const wrapper = el('label', label, 'btf-field');
  control.value = value;
  wrapper.append(control);
  return wrapper;
}

export function render(container, { storage = store } = {}) {
  close(container);
  const root = el('section', null, 'btf-panel btf-snippets');
  const header = el('header', null, 'btf-heading');
  const filters = el('div', null, 'btf-actions btf-filters');
  const list = el('div', null, 'btf-stack');
  const editor = el('div');
  editor.hidden = true;
  const status = el('div', null, 'btf-status');
  status.setAttribute('role', 'status');
  const add = action('Add snippet', () => edit(), 'btf-primary');
  header.append(el('h2', 'Snippets'), add);
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Search snippets';
  search.setAttribute('aria-label', 'Search snippets');
  const category = el('select');
  category.setAttribute('aria-label', 'Filter by category');
  const star = action('Favourites', () => {
    star.setAttribute('aria-pressed', String(star.getAttribute('aria-pressed') !== 'true'));
    draw();
  });
  star.setAttribute('aria-pressed', 'false');
  const file = el('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  const footer = el('footer', null, 'btf-actions btf-footer');
  const importButton = action('Import JSON', () => file.click());
  const exportButton = action('Export JSON', () => {
    const url = URL.createObjectURL(new Blob([exportSnippets(snippets)], { type: 'application/json' }));
    const link = el('a');
    link.href = url;
    link.download = 'bettertab-snippets.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  footer.append(importButton, exportButton, file, status);
  filters.append(search, category, star);
  root.append(header, el('p', 'Avoid storing passwords, API keys or other secrets.', 'btf-warning'), filters, editor, list, footer);
  container.append(root);
  let snippets = [];
  let disposed = false;
  let busy = false;

  search.addEventListener('input', draw);
  category.addEventListener('change', draw);
  file.addEventListener('change', async () => {
    const picked = file.files[0];
    file.value = '';
    if (!picked) return;
    try {
      const items = importSnippets(await picked.text());
      if (items.some((item) => flagged(item).length)) {
        status.textContent = 'Import flagged a possible secret. Remove credentials from the file before importing.';
        return;
      }
      if (await save((current) => [...current, ...items])) status.textContent = `Imported ${items.length} snippets.`;
    } catch (error) {
      status.textContent = error instanceof SyntaxError ? 'Could not read valid snippets JSON.' : error.message;
    }
  });

  function draw() {
    if (disposed) return;
    const current = category.value;
    const categories = [...new Set([...CATEGORIES, ...snippets.map((item) => item.category)])];
    category.replaceChildren(new Option('All categories', ''), ...categories.map((value) => new Option(value, value)));
    category.value = categories.includes(current) ? current : '';
    list.replaceChildren();
    const matches = filterSnippets(snippets, {
      category: category.value, search: search.value, favorites: star.getAttribute('aria-pressed') === 'true',
    });
    for (const snippet of matches) {
      const card = el('article', null, 'btf-card btf-snippet');
      const row = el('header', null, 'btf-item-head');
      const title = el('h3', snippet.title);
      const favorite = action(snippet.favorite ? '★' : '☆', async () => {
        if (await save((items) => items.map((item) => item.id === snippet.id ? { ...item, favorite: !item.favorite } : item))) {
          const toggled = [...list.querySelectorAll('[data-favorite-id]')].find((button) => button.dataset.favoriteId === snippet.id);
          (toggled ?? star).focus();
        }
      });
      favorite.dataset.favoriteId = snippet.id;
      favorite.setAttribute('aria-label', `Favourite ${snippet.title}`);
      favorite.setAttribute('aria-pressed', String(snippet.favorite));
      row.append(title, favorite, action('Copy', async () => {
        try {
          await navigator.clipboard.writeText(snippet.text);
          status.textContent = 'Copied to clipboard.';
        } catch {
          status.textContent = 'Clipboard access was unavailable.';
        }
      }), action('Edit', () => edit(snippet)));
      const meta = el('p', [snippet.category, ...snippet.tags].join(' · '), 'btf-meta');
      const code = el('pre', snippet.text, 'btf-code btf-snippet-text');
      code.tabIndex = 0;
      code.setAttribute('aria-label', snippet.title);
      card.append(row, meta, code);
      list.append(card);
    }
    if (!matches.length) list.append(el('p', 'No matching snippets.', 'btf-muted'));
  }

  function dismiss() {
    editor.replaceChildren();
    editor.hidden = true;
  }

  async function save(update) {
    if (busy) return false;
    busy = true;
    try {
      const write = async () => {
        const next = update(await loadSnippets(storage));
        await storage.set({ [STORAGE_KEY]: next });
        return next;
      };
      snippets = await (navigator.locks?.request(STORAGE_KEY, write) ?? write());
      draw();
      return true;
    } catch (error) {
      status.textContent = error.message;
      return false;
    } finally {
      busy = false;
    }
  }

  function edit(snippet) {
    status.textContent = '';
    editor.hidden = false;
    const form = el('form', null, 'btf-card btf-stack');
    const title = el('input');
    title.required = true;
    const categoryInput = el('input');
    const options = el('datalist');
    options.id = 'btf-categories-' + crypto.randomUUID();
    for (const name of new Set([...CATEGORIES, ...snippets.map((item) => item.category)])) options.append(new Option(name, name));
    categoryInput.setAttribute('list', options.id);
    const tags = el('input');
    const text = el('textarea', null, 'btf-code');
    text.rows = 6;
    text.spellcheck = false;
    text.required = true;
    const fields = el('div', null, 'btf-grid');
    fields.append(field('Title', title, snippet?.title), field('Category', categoryInput, snippet?.category),
      field('Tags, separated by commas', tags, snippet?.tags.join(', ')));
    const buttons = el('div', null, 'btf-actions');
    const submit = el('button', 'Save snippet', 'btf-primary');
    submit.type = 'submit';
    buttons.append(submit, action('Cancel', () => { dismiss(); add.focus(); }));
    const warning = el('div', null, 'btf-status');
    warning.setAttribute('role', 'status');
    if (snippet) {
      const remove = action('Delete snippet', async () => {
        if (remove.dataset.confirm !== 'true') {
          remove.dataset.confirm = 'true';
          remove.textContent = 'Confirm deletion';
          warning.textContent = `Delete ${snippet.title}?`;
          return;
        }
        if (await save((items) => items.filter(({ id }) => id !== snippet.id))) { dismiss(); add.focus(); }
      }, 'btf-danger');
      buttons.append(remove);
    }
    form.append(el('h3', snippet ? 'Edit snippet' : 'New snippet'), options, fields, field('Text', text, snippet?.text), buttons, warning);
    editor.replaceChildren(form);
    title.focus();
    let acknowledged;
    form.addEventListener('input', () => {
      acknowledged = undefined;
      submit.textContent = 'Save snippet';
      warning.textContent = '';
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        const updated = normalizeSnippet({
          id: snippet?.id, title: title.value, category: categoryInput.value,
          tags: tags.value, text: text.value, favorite: snippet?.favorite,
        });
        const flags = flagged(updated);
        const snapshot = JSON.stringify([updated.title, updated.category, updated.tags, updated.text]);
        if (flags.length && snapshot !== acknowledged) {
          acknowledged = snapshot;
          warning.textContent = `Possible secret detected (${flags.join(', ')}). Remove it or choose Save anyway.`;
          submit.textContent = 'Save anyway';
          return;
        }
        if (await save((items) => {
          if (!snippet) return [updated, ...items];
          if (!items.some(({ id }) => id === snippet.id)) throw new Error('This snippet was deleted in another tab.');
          return items.map((item) => item.id === updated.id ? { ...updated, favorite: item.favorite } : item);
        })) { dismiss(); add.focus(); }
      } catch (error) {
        warning.textContent = error.message;
      }
    });
  }

  const ready = loadSnippets(storage).then((value) => {
    if (disposed || busy) return;
    snippets = value;
    draw();
  }).catch(() => { status.textContent = 'Could not load snippets.'; });
  const panel = { ready, close: () => {
    disposed = true;
    root.remove();
    if (panels.get(container) === panel) panels.delete(container);
  } };
  panels.set(container, panel);
  return panel;
}

export const open = render;
export function close(container) { panels.get(container)?.close(); }
export const widget = { type: 'snippets', size: '4x4', create: () => ({}), render };
