# BetterTab Personal Edition

A private, dark and cinematic fork of [BetterTab](https://github.com/rahul-codes-insta/better-tab) (MIT, see `LICENSE`) for daily developer use. Branch: `personal-premium`. Plain HTML, CSS and JavaScript; no build step, no backend, no telemetry.

![Work mode](docs/screenshots/after-work-1440.png)
![Chill mode](docs/screenshots/after-chill-1440.png)

## What this fork adds

- **Design system**: tokens in `premium.css` (graphite and midnight surfaces, restrained glass, one muted accent taken from the wallpaper).
- **Clock**: Inter, Oswald or Mono; weight, size, opacity, optional seconds, time-of-day greeting with your name, date and greeting switchable separately. The clock still sits behind the scenery.
- **Dock**: macOS-style magnification (transform only), auto-hide, bundled local icons for the default apps (Claude, ChatGPT, GitHub, Gmail, Drive, Figma, Slack, LinkedIn, YouTube, Calendar), drag to reorder, keyboard navigation, right-click menu.
- **Search**: `/g` Google, `/c` Claude, `/ai` ChatGPT, `/gh` GitHub, `/p` Perplexity; URL detection; Alt+↑/↓ switches service; Ctrl+Enter copies the text and opens the AI site for you to paste. Nothing is auto-submitted.
- **Widgets**: world clocks (Dhaka, Sydney, New York via IANA zones), to-do, Pomodoro, notes, calendar, weather and a rewritten GitHub widget (public graph, recent activity, repo shortcuts, optional signed-in counts, caching and rate-limit handling).
- **Work and Chill** start as separate environments (wallpaper, dock, widgets, motion, clock). Optional schedule: Work on weekdays 09:00–18:00 (off by default; manual switches win).
- **Wallpapers**: six original dark scenes plus the upstream four, optional rotation, dim/saturation/contrast, optional pointer parallax. Your own photos and the on-device 3D engine work as before.
- **Motion**: Off, Subtle (default) or Enhanced; always off under `prefers-reduced-motion`.
- **Privacy**: no install-time access to all sites; optional permissions asked one at a time; upstream auto-update off. See `docs/PRIVACY.md`.
- Minimal mode (Alt+M), per-section reset buttons, Backup excludes tokens.
- **Command palette** (Alt+K, configurable in Settings): apps, saved project links, snippets, commands, developer tools, a calculator and web search with a provider prefix. Loaded only when first opened.
- **Widget library** (Layout → Widget library): enable or disable any widget per mode, including the new Projects, Work hours, Snippets and prompts, Developer toolbox, Meetings and Focus task widgets. New widgets are off until you add them and their code loads only then.
- **Focus mode** (off by default; Settings → Modes): a quiet wallpaper, work shortcuts, one task and a timer, with its own layout and an Exit button.
- **Meetings** (Calendar → Meetings or the Meetings widget): manual meetings converted to Local, Dhaka, Sydney and New York with `Intl`, a countdown and join links. Google Calendar is an opt-in that needs your own OAuth client ID.
- **GitHub widget**: responsive in 4x2 and 4x4, with optional recent commits, open pull requests, assigned issues (signed in only), favourite repositories and streaks from the real graph.
- **Brand-colour dock icons** on one consistent tile; dock name labels always draw above the search bar.
- Details: `docs/FEATURES.md`, `docs/LAYOUT.md`, `docs/FEATURE-MODULES.md`, `docs/TESTING.md`.

## Install and reload

1. `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → choose this folder (the one containing `manifest.json`).
2. After editing files, press **↻** on the extension card, then open a new tab.
3. To switch back to upstream, remove this extension and load an upstream release.

Docs: `docs/PRIVACY.md`, `docs/PERFORMANCE.md`, `docs/TESTING.md`, `docs/UPSTREAM-MERGE.md`. Tests: `node --test tests/`.

Credits: BetterTab by Rahul (MIT). App glyphs from Simple Icons (CC0); logos belong to their owners. Built-in new wallpapers are original and generated.

---

# Original BetterTab README

<p align="center"><img src="assets/logo.png" width="112" height="112" alt="BetterTab logo"></p>

<h1 align="center">BetterTab</h1>

<p align="center"><b>A new tab that feels like a quiet place, not another to-do list.</b></p>

<p align="center">
  <a href="https://github.com/rahul-codes-insta/better-tab/releases/latest"><img src="https://img.shields.io/github/v/release/rahul-codes-insta/better-tab?label=release&color=7a86ff" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white" alt="Chrome Manifest V3">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/PRs-welcome-ff7aa8" alt="Pull requests welcome">
</p>

<p align="center"><img src="assets/screenshot.jpg" width="820" alt="BetterTab: a large clock sitting behind rolling hills at dusk, with a search bar and a small dock of apps below"></p>

<p align="center">
  <a href="https://github.com/rahul-codes-insta/better-tab/releases/latest/download/BetterTab.zip"><img src="https://img.shields.io/badge/Download-BetterTab-7a86ff?style=for-the-badge&logo=googlechrome&logoColor=white" height="44" alt="Download BetterTab"></a>
</p>

<p align="center"><b>Set up in about a minute:</b></p>

<p align="center">
  1. Unzip the download and keep the <code>BetterTab</code> folder somewhere it can stay<br>
  2. Open <code>chrome://extensions</code> and turn on <b>Developer mode</b> (top right)<br>
  3. Click <b>Load unpacked</b> and choose the <code>BetterTab</code> folder that has <code>manifest.json</code> directly inside it<br>
  4. Open a new tab and choose <b>Keep it</b> if Chrome asks
</p>

<p align="center"><sub>Full steps, other browsers and updating: <a href="#install-in-chrome">Install in Chrome</a> · "Manifest file is missing"? See <a href="#troubleshooting">Troubleshooting</a></sub></p>

---

## Why BetterTab

You open a new tab dozens of times a day. Most of the time it's for a split second, on the way to somewhere else. But that split second sets the mood. A wall of tiles, news headlines and notification counts makes you feel busy before you've even started. A blank white page feels like nothing at all.

BetterTab tries to make that moment feel calm. It's built like the home screen of a good TV: a beautiful picture, a big clock tucked *behind* the landscape so it feels part of the scene, and only the few things you actually reach for, waiting quietly at the bottom. Nothing blinks, nothing asks for your attention, nothing tries to sell you anything.

A few ideas guide every decision:

- **Calm first.** The page should feel like looking out of a window, not at a dashboard. Everything that isn't the picture and the time stays small, soft and out of the way until you need it.
- **Yours, not ours.** Your apps, your wallpapers, your layout. Chill and Work modes let the same browser feel different at 11 pm on a Sunday and 10 am on a Monday.
- **Private by default.** There's no account, no server and no tracking. Your settings, notes and watch history live in your browser and never leave it. Even the 3D wallpaper engine runs entirely on your own computer.
- **Fast and light.** It's plain HTML, CSS and JavaScript with no framework and no build step, so a new tab opens instantly.

## Features

**The home screen**
- A large clock that sits behind hills, trees and mountains, with a date above it
- Four built-in wallpapers (Dusk, Glen, Mist and Mountains), each with its own clock position and fade
- Clock colours picked from your wallpaper, plus Default, Dark and a colour picker of your own
- Clock size, weight, fade and position, wallpaper blur, small clock in the top bar, 12/24-hour time
- Text turns dark automatically on light wallpapers so it stays readable
- Night mode that dims everything for late evenings

**3D Wallpaper Engine**
- Turn any photo into a wallpaper with the clock behind the subject
- Uses an on-device depth model (an optional ~27 MB download); your photo never leaves your computer
- Fine-tune the depth, edge softness and clock height, or paint the cut-out by hand

**Apps and search**
- A dock of your own apps: paste a link and the name and icon are found for you
- Bar or Drawer style, drag to reorder, keyboard navigation
- One search box for your apps and the web, with Google, Claude, ChatGPT, Perplexity and more
- Start typing anywhere on the page to search

**Modes**
- Chill and Work (and more), each with its own apps, wallpaper and clock
- Optional fully separate setups per mode

**Widgets**
- To-do, Notes, Sticky note, Pomodoro, World clock, Weather, Calendar, Events, App folder
- Gmail accounts: every Gmail account signed in on your browser, one click to each inbox
- App folders that grow with your apps, or stay a compact square with the rest one click away
- GitHub contributions, GitLab, Jira and Pinterest
- Snap to a grid or move freely; several sizes; each has its own small settings menu

**Notes**
- A built-in notes app that opens over the page, with starred notes pinned to the top

**Keep watching**
- Pick up where you left off on Prime Video, Netflix and JioHotstar
- Only what you watch in this browser, saved only on this computer

## Install in Chrome

BetterTab isn't on the Chrome Web Store yet, so you load it yourself. It takes about a minute.

1. **Download it.** Click **[Download BetterTab](https://github.com/rahul-codes-insta/better-tab/releases/latest/download/BetterTab.zip)**, or get `BetterTab.zip` from the [latest release](https://github.com/rahul-codes-insta/better-tab/releases/latest).
2. **Unzip it** somewhere it can stay, for example your Documents folder. You get a folder called `BetterTab`. Chrome loads the extension from this folder, so don't delete or move it afterwards.
3. **Open the extensions page.** Type `chrome://extensions` in the address bar and press Enter.
4. **Turn on Developer mode** with the switch in the top-right corner.
5. **Click "Load unpacked"** (top left) and choose the folder that has **`manifest.json` directly inside it** (next to the `assets`, `js` and `vendor` folders).
   - Unzipping can make a folder inside a folder, like `BetterTab\BetterTab`. Open them until you see `manifest.json`, and choose **that** folder.
   - Don't choose a folder *inside* it, like `js` or `assets`. Don't choose the outer folder either if `manifest.json` isn't directly in it.
6. **Open a new tab.** If Chrome asks whether to keep the changed new tab page, choose **Keep it**.

That's it. The BetterTab icon now appears in your extensions list.

> **Works in other Chromium browsers too.** Edge (`edge://extensions`), Brave (`brave://extensions`), Arc, Opera and Vivaldi all support "Load unpacked" in the same way.

### Troubleshooting

**"Manifest file is missing or unreadable"** means the folder you chose doesn't have `manifest.json` directly inside it. Look at the path in the error:

- It ends in `\js`, `\assets` or `\vendor` (or `/js`…): you went one folder too deep. Choose the folder **above** it.
- It ends in `BetterTab` but that folder only contains another `BetterTab` folder: choose the **inner** `BetterTab`.

Then click **Load unpacked** again and pick the folder where you can see `manifest.json`. The download location doesn't matter (Downloads, Documents, a download manager's folder), as long as you don't move or delete the folder afterwards.

