const ACCENTS = {
  todo: '#8fe3a0', worldclock: '#7fd0ff', folder: '#b7a4ff', github: '#9be9a8', pomodoro: '#ff8f8f',
  calendar: '#8fb4ff', events: '#ffb878', notes: '#ffd36e', weather: '#7fd0ff', sticky: '#ffe08a',
  pinterest: '#ff7a8a', gitlab: '#ff9a5a', jira: '#6ea8ff', gmail: '#ff7b72', projects: '#ffb878',
  hours: '#6fe0d4', snippets: '#ff9fb8', toolbox: '#b7a4ff', meetings: '#6ea8ff', 'focus-task': '#8fe3a0',
};
const FALLBACK = ['#8fb4ff', '#8fe3a0', '#ffb878', '#ff9fb8', '#b7a4ff', '#6fe0d4', '#ffd36e'];
const accentFor = (id) => ACCENTS[id] || FALLBACK[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % FALLBACK.length];

export function openWidgetLibrary({ types, enabled, setEnabled, mode }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'btf-panel btf-dialog btf-library';
  dialog.setAttribute('aria-labelledby', 'widget-library-title');
  dialog.innerHTML = `<header class="btf-dialog-head"><div><h2 id="widget-library-title">Widget library</h2><p></p></div><button type="button" aria-label="Close widget library">Close</button></header><div class="btf-library-list"></div>`;
  dialog.querySelector('p').textContent = mode + ' mode';
  dialog.querySelector('button').onclick = () => dialog.close();
  const list = dialog.querySelector('.btf-library-list');
  for (const [id, widget] of Object.entries(types).sort((a, b) => a[1].name.localeCompare(b[1].name))) {
    const row = document.createElement('label');
    row.className = 'btf-library-row';
    row.innerHTML = '<span class="btf-lib-icon" aria-hidden="true"></span><span class="btf-lib-text"><strong></strong><small></small></span><input type="checkbox">';
    const chip = row.querySelector('.btf-lib-icon');
    chip.style.setProperty('--ic', accentFor(id));
    chip.innerHTML = widget.icon || '';
    row.querySelector('strong').textContent = widget.name;
    row.querySelector('small').textContent = widget.description;
    const check = row.querySelector('input');
    check.checked = enabled(id);
    check.setAttribute('aria-label', widget.name);
    check.onchange = () => setEnabled(id, check.checked);
    list.append(row);
  }
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
