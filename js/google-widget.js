// Gmail accounts: every Gmail account signed in on this browser, in Gmail's own order (/u/0, /u/1,
// …). Click one to open its inbox.
//
// Found through Gmail's inbox feed (mail.google.com/mail/u/N/feed/atom), read with the browser's
// own Gmail sign-in: it says which email is signed in at each number. BetterTab asks /u/0, /u/1,
// … until a number isn't signed in. No password or token is involved, and the list is kept only
// on this computer ('gacc:list', left out of backups).
import * as store from './store.js';
import { note } from './quiet-errors.js';
import { hasOrigins, requestOrigins, FEATURE_ORIGINS } from './perms.js';

const CACHE = 'gacc:list';
const CHECKED = 'gacc:at';  // when the list was last checked, shared by every open tab
const MAX = 10;             // Google allows at most 10 signed-in accounts
const GAP = 2;              // numbers in a row with nobody signed in before we stop looking
const EVERY = 60 * 1000;    // check at most once a minute (opening many tabs is still one check)
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

// In the extension, the background script asks Gmail (js/background.js): a page asking would make
// the browser pop up a Username / Password box for the first number nobody is signed in to.
// Outside the extension (a local preview) there's no background script, so the page asks itself.
// Answers: { index, email } signed in · null nobody here · { error } Gmail couldn't be reached.
async function readSlot(u) {
  if (globalThis.chrome?.runtime?.id && chrome.runtime.sendMessage) {
    try { return await chrome.runtime.sendMessage({ type: 'gmail-slot', u }); } catch { return { error: true }; }
  }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    // Don't follow a redirect to Google's sign-in page. That is what pops the account
    // chooser in the Chrome menu. A signed-in inbox answers here on its own.
    const r = await fetch(`https://mail.google.com/mail/u/${u}/feed/atom`, { credentials: 'include', redirect: 'manual', cache: 'no-store', signal: ctrl.signal });
    if (r.type === 'opaqueredirect' || !r.ok) return null;
    const xml = await r.text();
    // <title>Gmail - Inbox for name@gmail.com</title>
    const email = ((xml.match(/<title>([^<]*)<\/title>/) || [])[1]?.match(EMAIL) || xml.match(EMAIL) || [])[0];
    return email ? { index: u, email } : null;
  } catch {
    return { error: true };
  } finally {
    clearTimeout(t);
  }
}

/**
 * [{ index, email }] in /u/N order. Looks past a number that doesn't answer (an expired sign-in,
 * an account without Gmail), and stops after GAP empty numbers in a row. Throws when Gmail
 * couldn't be reached, so the last good list is kept instead of being wiped.
 */
export async function fetchGoogleAccounts() {
  const list = [];
  let empty = 0;
  for (let u = 0; u < MAX && empty < GAP; u++) {
    const acc = await readSlot(u);
    if (acc?.error) throw new Error('Gmail couldn’t be reached');
    // Nobody here (or Gmail sent back an account we already have: past the last one).
    if (!acc?.email || list.some((a) => a.email.toLowerCase() === acc.email.toLowerCase())) { empty++; continue; }
    empty = 0;
    list.push({ index: acc.index, email: acc.email });
  }
  await store.set({ [CACHE]: list, [CHECKED]: Date.now() });
  return list;
}

/**
 * The account list. fresh: false gives the saved list straight away. Otherwise it's checked,
 * at most once a minute across all tabs, unless force (the Refresh button).
 */
let inFlight = null;
export async function loadGoogleAccounts({ fresh = true, force = false } = {}) {
  const got = await store.get([CACHE, CHECKED]);
  const cached = got[CACHE] || [];
  if (!fresh) return cached;
  if (!(await hasOrigins(FEATURE_ORIGINS.gmail))) return cached; // Gmail is optional: nothing is asked until you allow it
  if (!force && Date.now() - (got[CHECKED] || 0) < EVERY) return cached; // checked a moment ago
  inFlight ??= fetchGoogleAccounts().finally(() => { inFlight = null; });
  try { return await inFlight; } catch (e) { note('Gmail accounts not readable right now', e); return cached; }
}