**BetterTab disappeared, or shows an error after a while:** the folder was moved, renamed or deleted (some download managers clean up their folders). Unzip BetterTab somewhere it can stay, such as Documents, and load it again.

### Updating

BetterTab tells you when a new release is out: a small notice appears in the corner of the new tab.

**One click:** press **Update now**. The first time, your browser asks you to pick your `BetterTab` folder and allow BetterTab to edit it (it remembers the folder after that). BetterTab then downloads the release from GitHub, puts the new files in that folder and restarts itself. You can also start it from **Settings → About → Update now**.

**By hand:** download the new release, unzip it over the old folder, then press the **↻ reload** button on BetterTab's card in `chrome://extensions`.

Either way your settings, notes and wallpapers are kept, because they live in the browser, not in the folder.

If you cloned the repository instead, just `git pull` and press reload.

### Uninstalling

Click **Remove** on BetterTab's card in `chrome://extensions`. This also deletes everything BetterTab saved in your browser. If you want to keep your apps, modes and settings, use **Settings → Backup → Export** first (wallpapers you made aren't included in the backup).

## Getting started

- **Add an app:** press **+** in the dock and paste a link. The name and icon fill in by themselves.
- **Edit an app:** right-click it to rename, change its icon, move it to another mode or remove it. Drag to reorder.
- **Switch modes:** use the Chill / Work pills in the top-left corner.
- **Add a widget:** press **+**, open the Widgets tab and pick one. Right-click a widget, or use its gear, for its settings.
- **Change the wallpaper:** open **Settings → Wallpaper**.
- **Change the clock:** open **Settings → Clock** for its position, size and 12/24-hour time. Turn on **Advanced settings** for colour, fade, weight and more.
- **Make your own 3D wallpaper:** **Settings → Wallpaper → 3D Wallpaper Engine → Download**, then **Open**.

