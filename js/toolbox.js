const JSON_STRING = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"/y;
const JSON_NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const JSON_SPACE = /[ \t\r\n]/;

// V8 omits an offset for some unexpected tokens. Walk the JSON grammar only
// in that case to locate the first token where parsing fails.
function locateJsonError(text) {
  let index = 0;
  const skip = () => { while (JSON_SPACE.test(text[index] ?? '')) index++; };
  const expect = (char) => {
    skip();
    if (text[index] !== char) throw index;
    index++;
  };
  function token(pattern) {
    pattern.lastIndex = index;
    if (!pattern.test(text)) throw index;
    index = pattern.lastIndex;
  }
  function value() {
    skip();
    const char = text[index];
    if (char === '[' || char === '{') {
      const end = char === '[' ? ']' : '}';
      index++;
      skip();
      if (text[index] !== end) {
        while (true) {
          skip();
          if (char === '{') { token(JSON_STRING); expect(':'); }
          value();
          skip();
          if (text[index] !== ',') break;
          index++;
        }
      }
      expect(end);
    } else if (char === '"') {
      token(JSON_STRING);
    } else if (char && /[\d-]/.test(char)) {
      token(JSON_NUMBER);
    } else {
      const word = { t: 'true', f: 'false', n: 'null' }[char];
      if (!word) throw index;
      for (const letter of word) {
        if (text[index] !== letter) throw index;
        index++;
      }
    }
  }
  try {
    value();
    skip();
  } catch (error) {
    if (typeof error === 'number') return error;
  }
  return index;
}

export function formatJson(text, indent = 2) {
  text = String(text);
  try {
    const value = JSON.parse(text);
    // Reformat the source tokens so exact numbers and repeated keys survive.
    const tokens = /"(?:[^"\\]|\\[\s\S])*"|[{}\[\],:]|[^ \t\r\n{}\[\],:"]+/g;
    const parts = text.match(tokens) ?? [];
    const pad = typeof indent === 'number' ? ' '.repeat(Math.max(0, Math.min(10, indent))) : String(indent).slice(0, 10);
    if (!pad) return { value, formatted: parts.join('') };
    let depth = 0;
    let formatted = '';
    const newline = () => '\n' + pad.repeat(depth);
    for (const [index, part] of parts.entries()) {
      const previous = parts[index - 1];
      if (part === '}' || part === ']') {
        depth--;
        if (previous !== (part === '}' ? '{' : '[')) formatted += newline();
        formatted += part;
      } else {
        if (previous === '{' || previous === '[' || previous === ',') formatted += newline();
        formatted += part === ':' ? ': ' : part;
        if (part === '{' || part === '[') depth++;
      }
    }
    return { value, formatted };
  } catch (error) {
    // The engine may include the source in its message. Only use its location.
    const message = error.message;
    const offset = message.match(/ at position (\d+) \(line \d+ column \d+\)$/)?.[1];
    const position = offset === undefined
      ? (/^Unexpected end/.test(message) ? text.length : locateJsonError(text))
      : Number(offset);
    const lines = text.slice(0, position).split(/\r\n|\n|\r/);
    return { error: 'Invalid JSON', position, line: lines.length, column: lines.at(-1).length + 1 };
  }
}

export const generateUuid = () => crypto.randomUUID();

export function encodeBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let index = 0; index < bytes.length; index += 8192) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  }
  return btoa(binary);
}

export function decodeBase64(text) {
  const bytes = Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

export const encodeUrl = (text) => encodeURIComponent(text);
export const decodeUrl = (text) => decodeURIComponent(text);

const DATE_INPUT = /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/i;
export function convertTimestamp(text, unit = 'seconds', zone = 'UTC') {
  text = text.trim();
  let date;
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
    date = new Date(Number(text) * (unit === 'milliseconds' ? 1 : 1000));
  } else {
    const match = text.match(DATE_INPUT);
    if (!match) throw new RangeError('Enter a Unix timestamp or ISO date and time.');
    const [, year, month, day] = match;
    const calendar = new Date(`${year}-${month}-${day}T00:00:00Z`);
    if (!Number.isFinite(+calendar) || calendar.getUTCDate() !== Number(day)) throw new RangeError('That date does not exist.');
    date = new Date(text.length === 10 ? text + 'T00:00' : text);
  }
  if (!Number.isFinite(+date)) throw new RangeError('The date is outside the supported range.');
  const format = (timeZone) => new Intl.DateTimeFormat(undefined, {
    timeZone, year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short',
  }).format(date);
  let zoned;
  try {
    zoned = format(zone);
  } catch {
    throw new RangeError('Enter a valid IANA time zone, such as Asia/Dhaka.');
  }
  return { seconds: +date / 1000, milliseconds: +date, local: format(), utc: date.toISOString(), zoned };
}