// Gmail's four-colour M, Drive's triangle, the Google G, and Calendar's date mark.
const GMAIL = '<svg viewBox="0 0 48 36" aria-hidden="true"><path fill="#4285f4" d="M3.3 36h7.6V17.5L0 9.4v23.3C0 34.5 1.5 36 3.3 36z"/><path fill="#34a853" d="M37.1 36h7.6c1.8 0 3.3-1.5 3.3-3.3V9.4l-10.9 8.1z"/><path fill="#fbbc04" d="M37.1 3.4v14.1L48 9.4V5c0-4.1-4.6-6.4-7.9-4z"/><path fill="#ea4335" d="M10.9 17.5V3.4L24 13.2l13.1-9.8v14.1L24 27.3z"/><path fill="#c5221f" d="M0 5v4.4l10.9 8.1V3.4L7.9 1C4.6-1.4 0 .9 0 5z"/></svg>';
const DRIVE = '<svg viewBox="0 0 87.3 78" aria-hidden="true"><path fill="#0066da" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3L27.5 53H0c0 1.55.4 3.1 1.2 4.5z"/><path fill="#00ac47" d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z"/><path fill="#ea4335" d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.852 11.5z"/><path fill="#00832d" d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z"/><path fill="#2684fc" d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"/><path fill="#ffba00" d="M73.4 26.5 60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z"/></svg>';
const GOOGLE = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/><path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/><path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/><path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/></svg>';
const CALENDAR = '<svg viewBox="0 0 200 200" aria-hidden="true"><g transform="translate(3.75 3.75)"><path fill="#FFFFFF" d="M148.882,43.618l-47.368-5.263l-57.895,5.263L38.355,96.25l5.263,52.632l52.632,6.579l52.632-6.579l5.263-53.947L148.882,43.618z"/><path fill="#1A73E8" d="M65.211,125.276c-3.934-2.658-6.658-6.539-8.145-11.671l9.132-3.763c0.829,3.158,2.276,5.605,4.342,7.342c2.053,1.737,4.553,2.592,7.474,2.592c2.987,0,5.553-0.908,7.697-2.724s3.224-4.132,3.224-6.934c0-2.868-1.132-5.211-3.395-7.026s-5.105-2.724-8.5-2.724h-5.276v-9.039H76.5c2.921,0,5.382-0.789,7.382-2.368c2-1.579,3-3.737,3-6.487c0-2.447-0.895-4.395-2.684-5.855s-4.053-2.197-6.803-2.197c-2.684,0-4.816,0.711-6.395,2.145s-2.724,3.197-3.447,5.276l-9.039-3.763c1.197-3.395,3.395-6.395,6.618-8.987c3.224-2.592,7.342-3.895,12.342-3.895c3.697,0,7.026,0.711,9.974,2.145c2.947,1.434,5.263,3.421,6.934,5.947c1.671,2.539,2.5,5.382,2.5,8.539c0,3.224-0.776,5.947-2.329,8.184c-1.553,2.237-3.461,3.947-5.724,5.145v0.539c2.987,1.25,5.421,3.158,7.342,5.724c1.908,2.566,2.868,5.632,2.868,9.211s-0.908,6.776-2.724,9.579c-1.816,2.803-4.329,5.013-7.513,6.618c-3.197,1.605-6.789,2.421-10.776,2.421C73.408,129.263,69.145,127.934,65.211,125.276z"/><path fill="#1A73E8" d="M121.25,79.961l-9.974,7.25l-5.013-7.605l17.987-12.974h6.895v61.197h-9.895L121.25,79.961z"/><path fill="#EA4335" d="M148.882,196.25l47.368-47.368l-23.684-10.526l-23.684,10.526l-10.526,23.684L148.882,196.25z"/><path fill="#34A853" d="M33.092,172.566l10.526,23.684h105.263v-47.368H43.618L33.092,172.566z"/><path fill="#4285F4" d="M12.039-3.75C3.316-3.75-3.75,3.316-3.75,12.039v136.842l23.684,10.526l23.684-10.526V43.618h105.263l10.526-23.684L148.882-3.75H12.039z"/><path fill="#188038" d="M-3.75,148.882v31.579c0,8.724,7.066,15.789,15.789,15.789h31.579v-47.368H-3.75z"/><path fill="#FBBC04" d="M148.882,43.618v105.263h47.368V43.618l-23.684-10.526L148.882,43.618z"/><path fill="#1967D2" d="M196.25,43.618V12.039c0-8.724-7.066-15.789-15.789-15.789h-31.579v47.368H196.25z"/></g></svg>';
const REFRESH = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4.5h-4.5"/></svg>';
const X = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';