### Keyboard shortcuts

| Key | What it does |
| --- | --- |
| `/` or just start typing | Search |
| `Enter` | Open the top match |
| `Shift` + `Enter` | Search the web |
| `←` `→` | Move between apps in the dock |
| `↑` | Open the app drawer (Drawer style) |
| `Esc` | Close the drawer, a menu or Notes |
| `⌘/Ctrl` + `N` | New note (in Notes) |
| `⌘/Ctrl` + `D` | Star the note (in Notes) |

## Privacy

BetterTab has no backend. It doesn't collect analytics, doesn't use cookies and doesn't send your data anywhere.

- **Settings, apps, notes, widgets and wallpapers** are stored in your browser (`chrome.storage` and IndexedDB).
- **Keep watching** reads only the title, episode, poster and progress from the video player on Prime Video, Netflix and JioHotstar, and saves them on this computer. Turning it off deletes what was saved.
- **Gmail accounts** reads Gmail's own inbox feed (`mail.google.com/mail/u/0/feed/atom`, `/u/1`, …) with your browser's existing Gmail sign-in, to learn which email is at each number. Nothing else is used, and the list is kept on this computer and left out of backups.
- **Update check:** once a day BetterTab asks GitHub (`api.github.com`) for the latest release, to tell you when a new version is out. It sends nothing about you, and you can turn it off in **Settings → About**.
- **Network requests** are made only for what you use: app icons (from the sites themselves, the App Store, or Brandfetch if you add a key), weather from [Open-Meteo](https://open-meteo.com/), the depth model from Hugging Face when you choose to download it, and the services you connect in widgets (Google Calendar, GitHub, GitLab, Jira, Pinterest). Tokens for those stay on this computer and are left out of backups.

### Why it asks for these permissions

| Permission | Why |
| --- | --- |
| `storage`, `unlimitedStorage` | Save your settings, notes and wallpapers locally |
| `favicon` | Show site icons for your apps |
| `geolocation` | Local weather, only if you allow it (you can type a city instead) |
| `identity` | Sign in to Pinterest for the Pinterest widget |
| Access to all sites | Find app icons from any site you add, and read watch progress on streaming sites |

## Project structure

```
better-tab/
├── manifest.json        Chrome extension manifest (MV3)
├── newtab.html          The new tab page
├── styles.css           All styles for the new tab
├── engine.html/.css     The 3D Wallpaper Engine page
├── js/
│   ├── app.js           Boot, settings, dock, wallpapers, clock, modes
│   ├── widgets*.js      The widget layer and every widget type
│   ├── notes.js         The Notes app
│   ├── search.js        Search bar and engines
│   ├── engine.js        3D Wallpaper Engine (depth model + cut-out)
│   ├── palette.js       Clock colours picked from a picture
│   ├── watch-*.js       Keep watching content scripts
│   └── ...              Storage, weather, motion, dialogs and helpers
├── assets/              Icons, fonts and built-in wallpapers
└── vendor/ort/          ONNX Runtime Web (runs the depth model)
```

There's no build step. Edit a file, press **↻ reload** on the extension card, and open a new tab.

## Contributing

BetterTab is open source, and contributions of every size are welcome: a bug report, a typo fix, a new widget, a wallpaper, or a whole new idea.

1. **Fork** this repository and clone your fork.
2. **Load it in Chrome** with *Load unpacked* (see [Install](#install-in-chrome)).
3. **Create a branch:** `git checkout -b my-change`
4. **Make your change**, then reload the extension and check it in a new tab.
5. **Open a pull request** describing what you changed and why. Screenshots or a short clip help a lot for anything visual.

A few things that keep the project feeling like itself:

- **Keep it calm.** New things should be quiet by default and stay out of the way until needed.
- **Keep it private.** No tracking, no accounts, no sending data to servers unless the user connects a service themselves.
- **Keep it light.** Plain JavaScript modules, no frameworks, no build tools.
- **Respect reduced motion.** Animations should be skipped when the system asks for less motion.

Not sure where to start? Open an [issue](https://github.com/rahul-codes-insta/better-tab/issues) to report a bug, suggest a feature, or ask a question.

## Roadmap

- Publish on the Chrome Web Store
- More built-in wallpapers
- Firefox support
- Sync settings across your computers (optional)

Have an idea? [Open an issue](https://github.com/rahul-codes-insta/better-tab/issues/new).

## Acknowledgements

- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT) runs the depth model in the browser
- [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) (Apache-2.0) powers the 3D Wallpaper Engine
- [Open-Meteo](https://open-meteo.com/) for free weather data
- [Oswald](https://fonts.google.com/specimen/Oswald) and [Inter](https://rsms.me/inter/) fonts (SIL Open Font License)

## License

BetterTab is released under the [MIT License](LICENSE). You're free to use, change and share it.

<p align="center">Made with care by <a href="https://github.com/rahul-codes-insta">Rahul</a>. If BetterTab makes your new tab a little nicer, a ⭐ on GitHub means a lot.</p>
