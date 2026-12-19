# Testing

## Automated (no dependencies)

```bash
node --test tests/          # search rules, GitHub data layer, greeting/schedule, updater safety, unzip limits
```

## What was checked, and how

| Check | How | Result |
|---|---|---|
| Real extension load, permissions as designed | Chrome 158 headless, `Extensions.loadUnpacked`, `chrome.permissions.getAll()` | only `github.com` + `api.github.com` hosts; no console errors |
| Fresh install | new profile | Work mode, 11 dock apps, 4 widgets, split Work/Chill settings |
| Upgrade from upstream state | upstream 1.0.1 saved state loaded into this build | mode, apps, widgets, search choice, Oswald clock kept; greeting stays off |
| Clock, greeting, world clocks | screenshots, Dhaka/Sydney/New York via `Intl` zones | correct, DST-safe (no offsets in code) |
| Dock, search, prefixes, URL detection | unit tests + DOM check of `/c explain closures` | passes |
| Work/Chill switch, settings, wallpapers | screenshots | pass |
| Responsive | 960×600, 1280×720, 1366×768, 1800×1125, 1920×1080, 2560×1440, 3440×1440, 480×800 | no horizontal scroll, no widget overlap (widgets hidden under 720 px) |
| Reduced motion | `prefers-reduced-motion` emulation | transitions 1 ms, no magnification, no wallpaper animation |
| Offline | network offline, inside the real extension | clock, dock, widgets and search render |
| Second tab | two tabs, same profile | widgets seeded once |
| GitHub public events | live call to `api.github.com` | parsed |

## Features pass (palette, widget library, Focus, meetings, GitHub, icons)

Run on 2026-12-19 against Chrome 158 (`/opt/google/chrome/google-chrome`, fresh temporary profile, `--enable-unsafe-extension-debugging`, `Extensions.loadUnpacked`, driven over CDP). The user's own Chrome and profile were not used.

| Check | Result |
|---|---|
| `node --test tests/` | 79 tests, 79 pass, 0 fail |
| Real MV3 load, console and exception log on every run below | 0 errors |
| Palette: Alt+K opens, Esc closes, Tab cycles the filter, `12*7+6` shows 90, `base64 encode hello` offers the Base64 tool, `aria` finds the saved project link | pass |
| Widget library: lists 20 widget types with switches; adding Meetings and Projects creates them with no overlap | pass |
| Focus mode: enable in Settings → Modes, switcher shows Work, Chill, Focus; Focus hides the clock and shows the task timer; Exit Focus returns to Work; survives reload | pass |
| Meetings: widget countdown, join link, Local/Dhaka/Sydney/New York conversion, manage dialog | pass |
| GitHub widget with a real public user: 3,940 contributions, 62-day streak, recent commits, repo links in 4x2 and 4x4 | pass (public data only; signed-in sections need a token and were not exercised) |
| GitHub widget dragged four times in edit mode, then reload | position persisted (`layout:v1:work`), same coordinates after reload |
| Search provider prefix `/c hello` shows Claude at 1366x768, 1920x1080, 2560x1440, 3440x1440 | pass |
| Horizontal scroll or clipped dock, search, clock or widgets at those four sizes | none (`scrollWidth` equals `clientWidth`) |
| Dock name label above the search bar at 1280x720, 1366x768, 1440x900, 1920x1080 (hover over Notes) | label is 10 to 12 px clear of the search bar at all four |
| Initial render versus 118ac09 (7 loads each, median, 4 interleaved runs) | domContentLoaded 82 to 145 ms versus 86 to 142 ms, first paint 240 to 280 ms versus 184 to 280 ms; within run-to-run noise, no regression. The palette, widget library, toolbox, snippets, hours, projects and `css/features.css` are loaded only when used |

Screenshots were inspected during the run; copies are not stored in the repo.

## Not verified (needs you)

- GitHub pull requests and assigned issues (need your token), and Google Calendar import (needs your own OAuth client ID in the manifest).
- The date line over a *photo* depth wallpaper: the foreground cut-out now has a hole where the greeting and date sit; checked on the built-in Glen and Mist scenes, not on your own photo.

- GitHub **contribution graph** and **signed-in** counts: the graph page is only readable from the extension (host permission), and I have no token. The code path is covered by unit tests only.
- Gmail, Prime/Netflix/JioHotstar permission prompts, and permission denial dialogs: need a real, non-headless Chrome with a signed-in profile.
- 3D engine with a new photo (model download is ~27 MB, unchanged upstream code).
- Time-based mode switching across a real boundary (the schedule maths is unit-tested).
- Browser zoom itself (checked with equivalent viewport sizes).

## Manual check in Chrome (about 5 minutes)

1. `chrome://extensions` → Developer mode → **Load unpacked** → this folder. Details → confirm site access says "On specific sites" (GitHub only).
2. Open a new tab. Clock and dock appear at once. Press `/`, type `c hello`, check the service chip shows Claude; `Ctrl+Enter` copies and opens claude.ai.
3. Settings → Privacy & Permissions: Gmail/Netflix etc. show **Allow**. Allow Netflix, confirm Chrome asks only for netflix.com; revoke it.
4. Add the GitHub widget, enter a username, check "Public" badge and Refresh; optionally add a `read:user` token and check "Signed in".
5. Alt+M toggles minimal mode; Settings → Motion → Off disables magnification.
6. Settings → Backup → Export, open the JSON and search for `ghp_`: nothing.
7. Press ↻ on the extension card, open two tabs: both load.