// Opened by the account's number, like Gmail's own addresses. Order is the settings control.
const SERVICES = {
  gmail: { label: 'Gmail', logo: GMAIL, url: (u) => `https://mail.google.com/mail/u/${u}/#inbox` },
  drive: { label: 'Drive', logo: DRIVE, url: (u) => `https://drive.google.com/drive/u/${u}/my-drive` },
  account: { label: 'Google', logo: GOOGLE, url: (u) => `https://myaccount.google.com/u/${u}/` },
  calendar: { label: 'Calendar', logo: CALENDAR, url: (u) => `https://calendar.google.com/calendar/u/${u}/r` },
};

export const googleWidgets = {
  gaccounts: {
    name: 'Gmail accounts',
    description: 'Every Gmail account signed in on this browser. Click one to open its inbox.',
    icon: GMAIL,
    theme: {}, // its own look ("Default"): white, like Gmail
    hideName: true, // it has its own heading with the Gmail logo
    size: '2x2',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    create: () => ({ open: 'gmail', hidden: [], showDomain: true }),
    mount(body, w, api) {
      const d = w.data;
      body.innerHTML = `
        <div class="gm">
          <div class="gm-head"><span class="gm-logo">${GMAIL}</span><span class="gm-title">Gmail</span><button type="button" class="gm-refresh" aria-label="Check for accounts now" title="Check for accounts now">${REFRESH}</button></div>
          <ul class="gm-list" aria-label="Gmail accounts"></ul>
          <div class="gm-empty" hidden><p></p><a class="gm-open" target="_blank" rel="noopener" href="https://mail.google.com/mail/u/0/#inbox">Open Gmail</a></div>
        </div>`;
      const list = body.querySelector('.gm-list'), empty = body.querySelector('.gm-empty');
      let all = [];

      function draw(accounts = all) {
        all = accounts;
        const hidden = new Set((d.hidden || []).map((e) => String(e).toLowerCase()));
        const shown = all.filter((a) => a && typeof a.email === "string" && !hidden.has(a.email.toLowerCase()));
        const svc = SERVICES[d.open] || SERVICES.gmail;
        body.querySelector('.gm-logo').innerHTML = svc.logo;
        body.querySelector('.gm-title').textContent = svc.label;
        list.setAttribute('aria-label', `${svc.label} accounts`);
        const open = empty.querySelector('.gm-open');
        open.href = svc.url(0);
        open.textContent = `Open ${svc.label}`;
        list.classList.toggle('gm-nodomain', d.showDomain === false);
        empty.hidden = shown.length > 0;
        list.hidden = !shown.length;
        empty.querySelector('p').textContent = all.length
          ? 'All your accounts are hidden. Show them again from Settings.'
          : 'Sign in to Gmail in this browser and your accounts show up here.';
        list.replaceChildren(...shown.map((acc) => {
          const li = document.createElement('li');
          li.className = 'gm-item';
          const a = document.createElement('a');
          a.className = 'gm-row';
          a.href = svc.url(acc.index);
          a.title = `Open ${svc.label} for ${acc.email}`;
          if (d.newTab) { a.target = '_blank'; a.rel = 'noopener'; }
          const [user, domain] = acc.email.split('@');
          a.innerHTML = '<span class="gm-mail"><b></b><span></span></span>';
          a.querySelector('b').textContent = user;
          a.querySelector('.gm-mail span').textContent = '@' + domain;
          // take it off this list (Settings → "Show hidden accounts" brings it back)
          const x = document.createElement('button');
          x.type = 'button';
          x.className = 'gm-x';
          x.innerHTML = X;
          x.title = 'Remove from this list';
          x.setAttribute('aria-label', `Remove ${acc.email} from this list`);
          x.addEventListener('click', () => {
            d.hidden = [...new Set([...(d.hidden || []), acc.email])];
            api.save();
            if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
              li.animate([{ opacity: 1, height: li.offsetHeight + 'px', marginBottom: '2px' }, { opacity: 0, height: '0px', marginBottom: '0px' }], { duration: 220, easing: 'ease' }).finished.then(() => draw(), () => draw());
            } else draw();
          });
          li.append(a, x);
          return li;
        }));
        api.setCount('');
      }

      // Light on purpose: no timer. The saved list shows straight away; Gmail is checked when a new
      // tab opens or you come back to one (at most once a minute, shared by all tabs), or when you
      // press Refresh. When any tab finds a change, every open tab redraws from the saved list.
      const refresh = (force = false) => {
        if (!body.isConnected) return Promise.resolve();
        return loadGoogleAccounts({ force }).then((l) => { if (body.isConnected) draw(l); }, note);
      };
      loadGoogleAccounts({ fresh: false }).then((l) => draw(l), note);
      refresh();
      const onVis = () => { if (!body.isConnected) document.removeEventListener('visibilitychange', onVis); else if (!document.hidden) refresh(); };
      document.addEventListener('visibilitychange', onVis);
      store.onChange?.((c) => { if (c[CACHE] && body.isConnected) loadGoogleAccounts({ fresh: false }).then(draw, note); });
      const rb = body.querySelector('.gm-refresh');
      rb.addEventListener('click', async () => {
        if (rb.classList.contains('spin')) return;
        // Gmail access is optional: the browser asks here, the first time you press Refresh.
        if (!(await hasOrigins(FEATURE_ORIGINS.gmail)) && !(await requestOrigins(FEATURE_ORIGINS.gmail, ['declarativeNetRequestWithHostAccess']))) return;
        rb.classList.add('spin');
        await refresh(true);
        rb.classList.remove('spin');
      });
    },
    settings: (w) => [
      { label: 'Click opens', choice: Object.entries(SERVICES).map(([id, s]) => [id, s.label]), get: () => w.data.open || 'gmail', set: (v) => { w.data.open = v; } },
      { label: 'Show the part after @', hint: 'Like @gmail.com', get: () => w.data.showDomain !== false, set: (v) => { w.data.showDomain = v; } },
      { label: 'Open in a new tab', get: () => !!w.data.newTab, set: (v) => { w.data.newTab = v; } },
      { note: 'Accounts show in Gmail’s order. Hover one and press × to remove it from this list (you stay signed in).' },
      { actions: [{ label: 'Show hidden accounts', disabled: () => !(w.data.hidden || []).length, run: () => { w.data.hidden = []; } }] },
    ],
  },
};

