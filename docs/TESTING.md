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

## Not verified (needs you)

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
