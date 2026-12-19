import * as store from './store.js';
import { toCsv } from './csv.js';

export const STORAGE_KEY = 'bt:hours';
export const SUGGESTED_COMPANIES = ['Lumifi Solutions', 'RemoteIntegrity'];
const PERIODS = [['daily', 'Today'], ['weekly', 'This week'], ['monthly', 'This month']];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HOUR = 3_600_000;
const MINUTE = 60_000;

export function createHoursState() {
  return { companies: [], entries: [], timer: null, weekStart: 1 };
}

export async function loadHours(storage = store) {
  const saved = (await storage.get(STORAGE_KEY))[STORAGE_KEY];
  return { ...createHoursState(), ...saved };
}

export function localDay(value = Date.now()) {
  const date = new Date(value);
  return [
    String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function makeManualEntry(values, id = crypto.randomUUID()) {
  const { companyId, projectId = '', day, note = '', hours } = values;
  const date = new Date(day + 'T00:00');
  const durationMs = Math.round(Number(hours) * HOUR);
  if (!companyId) throw new Error('Choose a company.');
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(+date) || localDay(date) !== day) throw new Error('Enter a valid work date.');
  if (!Number.isSafeInteger(durationMs) || durationMs <= 0) throw new Error('Enter a positive number of hours.');
  return { id, companyId, projectId, day, durationMs, note: note.trim() };
}

function timerSegments(timer, now) {
  if (timer.runningSince === null) return timer.segments;
  return [...timer.segments, { start: timer.runningSince, end: Math.max(timer.runningSince, now) }];
}

export function elapsedTimer(timer, now = Date.now()) {
  return timer ? timerSegments(timer, now).reduce((sum, { start, end }) => sum + end - start, 0) : 0;
}

export function transitionTimer(state, action, now = Date.now()) {
  const { timer } = state;
  if (action.type === 'start') {
    if (timer) throw new Error('A timer is already active.');
    const company = state.companies.find(({ id }) => id === action.companyId);
    if (!company) throw new Error('Choose a company.');
    if (action.projectId && !company.projects.some(({ id }) => id === action.projectId)) throw new Error('Choose a valid project.');
    return {
      ...state,
      timer: {
        id: action.id ?? crypto.randomUUID(), companyId: company.id, projectId: action.projectId ?? '',
        note: action.note?.trim() ?? '', startedAt: now, runningSince: now, segments: [],
      },
    };
  }
  if (!timer) return state;
  if (action.id && action.id !== timer.id) throw new Error('The active timer changed. Try again.');
  if (action.type === 'pause' && timer.runningSince !== null) {
    return { ...state, timer: { ...timer, runningSince: null, segments: timerSegments(timer, now) } };
  }
  if (action.type === 'resume' && timer.runningSince === null) {
    return { ...state, timer: { ...timer, runningSince: Math.max(now, timer.segments.at(-1)?.end ?? now) } };
  }
  if (action.type === 'stop') {
    const { runningSince, ...entry } = timer;
    const segments = timerSegments(timer, now);
    const durationMs = elapsedTimer(timer, now);
    const entries = durationMs > 0 ? [...state.entries, { ...entry, durationMs, segments }] : state.entries;
    return { ...state, timer: null, entries };
  }
  return state;
}

function periodBounds(now, weekStart) {
  const date = new Date(now);
  const y = date.getFullYear(), m = date.getMonth(), d = date.getDate();
  const fromOffset = (offset) => new Date(y, m, d + offset);
  const offset = (date.getDay() - weekStart + 7) % 7;
  return {
    daily: [fromOffset(0), fromOffset(1)],
    weekly: [fromOffset(-offset), fromOffset(7 - offset)],
    monthly: [new Date(y, m, 1), new Date(y, m + 1, 1)],
  };
}

export function summarizeHours(state, companyId, now = Date.now()) {
  const company = state.companies.find(({ id }) => id === companyId);
  const entries = state.entries.filter((entry) => entry.companyId === companyId);
  if (state.timer?.companyId === companyId) entries.push({ segments: timerSegments(state.timer, now) });
  const weekStart = Number.isInteger(state.weekStart) && DAYS[state.weekStart] ? state.weekStart : 1;
  return Object.fromEntries(Object.entries(periodBounds(now, weekStart)).map(([period, [start, end]]) => {
    const firstDay = localDay(start), afterLastDay = localDay(end);
    const ms = entries.reduce((total, entry) => {
      if (!entry.segments) return total + (entry.day >= firstDay && entry.day < afterLastDay ? entry.durationMs : 0);
      return entry.segments.reduce((sum, segment) => sum + Math.max(0, Math.min(+end, segment.end) - Math.max(+start, segment.start)), total);
    }, 0);
    const worked = ms / HOUR;
    const target = company?.targets?.[period] ?? null;
    const remaining = target === null ? null : Math.max(0, target - worked);
    const progress = target === null ? null : target === 0 ? 1 : Math.min(1, worked / target);
    return [period, { worked, target, remaining, progress }];
  }));
}

const entryDay = (entry) => entry.day ?? localDay(entry.startedAt);
export function hoursCsv(state) {
  return toCsv([
    ['Date', 'Company', 'Project', 'Hours', 'Notes'],
    ...state.entries.map((entry) => {
      const company = state.companies.find(({ id }) => id === entry.companyId);
      const project = company?.projects.find(({ id }) => id === entry.projectId);
      return [entryDay(entry), company?.name ?? '', project?.name ?? '', Number((entry.durationMs / HOUR).toFixed(8)), entry.note];
    }),
  ]);
}

const panels = new WeakMap();
const subscribers = new Set();
let interval;
function setTicker(callback, active) {
  if (active) subscribers.add(callback);
  else subscribers.delete(callback);
  if (subscribers.size && interval === undefined) {
    interval = setInterval(() => {
      for (const tick of subscribers) tick();
    }, 1000);
  } else if (!subscribers.size && interval !== undefined) {
    clearInterval(interval);
    interval = undefined;
  }
}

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
function field(label, input, value = '') {
  const wrapper = el('label', label, 'btf-field');
  input.value = value;
  wrapper.append(input);
  return wrapper;
}
function numberInput() {
  const input = el('input');
  input.type = 'number';
  input.min = 0;
  input.step = 'any';
  return input;
}
const NUMBERS = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const h = (hours) => NUMBERS.format(hours) + ' h';
function clock(ms) {
  return [Math.floor(ms / HOUR), Math.floor(ms / MINUTE) % 60, Math.floor(ms / 1000) % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
}
function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export function render(container, { storage = store, now = Date.now } = {}) {
  close(container);
  const root = el('section', null, 'btf-panel btf-hours');
  const header = el('header', null, 'btf-heading');
  const addCompany = action('Add company', () => editCompany(), 'btf-primary');
  header.append(el('h2', 'Work hours'), addCompany);
  const suggestions = el('div', null, 'btf-actions btf-suggestions');
  const top = el('div', null, 'btf-actions btf-filters');
  const companyInput = el('select');
  const weekInput = el('select');
  for (const [index, day] of DAYS.entries()) weekInput.add(new Option(day, index));
  const editCompanyButton = action('Company settings', () => editCompany(company()));
  top.append(field('Company', companyInput), field('Week starts', weekInput), editCompanyButton);
  const stats = el('div', null, 'btf-stats');
  const statFields = PERIODS.map(([key, label]) => {
    const card = el('div', null, 'btf-card btf-stat');
    const value = el('strong');
    const detail = el('span', null, 'btf-muted');
    const progress = el('progress');
    progress.setAttribute('aria-label', `${label} target progress`);
    progress.max = 1;
    card.append(el('span', label, 'btf-meta'), value, progress, detail);
    stats.append(card);
    return { key, value, detail, progress };
  });

  const timer = el('div', null, 'btf-card btf-stack');
  const timerHeader = el('div', null, 'btf-timer-head');
  const timerLabel = el('span', null, 'btf-muted');
  const timerText = el('span', '00:00:00', 'btf-clock');
  timerText.setAttribute('aria-label', 'Elapsed time');
  timerHeader.append(el('h3', 'Timer'), timerLabel, timerText);
  const timerFields = el('div', null, 'btf-grid');
  const timerProject = el('select');
  const timerNote = el('input');
  timerNote.placeholder = 'Optional';
  timerFields.append(field('Project', timerProject), field('Note', timerNote));
  const timerButtons = el('div', null, 'btf-actions');
  const start = action('Start', () => timerAction('start'), 'btf-primary');
  const pause = action('Pause', () => timerAction(state.timer?.runningSince === null ? 'resume' : 'pause'), 'btf-primary');
  const stop = action('Stop & log', () => timerAction('stop'));
  timerButtons.append(start, pause, stop);
  timer.append(timerHeader, timerFields, timerButtons);

  const editor = el('div');
  editor.hidden = true;
  const historyHeader = el('header', null, 'btf-heading btf-history-heading');
  const addEntry = action('Log hours', () => editEntry(), 'btf-primary');
  const exportButton = action('Export CSV', () => {
    const url = URL.createObjectURL(new Blob([hoursCsv(state)], { type: 'text/csv;charset=utf-8' }));
    const link = el('a');
    link.href = url;
    link.download = 'bettertab-hours.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const historyButtons = el('div', null, 'btf-actions');
  const history = el('div', null, 'btf-stack btf-history');
  historyButtons.append(addEntry, exportButton);
  historyHeader.append(el('h3', 'History'), historyButtons);
  const status = el('div', null, 'btf-status');
  status.setAttribute('role', 'status');
  root.append(header, suggestions, top, stats, timer, editor, historyHeader, history, status);
  container.append(root);

  let state = createHoursState();
  let companyId = '';
  let disposed = false;
  let visible = !globalThis.IntersectionObserver;
  let revision = 0;
  let pending = false;
  let needsRefresh = false;
  const company = () => state.companies.find(({ id }) => id === companyId);

  function syncTicker() {
    setTicker(tick, !disposed && root.isConnected && visible && !document.hidden && state.timer?.runningSince != null);
  }
  function visibility() {
    if (!document.hidden && visible) tick();
    syncTicker();
  }
  const observer = globalThis.IntersectionObserver ? new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    visibility();
  }) : null;
  observer?.observe(root);
  document.addEventListener('visibilitychange', visibility);

  companyInput.addEventListener('change', () => {
    dismiss();
    companyId = companyInput.value;
    if (!state.timer) timerNote.value = '';
    draw();
  });
  weekInput.addEventListener('change', async () => {
    const weekStart = Number(weekInput.value);
    if (!await save((current) => ({ ...current, weekStart }))) weekInput.value = state.weekStart;
  });

  function projectOptions(select, selectedCompany, selected) {
    select.replaceChildren(new Option('No project', ''), ...(selectedCompany?.projects ?? []).map((item) => new Option(item.name, item.id)));
    select.value = [...select.options].some(({ value }) => value === selected) ? selected : '';
  }

  function tick() {
    const time = now();
    setText(timerText, clock(elapsedTimer(state.timer, time)));
    const summary = summarizeHours(state, companyId, time);
    for (const { key, value, detail, progress } of statFields) {
      const metric = summary[key];
      setText(value, h(metric.worked));
      setText(detail, metric.target === null ? 'No target set' : `${h(metric.remaining)} remaining of ${h(metric.target)}`);
      progress.hidden = metric.progress === null;
      if (metric.progress !== null && progress.value !== metric.progress) progress.value = metric.progress;
    }
  }

  function draw() {
    if (disposed) return;
    if (!company()) companyId = state.companies[0]?.id ?? '';
    const selected = company();
    companyInput.replaceChildren(...state.companies.map((item) => new Option(item.name, item.id)));
    companyInput.value = companyId;
    weekInput.value = state.weekStart;
    suggestions.replaceChildren();
    for (const name of SUGGESTED_COMPANIES) {
      if (state.companies.some((item) => item.name.toLowerCase() === name.toLowerCase())) continue;
      suggestions.append(action(`Add ${name}`, async () => {
        await save((current) => {
          const existing = current.companies.find((item) => item.name.toLowerCase() === name.toLowerCase());
          if (existing) { companyId = existing.id; return current; }
          const item = { id: crypto.randomUUID(), name, projects: [], targets: {} };
          companyId = item.id;
          return { ...current, companies: [...current.companies, item] };
        });
      }));
    }
    suggestions.hidden = !suggestions.childElementCount;
    top.hidden = !selected;
    stats.hidden = !selected;
    timer.hidden = !selected;
    historyHeader.hidden = !selected;
    history.hidden = !selected;
    exportButton.disabled = !state.entries.length;

    const active = state.timer;
    const timerCompany = active ? state.companies.find(({ id }) => id === active.companyId) : selected;
    const oldProject = timerProject.value;
    projectOptions(timerProject, timerCompany, active?.projectId ?? oldProject);
    timerProject.disabled = !!active;
    timerNote.disabled = !!active;
    if (active) timerNote.value = active.note;
    timerLabel.textContent = active
      ? `${active.runningSince === null ? 'Paused' : 'Running'} · ${timerCompany?.name ?? ''}`
      : 'Ready';
    pause.textContent = active?.runningSince === null ? 'Resume' : 'Pause';
    start.hidden = !!active;
    pause.hidden = !active;
    stop.hidden = !active;
    tick();
    syncTicker();

    history.replaceChildren();
    const entries = state.entries.filter((entry) => entry.companyId === companyId).slice().reverse()
      .sort((left, right) => entryDay(right).localeCompare(entryDay(left)));
    for (const entry of entries) {
      const item = el('article', null, 'btf-card btf-history-row');
      const text = el('div', null, 'btf-history-text');
      const project = selected?.projects.find(({ id }) => id === entry.projectId);
      text.append(el('strong', project?.name || 'General work'));
      text.append(el('span', [entryDay(entry), entry.note].filter(Boolean).join(' · '), 'btf-meta'));
      const edit = action('Edit', () => editEntry(entry));
      edit.setAttribute('aria-label', `Edit work entry for ${entryDay(entry)}`);
      item.append(text, el('span', h(entry.durationMs / HOUR), 'btf-entry-duration'), edit);
      history.append(item);
    }
    if (!entries.length) history.append(el('p', 'No hours logged for this company.', 'btf-muted'));
  }

  function dismiss() {
    editor.replaceChildren();
    editor.hidden = true;
  }

  async function refresh() {
    if (pending) {
      needsRefresh = true;
      return;
    }
    const started = ++revision;
    try {
      const loaded = await loadHours(storage);
      if (disposed || started !== revision) return;
      state = loaded;
      draw();
    } catch {
      status.textContent = 'Could not load work hours.';
    }
  }
  function storageChanged(changes, area) {
    if (area === 'local' && changes[STORAGE_KEY]) refresh();
  }
  function previewChanged(event) {
    if (event.key === STORAGE_KEY) refresh();
  }
  const extensionChanges = storage === store ? globalThis.chrome?.storage?.onChanged : null;
  if (extensionChanges) extensionChanges.addListener(storageChanged);
  else if (storage === store) window.addEventListener('storage', previewChanged);
  window.addEventListener('focus', refresh);

  async function save(update) {
    if (pending || disposed) return false;
    pending = true;
    revision++;
    status.textContent = '';
    try {
      const write = async () => {
        const next = update(await loadHours(storage));
        await storage.set({ [STORAGE_KEY]: next });
        return next;
      };
      state = await (navigator.locks?.request(STORAGE_KEY, write) ?? write());
      draw();
      return true;
    } catch (error) {
      status.textContent = error.message;
      return false;
    } finally {
      pending = false;
      if (needsRefresh && !disposed) {
        needsRefresh = false;
        refresh();
      }
    }
  }

  async function timerAction(type) {
    const action = { type, id: state.timer?.id, companyId, projectId: timerProject.value, note: timerNote.value };
    if (await save((current) => transitionTimer(current, action, now())) && type === 'stop') timerNote.value = '';
  }

  function showEditor(title) {
    editor.hidden = false;
    const form = el('form', null, 'btf-card btf-stack');
    form.append(el('h3', title));
    editor.replaceChildren(form);
    return form;
  }

  function editCompany(item) {
    const form = showEditor(item ? 'Company settings' : 'New company');
    const name = el('input');
    name.required = true;
    name.maxLength = 100;
    const targets = el('div', null, 'btf-stats');
    const targetFields = PERIODS.map(([key]) => {
      const input = numberInput();
      input.placeholder = 'Optional';
      targets.append(field(`${key[0].toUpperCase() + key.slice(1)} target (h)`, input, item?.targets[key] ?? ''));
      return [key, input];
    });
    const projectFields = el('div', null, 'btf-grid');
    const projects = new Map();
    function projectField(project = { id: crypto.randomUUID(), name: '' }, focus = true) {
      const name = el('input');
      name.maxLength = 100;
      const wrapper = field('Project name', name, project.name);
      const row = el('div', null, 'btf-actions btf-project-field');
      row.append(wrapper);
      if (focus) row.append(action('Remove', () => { projects.delete(project.id); row.remove(); }));
      projects.set(project.id, name);
      projectFields.append(row);
      if (focus) name.focus();
    }
    for (const project of item?.projects ?? []) projectField(project, false);
    const buttons = el('div', null, 'btf-actions');
    const submit = el('button', 'Save company', 'btf-primary');
    submit.type = 'submit';
    buttons.append(submit, action('Cancel', dismiss));
    const notice = el('p', null, 'btf-status');
    notice.setAttribute('role', 'status');
    form.append(field('Company name', name, item?.name), targets, projectFields,
      action('Add project', () => projectField(), 'btf-edge'), buttons, notice);
    name.focus();
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const label = name.value.trim();
      const names = [...projects].map(([id, input]) => ({ id, name: input.value.trim() }));
      if (!label || names.some((project) => !project.name)) {
        notice.textContent = 'Enter a name for the company and each project.';
        return;
      }
      if (new Set(names.map((project) => project.name.toLowerCase())).size !== names.length) {
        notice.textContent = 'Use a different name for each project.';
        return;
      }
      const updated = {
        id: item?.id ?? crypto.randomUUID(), name: label, projects: names,
        targets: Object.fromEntries(targetFields.map(([key, input]) => [key, input.value === '' ? null : input.valueAsNumber])),
      };
      if (await save((current) => {
        if (current.companies.some((other) => other.id !== updated.id && other.name.toLowerCase() === label.toLowerCase())) throw new Error('A company already uses that name.');
        const existing = current.companies.find(({ id }) => id === updated.id);
        if (existing) {
          const known = new Set(item?.projects.map(({ id }) => id));
          updated.projects.push(...existing.projects.filter(({ id }) => !known.has(id)));
        }
        companyId = updated.id;
        const companies = existing ? current.companies.map((other) => other.id === updated.id ? updated : other) : [...current.companies, updated];
        return { ...current, companies };
      })) dismiss();
    });
  }

  function editEntry(entry) {
    const form = showEditor(entry ? 'Edit work entry' : 'Log hours');
    const selection = el('select');
    for (const item of state.companies) selection.add(new Option(item.name, item.id));
    const project = el('select');
    const date = el('input');
    date.type = 'date';
    date.required = true;
    const hours = numberInput();
    hours.required = true;
    const initialHours = entry ? Number((entry.durationMs / HOUR).toFixed(8)) : '';
    const note = el('input');
    note.placeholder = 'Optional';
    const fields = el('div', null, 'btf-grid');
    fields.append(field('Company', selection, entry?.companyId ?? companyId), field('Project', project),
      field('Date', date, entry ? entryDay(entry) : localDay(now())), field('Hours', hours, initialHours));
    projectOptions(project, state.companies.find(({ id }) => id === selection.value), entry?.projectId);
    selection.addEventListener('change', () => projectOptions(project, state.companies.find(({ id }) => id === selection.value)));
    const buttons = el('div', null, 'btf-actions');
    const submit = el('button', 'Save entry', 'btf-primary');
    submit.type = 'submit';
    const notice = el('p', null, 'btf-status');
    notice.setAttribute('role', 'status');
    buttons.append(submit, action('Cancel', dismiss));
    if (entry) {
      const remove = action('Delete entry', async () => {
        if (remove.dataset.confirm !== 'true') {
          remove.dataset.confirm = 'true';
          remove.textContent = 'Confirm deletion';
          notice.textContent = 'Delete this work entry?';
          return;
        }
        if (await save((current) => ({ ...current, entries: current.entries.filter(({ id }) => id !== entry.id) }))) dismiss();
      }, 'btf-danger');
      buttons.append(remove);
    }
    form.append(fields, field('Note', note, entry?.note), buttons, notice);
    hours.focus();
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        const manual = makeManualEntry({
          companyId: selection.value, projectId: project.value, day: date.value, hours: hours.value, note: note.value,
        }, entry?.id);
        const updated = entry?.segments && manual.day === entryDay(entry) && Number(hours.value) === initialHours
          ? { ...entry, companyId: manual.companyId, projectId: manual.projectId, note: manual.note }
          : manual;
        if (await save((current) => {
          if (entry && !current.entries.some(({ id }) => id === entry.id)) throw new Error('This entry was deleted in another tab.');
          const entries = entry ? current.entries.map((item) => item.id === entry.id ? updated : item) : [...current.entries, updated];
          companyId = updated.companyId;
          return { ...current, entries };
        })) dismiss();
      } catch (error) {
        notice.textContent = error.message;
      }
    });
  }

  const ready = refresh();
  const panel = { ready, close: () => {
    disposed = true;
    observer?.disconnect();
    document.removeEventListener('visibilitychange', visibility);
    extensionChanges?.removeListener(storageChanged);
    window.removeEventListener('storage', previewChanged);
    window.removeEventListener('focus', refresh);
    syncTicker();
    root.remove();
    if (panels.get(container) === panel) panels.delete(container);
  } };
  panels.set(container, panel);
  return panel;
}

export const open = render;
export function close(container) { panels.get(container)?.close(); }
export const widget = { type: 'hours', size: '4x4', create: () => ({}), render };