const MEETINGS_KEY = 'bt:meetings';
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
const GOOGLE_ORIGIN = 'https://www.googleapis.com/*';
const zoneNames = [
  ['Local', undefined], ['Dhaka', 'Asia/Dhaka'], ['Sydney', 'Australia/Sydney'], ['New York', 'America/New_York'],
];

export function meetingLink(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

// Convert a wall time to an instant using IANA data, including offsets either side of DST.
export function meetingInstant(value, timeZone) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return null;
  const utc = Date.parse(value + ':00Z');
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 16) !== value) return null;
  try {
    const format = new Intl.DateTimeFormat('en-CA', {
      timeZone, calendar: 'iso8601', numberingSystem: 'latn', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
    const wall = (time) => {
      const p = Object.fromEntries(format.formatToParts(time).map(({ type, value }) => [type, value]));
      return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
    };
    const candidates = new Set([-86400000, 0, 86400000].map((offset) => {
      const probe = utc + offset;
      return utc + (probe - Date.parse(wall(probe) + ':00Z'));
    }));
    const matches = [...candidates].filter((time) => wall(time) === value).sort((a, b) => a - b);
    return matches[0] ?? null;
  } catch { return null; }
}

export function meetingTimes(at) {
  return zoneNames.map(([city, timeZone]) => [city, new Intl.DateTimeFormat(undefined, {
    timeZone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(at)]);
}

async function googleMeetings() {
  const manifest = chrome.runtime.getManifest();
  if (!manifest.oauth2?.client_id || !manifest.oauth2.scopes?.includes(CALENDAR_SCOPE)) {
    throw new Error('Needs your own OAuth client ID and read-only scope in manifest.json.');
  }
  if (!(await chrome.permissions.request({ permissions: ['identity'], origins: [GOOGLE_ORIGIN] }))) {
    throw new Error('Google Calendar permission was declined.');
  }
  const { token } = await chrome.identity.getAuthToken({ interactive: true, scopes: [CALENDAR_SCOPE] });
  if (!token) throw new Error('Google Calendar sign-in was not completed.');
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '50',
    fields: 'items(id,summary,start,hangoutLink,conferenceData(entryPoints(entryPointType,uri)))',
  });
  const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?' + params, {
    headers: { Authorization: 'Bearer ' + token }, credentials: 'omit', redirect: 'error',
    cache: 'no-store', signal: AbortSignal.timeout(12000),
  });
  if (response.status === 401) await chrome.identity.removeCachedAuthToken({ token });
  if (!response.ok) throw new Error('Could not read Google Calendar. Check access and try again.');
  const data = await response.json();
  return (data.items || []).filter((event) => event.start?.dateTime).map((event) => ({
    id: 'google:' + event.id,
    title: event.summary || 'Untitled event',
    at: Date.parse(event.start.dateTime),
    url: meetingLink(event.hangoutLink || event.conferenceData?.entryPoints?.find((point) => point.entryPointType === 'video')?.uri),
    source: 'Google Calendar',
  }));
}

