import * as store from './store.js';

export const STORAGE_KEY = 'bt:projects';
export const LINK_TYPES = [
  ['github', 'GitHub'], ['figma', 'Figma'], ['staging', 'Staging'], ['production', 'Production'],
  ['docs', 'Docs'], ['tasks', 'Task manager'], ['custom', 'Custom shortcut'],
];

export function seedProjects() {
  return [
    ['world-bridge', 'World Bridge', '🌐'], ['qualify-first', 'Qualify First', '✓'],
    ['lumifi-solutions', 'Lumifi Solutions', '✦'], ['aria-erp', 'Aria ERP', '◈'],
  ].map(([id, name, icon]) => ({ id, name, icon, links: [] }));
}

export function normalizeProjectUrl(input) {
  if (typeof input !== 'string' || !/^https?:\/\//i.test(input.trim()) || /[\x00-\x20\x7f\\]/.test(input.trim())) return null;
  try {
    const url = new URL(input.trim());
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function normalizeProject(project) {
  const name = project.name?.trim().slice(0, 100);
  if (!name) throw new Error('Enter a project name.');
  const links = (project.links ?? []).map((link) => {
    const url = normalizeProjectUrl(link.url);
    if (!url) throw new Error('Enter a complete HTTP or HTTPS URL for every link.');
    const kind = LINK_TYPES.find(([type]) => type === link.kind) ?? LINK_TYPES.at(-1);
    const label = link.label?.trim().slice(0, 100) || kind[1];
    return { kind: kind[0], label, url };
  });
  return { id: project.id ?? crypto.randomUUID(), name, icon: project.icon?.trim().slice(0, 32) || '◇', links };
}

export function projectShortcuts(projects) {
  return projects.flatMap((project) => project.links.flatMap((link) => {
    const url = normalizeProjectUrl(link.url);
    return url ? [{ projectId: project.id, title: `${project.name} · ${link.label}`, icon: project.icon, url }] : [];
  }));
}

export async function loadProjects(storage = store) {
  const saved = (await storage.get(STORAGE_KEY))[STORAGE_KEY];
  return Array.isArray(saved) ? saved : seedProjects();
}

export async function getProjectShortcuts(storage = store) {
  return projectShortcuts(await loadProjects(storage));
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
function field(label, value, type = 'text') {
  const wrapper = el('label', label, 'btf-field');
  const input = el('input');
  input.type = type;
  input.value = value ?? '';
  wrapper.append(input);
  return { wrapper, input };
}

export function render(container, { storage = store } = {}) {
  close(container);
  const root = el('section', null, 'btf-panel btf-projects');
  const header = el('header', null, 'btf-heading');
  const list = el('div', null, 'btf-project-grid');
  const editor = el('div');
  editor.hidden = true;
  const status = el('div', null, 'btf-status');
  status.setAttribute('role', 'status');
  const add = action('Add project', () => edit(), 'btf-primary');
  header.append(el('h2', 'Projects'), add);
  root.append(header, editor, list, status);
  container.append(root);
  let projects = [];
  let disposed = false;
  let busy = false;

  function draw() {
    list.replaceChildren();
    for (const project of projects) {
      const card = el('article', null, 'btf-card btf-project');
      const heading = el('header', null, 'btf-item-head');
      const icon = el('span', project.icon, 'btf-project-icon');
      icon.setAttribute('aria-hidden', 'true');
      const title = el('h3', project.name);
      const editButton = action('Edit', () => edit(project));
      editButton.setAttribute('aria-label', `Edit ${project.name}`);
      heading.append(icon, title, editButton);
      const links = el('div', null, 'btf-actions');
      for (const link of project.links) {
        const url = normalizeProjectUrl(link.url);
        if (!url) continue;
        const anchor = el('a', link.label, 'btf-link');
        anchor.href = url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        links.append(anchor);
      }
      card.append(heading, links.childElementCount ? links : el('p', 'No links yet', 'btf-muted'));
      list.append(card);
    }
    if (!projects.length) list.append(el('p', 'Add a project to keep its links together.', 'btf-muted'));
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
        const next = update(await loadProjects(storage));
        await storage.set({ [STORAGE_KEY]: next });
        return next;
      };
      projects = await (navigator.locks?.request(STORAGE_KEY, write) ?? write());
      if (!disposed) draw();
      return true;
    } catch (error) {
      status.textContent = error.message;
      return false;
    } finally {
      busy = false;
    }
  }

  function edit(project) {
    status.textContent = '';
    editor.hidden = false;
    const form = el('form', null, 'btf-card btf-stack');
    const fields = el('div', null, 'btf-grid');
    const name = field('Name', project?.name);
    name.input.required = true;
    name.input.maxLength = 100;
    const icon = field('Emoji or icon', project?.icon);
    icon.input.maxLength = 32;
    fields.append(name.wrapper, icon.wrapper);
    const linkRows = el('div', null, 'btf-stack');
    const rowValues = new Map();

    function addLink(link = {}, focus = true) {
      const row = el('div', null, 'btf-link-row');
      const kindField = el('label', 'Type', 'btf-field');
      const select = el('select');
      for (const [value, label] of LINK_TYPES) select.add(new Option(label, value));
      select.value = link.kind ?? 'github';
      kindField.append(select);
      const label = field('Label', link.label);
      label.input.maxLength = 100;
      const url = field('URL', link.url, 'url');
      url.input.placeholder = 'https://';
      url.input.required = true;
      const remove = action('Remove link', () => { rowValues.delete(row); row.remove(); });
      row.append(kindField, label.wrapper, url.wrapper, remove);
      rowValues.set(row, () => ({ kind: select.value, label: label.input.value, url: url.input.value }));
      linkRows.append(row);
      if (focus) url.input.focus();
    }

    for (const link of project?.links ?? []) addLink(link, false);
    const buttons = el('div', null, 'btf-actions');
    const submit = el('button', 'Save project', 'btf-primary');
    submit.type = 'submit';
    buttons.append(submit, action('Cancel', () => { dismiss(); add.focus(); }));
    if (project) {
      const remove = action('Delete project', async () => {
        if (remove.dataset.confirm !== 'true') {
          remove.dataset.confirm = 'true';
          remove.textContent = 'Confirm deletion';
          errorLine.textContent = `Delete ${project.name} and its links?`;
          return;
        }
        if (await save((items) => items.filter(({ id }) => id !== project.id))) { dismiss(); add.focus(); }
      }, 'btf-danger');
      buttons.append(remove);
    }
    const errorLine = el('div', null, 'btf-status');
    errorLine.setAttribute('role', 'status');
    form.append(el('h3', project ? 'Edit project' : 'New project'), fields, linkRows,
      action('Add link', () => addLink(), 'btf-edge'), buttons, errorLine);
    editor.replaceChildren(form);
    name.input.focus();
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        const updated = normalizeProject({
          id: project?.id, name: name.input.value, icon: icon.input.value, links: [...rowValues.values()].map((read) => read()),
        });
        if (await save((items) => {
          if (!project) return [...items, updated];
          if (!items.some(({ id }) => id === project.id)) throw new Error('This project was deleted in another tab.');
          return items.map((item) => item.id === updated.id ? updated : item);
        })) { dismiss(); add.focus(); }
      } catch (error) {
        errorLine.textContent = error.message;
      }
    });
  }

  const ready = loadProjects(storage).then((value) => {
    if (disposed || busy) return;
    projects = value;
    draw();
  }).catch(() => { status.textContent = 'Could not load projects.'; });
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
export const widget = { type: 'projects', size: '4x2', create: () => ({}), render };