const NUM = '[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
const RGB_CHANNEL = new RegExp(`^(${NUM})(%)?$`);
const HUE = new RegExp(`^(${NUM})(deg|grad|rad|turn)?$`, 'i');
const PERCENT = new RegExp(`^(${NUM})%$`);

function hslToRgb(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  });
}

function rgbToHsl(rgb) {
  const [r, g, b] = rgb.map((value) => value / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const delta = max - min, light = (max + min) / 2;
  if (!delta) return [0, 0, light * 100];
  const hue = max === r ? (g - b) / delta : max === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;
  return [(hue * 60 + 360) % 360, 100 * delta / (1 - Math.abs(2 * light - 1)), light * 100];
}

export function convertColor(input) {
  const text = input.trim().toLowerCase();
  const invalid = () => new RangeError('Enter HEX, RGB or HSL, such as #93a9d1, rgb(147, 169, 209) or hsl(219, 40%, 70%).');
  let values;
  let hsl;
  if (/^#?(?:[\da-f]{3}|[\da-f]{6})$/.test(text)) {
    const hex = text.replace(/^#/, '');
    values = hex.length === 3 ? [...hex].map((part) => parseInt(part.repeat(2), 16)) : hex.match(/../g).map((part) => parseInt(part, 16));
  } else {
    const match = text.match(/^(rgb|hsl)\(([^()]+)\)$/);
    if (!match) throw invalid();
    const channels = match[2].trim().split(match[2].includes(',') ? /\s*,\s*/ : /\s+/);
    if (channels.length !== 3) throw invalid();
    if (match[1] === 'rgb') {
      values = channels.map((channel) => {
        const part = channel.match(RGB_CHANNEL);
        if (!part) throw invalid();
        const value = Number(part[1]);
        if (value < 0 || value > (part[2] ? 100 : 255)) throw invalid();
        return Math.round(part[2] ? value * 255 / 100 : value);
      });
    } else {
      const [hue, saturation, lightness] = channels.map((channel, index) => channel.match(index ? PERCENT : HUE));
      if (!hue || !saturation || !lightness) throw invalid();
      const degrees = Number(hue[1]) * ({ grad: 0.9, rad: 180 / Math.PI, turn: 360 }[hue[2]] ?? 1);
      const s = Number(saturation[1]), l = Number(lightness[1]);
      if (!Number.isFinite(degrees) || s < 0 || s > 100 || l < 0 || l > 100) throw invalid();
      hsl = [(degrees % 360 + 360) % 360, s, l];
      values = hslToRgb(hsl[0], s / 100, l / 100);
    }
  }
  const [h, s, l] = (hsl ?? rgbToHsl(values)).map((value) => Number(value.toFixed(2)));
  return {
    hex: '#' + values.map((value) => value.toString(16).padStart(2, '0')).join(''),
    rgb: `rgb(${values.join(', ')})`,
    hsl: `hsl(${h}, ${s}%, ${l}%)`,
  };
}

const capitalize = (word) => {
  const [first, ...rest] = word;
  return first.toUpperCase() + rest.join('');
};
export function convertCase(text, style) {
  if (style === 'upper') return text.toUpperCase();
  if (style === 'lower') return text.toLowerCase();
  const words = text.replace(/([\p{Lu}])([\p{Lu}][\p{Ll}])/gu, '$1 $2')
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  if (style === 'camel') return (words[0] ?? '') + words.slice(1).map(capitalize).join('');
  if (style === 'pascal') return words.map(capitalize).join('');
  if (style === 'title') return words.map(capitalize).join(' ');
  if (style === 'snake') return words.join('_');
  if (style === 'kebab') return words.join('-');
  throw new RangeError('Choose a valid case.');
}

export function diffLines(before, after) {
  const lines = (text) => text === '' ? [] : text.split(/\r\n|\n|\r/);
  const a = lines(before), b = lines(after);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const result = a.slice(0, start).map((text) => ({ type: 'equal', text }));
  const rows = endA - start, cols = endB - start;
  if (!rows || !cols) {
    for (const text of a.slice(start, endA)) result.push({ type: 'remove', text });
    for (const text of b.slice(start, endB)) result.push({ type: 'add', text });
  } else {
    if ((rows + 1) * (cols + 1) > 1_000_000) throw new RangeError('Compare smaller sections when many lines have changed.');
    const stride = cols + 1;
    const scores = new Uint32Array((rows + 1) * stride);
    for (let i = rows - 1; i >= 0; i--) {
      for (let j = cols - 1; j >= 0; j--) {
        const at = i * stride + j;
        scores[at] = a[start + i] === b[start + j]
          ? scores[at + stride + 1] + 1 : Math.max(scores[at + stride], scores[at + 1]);
      }
    }
    let i = 0, j = 0;
    while (i < rows || j < cols) {
      if (i < rows && j < cols && a[start + i] === b[start + j]) {
        result.push({ type: 'equal', text: a[start + i] });
        i++; j++;
      } else if (i < rows && (j === cols || scores[(i + 1) * stride + j] >= scores[i * stride + j + 1])) {
        result.push({ type: 'remove', text: a[start + i++] });
      } else {
        result.push({ type: 'add', text: b[start + j++] });
      }
    }
  }
  for (const text of a.slice(endA)) result.push({ type: 'equal', text });
  return result;
}

const TOOLS = [
  ['json', 'JSON'], ['uuid', 'UUID'], ['base64', 'Base64'], ['url', 'URL'],
  ['time', 'Unix time'], ['color', 'Colour'], ['case', 'Text case'], ['diff', 'Line diff'],
];

const panels = new WeakMap();
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};
function select(label, options) {
  const input = el('select');
  input.setAttribute('aria-label', label);
  for (const [value, text] of options) input.add(new Option(text, value));
  return input;
}
function field(label, control) {
  const wrapper = el('label', 'btf-field');
  wrapper.append(el('span', null, label), control);
  return wrapper;
}
function button(text, className, click) {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', click);
  return node;
}

export function render(container, { tool = 'json', input = '', operation } = {}) {
  close(container);
  const root = el('section', 'btf-panel btf-toolbox');
  const heading = el('h2', null, 'Developer toolbox');
  const nav = el('div', 'btf-tabs');
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', 'Developer utilities');
  const body = el('div', 'btf-stack');
  root.append(heading, nav, body);
  container.append(root);
  const drafts = new Map([[tool, { input, choice: operation }]]);
  let active;
  let readDraft;
  for (const [id, label] of TOOLS) {
    const tab = button(label, '', () => show(id));
    tab.dataset.tool = id;
    nav.append(tab);
  }

  function show(id) {
    if (active) drafts.set(active, readDraft());
    active = id;
    const draft = drafts.get(id) ?? {};
    for (const tab of nav.children) tab.setAttribute('aria-pressed', String(tab.dataset.tool === id));
    body.replaceChildren();
    const form = el('form', 'btf-stack');
    const controls = el('div', 'btf-actions');
    const status = el('div', 'btf-status');
    status.setAttribute('role', 'status');
    const editors = el('div', id === 'diff' ? 'btf-grid' : 'btf-tool-editors');
    const source = el('textarea', 'btf-code');
    const other = el('textarea', 'btf-code');
    const result = el('pre', 'btf-output btf-code');
    const swatch = el('div', 'btf-swatch');
    swatch.hidden = true;
    const sample = {
      json: '{"ready":true,"items":[1,2,3]}', base64: 'Text or Base64', url: 'Text or encoded URL component',
      time: '1735689600 or 2025-01-01T00:00:00Z', color: '#93a9d1', case: 'HTTP response code',
      diff: 'Paste the original text',
    };
    source.rows = 6;
    source.spellcheck = false;
    source.placeholder = sample[id] ?? '';
    source.value = draft.input ?? '';
    other.rows = 6;
    other.spellcheck = false;
    other.placeholder = 'Paste the revised text';
    other.value = draft.other ?? '';
    result.tabIndex = 0;
    result.setAttribute('aria-label', 'Result');
    if (id !== 'uuid') editors.append(field(id === 'diff' ? 'Original' : 'Input', source));
    if (id === 'diff') editors.append(field('Revised', other));
    const option = {
      base64: ['Operation', [['encode', 'Encode'], ['decode', 'Decode']]],
      url: ['Operation', [['encode', 'Encode component'], ['decode', 'Decode component']]],
      time: ['Unix input unit', [['seconds', 'Seconds'], ['milliseconds', 'Milliseconds']]],
      case: ['Output case', [['camel', 'camelCase'], ['snake', 'snake_case'], ['kebab', 'kebab-case'],
        ['pascal', 'PascalCase'], ['upper', 'UPPER'], ['lower', 'lower'], ['title', 'Title Case']]],
    }[id];
    const choice = option ? select(...option) : null;
    if (choice && draft.choice) choice.value = draft.choice;
    const zone = el('input');
    zone.value = draft.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
    zone.spellcheck = false;
    zone.placeholder = 'Asia/Dhaka';
    readDraft = () => ({ input: source.value, other: other.value, choice: choice?.value, zone: zone.value });
    if (choice) controls.append(field(option[0], choice));
    if (id === 'time') {
      const zones = el('datalist');
      zones.id = 'btf-time-zones-' + generateUuid();
      const names = new Set(['UTC', zone.value, ...(Intl.supportedValuesOf?.('timeZone') ?? [])]);
      for (const name of names) zones.append(new Option(name, name));
      zone.setAttribute('list', zones.id);
      controls.append(field('IANA time zone', zone), zones);
    }
    const submit = el('button', 'btf-primary', {
      json: 'Format & validate', uuid: 'Generate UUID', color: 'Convert', time: 'Convert',
      case: 'Convert', diff: 'Compare lines', base64: 'Run', url: 'Run',
    }[id]);
    submit.type = 'submit';
    const output = el('div', 'btf-field btf-result');
    const copy = button('Copy result', '', async () => {
      try {
        await navigator.clipboard.writeText(result.textContent);
        status.textContent = 'Copied to clipboard.';
      } catch {
        status.textContent = 'Clipboard access was unavailable.';
      }
    });
    copy.disabled = true;
    const resultLabel = el('div', 'btf-result-head');
    resultLabel.append(el('span', null, 'Result'), copy);
    output.append(resultLabel, result, swatch);
    if (id !== 'diff') editors.append(output);
    controls.append(submit);
    form.append(editors, controls);
    if (id === 'diff') form.append(output);
    form.append(status);
    body.append(form);

    const run = () => {
      status.textContent = '';
      result.replaceChildren();
      swatch.hidden = true;
      copy.disabled = true;
      const text = source.value;
      try {
        if (id === 'json') {
          const json = formatJson(text);
          if (json.error) {
            status.textContent = `${json.error} at line ${json.line}, column ${json.column}.`;
            source.focus();
            source.setSelectionRange(json.position, json.position);
            return;
          }
          result.textContent = json.formatted;
          status.textContent = 'Valid JSON.';
        }
        if (id === 'uuid') result.textContent = generateUuid();
        if (id === 'base64') result.textContent = (choice.value === 'encode' ? encodeBase64 : decodeBase64)(text);
        if (id === 'url') result.textContent = (choice.value === 'encode' ? encodeUrl : decodeUrl)(text);
        if (id === 'time') {
          const time = convertTimestamp(text, choice.value, zone.value.trim());
          result.textContent = [
            `Seconds       ${time.seconds}`, `Milliseconds  ${time.milliseconds}`,
            `Local         ${time.local}`, `UTC           ${time.utc}`, `${zone.value.trim()}  ${time.zoned}`,
          ].join('\n');
        }
        if (id === 'color') {
          const color = convertColor(text);
          result.textContent = Object.values(color).join('\n');
          swatch.style.backgroundColor = color.hex;
          swatch.setAttribute('aria-label', `Colour swatch ${color.hex}`);
          swatch.setAttribute('role', 'img');
          swatch.hidden = false;
        }
        if (id === 'case') result.textContent = convertCase(text, choice.value);
        if (id === 'diff') {
          const diff = diffLines(text, other.value);
          const fragment = document.createDocumentFragment();
          for (const [index, line] of diff.entries()) {
            const prefix = { add: '+ ', remove: '- ', equal: '  ' }[line.type];
            fragment.append(el('span', `btf-diff-${line.type}`, prefix + line.text + (index + 1 < diff.length ? '\n' : '')));
          }
          result.append(fragment);
          if (!diff.some(({ type }) => type !== 'equal')) status.textContent = 'No lines changed.';
        }
        copy.disabled = !result.textContent;
      } catch (error) {
        status.textContent = ['base64', 'url'].includes(id) ? 'Could not convert the input. Check its encoding.' : error.message;
      }
    };
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      run();
    });
    if (id === 'uuid' || (draft.input && id !== 'diff')) run();
  }

  const panel = { close: () => close(container) };
  panels.set(container, root);
  show(TOOLS.some(([id]) => id === tool) ? tool : 'json');
  return panel;
}

export const open = render;
export function close(container) {
  panels.get(container)?.remove();
  panels.delete(container);
}
export const widget = { type: 'toolbox', size: '4x4', create: () => ({}), render };