let importedMeetings = [];
const meetingListeners = new Set();
if (typeof window !== 'undefined') store.onChange((changes) => {
  if (changes[MEETINGS_KEY]) for (const listener of meetingListeners) listener(true);
});

async function changeMeetings(edit) {
  const update = async () => {
    const records = (await store.get(MEETINGS_KEY))[MEETINGS_KEY] || [];
    await store.set({ [MEETINGS_KEY]: edit(records) });
  };
  if (navigator.locks) await navigator.locks.request(MEETINGS_KEY, update);
  else await update();
  for (const listener of meetingListeners) listener(true);
}

function upcoming(records) {
  // Keep a Join action available during the first 30 minutes of a meeting.
  return [...records, ...importedMeetings]
    .filter(({ at }) => Number.isFinite(at) && at > Date.now() - 30 * 60000)
    .sort((a, b) => a.at - b.at);
}

function joinLink(event) {
  const url = meetingLink(event.url);
  if (!url) return null;
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noreferrer';
  link.textContent = 'Join';
  link.className = 'btf-meeting-join';
  return link;
}

export async function openMeetings() {
  if (document.querySelector('.btf-meetings-dialog[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'btf-panel btf-dialog btf-meetings-dialog';
  dialog.setAttribute('aria-labelledby', 'meetings-title');
  dialog.innerHTML = `
    <header class="btf-dialog-head"><h2 id="meetings-title">Meetings</h2><button type="button" data-close>Close</button></header>
    <form class="btf-meeting-form">
      <label>Title<input name="title" required maxlength="100"></label>
      <label>Date and time<input name="when" type="datetime-local" required></label>
      <label>Time zone<input name="zone" list="btf-time-zones" required placeholder="Asia/Dhaka"></label>
      <datalist id="btf-time-zones"></datalist>
      <label>Join link <small>Optional</small><input name="url" type="url" placeholder="https://…"></label>
      <div class="btf-actions"><button type="submit">Add meeting</button><button type="button" data-cancel hidden>Cancel edit</button></div>
    </form>
    <p data-status role="status"></p>
    <div data-list class="btf-meeting-list"></div>
    <details class="btf-google-calendar">
      <summary>Google Calendar</summary>
      <p data-google-note></p>
      <div class="btf-actions"><button type="button" data-google>Read upcoming events</button><button type="button" data-clear>Clear imported events</button></div>
    </details>`;
  const q = (selector) => dialog.querySelector(selector);
  const form = q('form'), fields = form.elements, list = q('[data-list]');
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const zones = [...new Set([localZone, 'UTC', ...zoneNames.map(([, zone]) => zone).filter(Boolean), ...(Intl.supportedValuesOf?.('timeZone') || [])])];
  const datalist = q('datalist');
  datalist.replaceChildren(...zones.map((zone) => new Option(zone, zone)));
  const supported = !!globalThis.chrome?.runtime?.getManifest?.().oauth2?.client_id;
  q('[data-google]').disabled = !supported;
  q('[data-google-note]').textContent = supported
    ? 'Read timed events from your primary calendar on request. Imported events stay in this open tab until cleared or reloaded.'
    : 'Needs your own OAuth client ID. Enable Google Calendar API and configure a Chrome Extension OAuth client and calendar.events.readonly in manifest.json. Manual meetings are available without Google.';
  const say = (message) => { q('[data-status]').textContent = message; };
  let editing = null;
  function reset() {
    editing = null; form.reset(); fields.zone.value = localZone;
    q('[type=submit]').textContent = 'Add meeting';
    q('[data-cancel]').hidden = true;
  }
  reset();
  async function draw() {
    const records = (await store.get(MEETINGS_KEY))[MEETINGS_KEY] || [];
    list.replaceChildren();
    const events = [...upcoming(records), ...records.filter(({ at }) => at <= Date.now() - 30 * 60000).sort((a, b) => b.at - a.at)];
    if (!events.length) list.textContent = 'No meetings scheduled.';
    for (const event of events) {
      const card = document.createElement('article');
      card.innerHTML = '<header><strong></strong><div class="btf-actions"></div></header><dl></dl>';
      card.querySelector('strong').textContent = event.title;
      const meta = card.querySelector('dl'), buttons = card.querySelector('.btf-actions');
      for (const [zone, value] of meetingTimes(event.at)) {
        const dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = zone; dd.textContent = value;
        meta.append(dt, dd);
      }
      const join = joinLink(event);
      if (join) buttons.append(join);
      if (!event.source) {
        for (const [label, action] of [
          ['Edit', () => {
            editing = event.id;
            fields.title.value = event.title; fields.when.value = event.when;
            fields.zone.value = event.zone; fields.url.value = event.url;
            q('[type=submit]').textContent = 'Save meeting';
            q('[data-cancel]').hidden = false;
            fields.title.focus();
          }],
          ['Remove', async () => {
            if (!(await uiConfirm({ title: 'Remove this meeting?', message: event.title, confirmLabel: 'Remove', danger: true }))) return;
            await changeMeetings((all) => all.filter((record) => record.id !== event.id));
            if (editing === event.id) reset();
          }],
        ]) {
          const button = document.createElement('button');
          button.textContent = label;
          button.onclick = () => Promise.resolve(action()).catch(() => say('Could not save meeting changes.'));
          buttons.append(button);
        }
      } else {
        const badge = document.createElement('small');
        badge.textContent = event.source;
        buttons.append(badge);
      }
      list.append(card);
    }
    q('[data-clear]').disabled = !importedMeetings.length;
  }
  const redraw = () => draw().catch(() => say('Could not load meetings.'));
  form.onsubmit = async (event) => {
    event.preventDefault();
    const title = fields.title.value.trim(), when = fields.when.value, zone = fields.zone.value.trim();
    const at = meetingInstant(when, zone), url = meetingLink(fields.url.value);
    if (!title || at === null || (fields.url.value && !url)) {
      say('Enter a title, a valid date and IANA time zone, and an HTTP or HTTPS join link if needed.');
      return;
    }
    const record = { id: editing || crypto.randomUUID(), title, when, zone, at, url };
    try {
      await changeMeetings((all) => [...all.filter((item) => item.id !== record.id), record]);
      say(editing ? 'Meeting updated.' : 'Meeting added.');
      reset();
    } catch { say('Could not save the meeting.'); }
  };
  q('[data-cancel]').onclick = reset;
  q('[data-close]').onclick = () => dialog.close();
  let googleRequest = 0;
  q('[data-google]').onclick = async (event) => {
    const request = ++googleRequest;
    const button = event.currentTarget;
    button.disabled = true;
    say('Reading Google Calendar…');
    try {
      const meetings = await googleMeetings();
      if (request !== googleRequest) return;
      importedMeetings = meetings;
      for (const listener of meetingListeners) listener();
      say(importedMeetings.length ? 'Google Calendar events loaded.' : 'No upcoming timed events on Google Calendar.');
    } catch { say('Could not connect to Google Calendar. Check your client ID, permission and account access.'); }
    finally { button.disabled = false; }
  };
  q('[data-clear]').onclick = () => {
    googleRequest++;
    importedMeetings = [];
    for (const listener of meetingListeners) listener();
    say('Google Calendar events cleared from this tab.');
  };
  meetingListeners.add(redraw);
  dialog.addEventListener('close', () => { googleRequest++; meetingListeners.delete(redraw); dialog.remove(); }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  redraw();
}

export function mountMeetings(body, { compact = false } = {}) {
  const box = document.createElement('div');
  box.className = 'btf-meeting-widget' + (compact ? ' btf-meeting-compact' : '');
  box.innerHTML = '<div class="btf-meeting-next"><small>Next meeting</small><strong></strong><span class="btf-meeting-count"></span></div><div class="btf-meeting-list"></div><button type="button">Manage meetings</button>';
  body.append(box);
  box.querySelector('button').onclick = openMeetings;
  const next = box.querySelector('strong'), countdown = box.querySelector('.btf-meeting-count'), list = box.querySelector('.btf-meeting-list');
  let records = [], selected, disposed = false;
  function draw() {
    const events = upcoming(records);
    const event = events.find(({ at }) => at > Date.now());
    next.textContent = event?.title || 'No upcoming meetings';
    const minutes = event ? Math.ceil((event.at - Date.now()) / 60000) : 0;
    const hours = Math.floor(minutes / 60);
    countdown.textContent = !event ? '' : hours >= 24
      ? `In ${Math.floor(hours / 24)}d ${hours % 24}h`
      : hours ? `In ${hours}h ${minutes % 60}m` : `In ${minutes} min`;
    const key = JSON.stringify(events);
    if (key === selected) return;
    selected = key;
    list.replaceChildren(...events.slice(0, 5).map((item) => {
      const row = document.createElement('div'), summary = document.createElement('div');
      const time = meetingTimes(item.at);
      const title = document.createElement('b');
      title.textContent = item.title;
      const when = document.createElement('small');
      when.textContent = time[0][1];
      summary.append(title, when);
      if (!compact) {
        const zones = document.createElement('div');
        zones.className = 'btf-meeting-zones';
        for (const [name, value] of time.slice(1)) {
          const chip = document.createElement('span');
          chip.textContent = `${name} ${value.replace(/^\w+, /, '')}`;
          zones.append(chip);
        }
        summary.append(zones);
      }
      row.append(summary);
      const join = joinLink(item);
      if (join) row.append(join);
      return row;
    }));
  }
  async function refresh(reload) {
    if (reload) {
      try { records = (await store.get(MEETINGS_KEY))[MEETINGS_KEY] || []; }
      catch { if (!disposed) next.textContent = 'Could not load meetings'; return; }
    }
    if (!disposed) draw();
  }
  meetingListeners.add(refresh);
  const timer = setInterval(draw, 15000);
  refresh(true);
  return () => { disposed = true; meetingListeners.delete(refresh); clearInterval(timer); box.remove(); };
}

googleWidgets.meetings = {
  name: 'Meetings',
  description: 'Upcoming calls, time zones and quick join links.',
  icon: CALENDAR,
  size: '4x4', sizes: ['4x2', '4x4'],
  create: () => ({}),
  mount: (body) => mountMeetings(body),
};
