# Privacy and permissions review

Reviewed against upstream `1d36196` (BetterTab 1.0.1).

## What changed in the manifest

| | Upstream | This fork |
|---|---|---|
| Install-time host access | `<all_urls>` | `github.com`, `api.github.com` only |
| Streaming sites (Prime Video, Netflix, JioHotstar) | declared `content_scripts`, so access at install | no static content scripts; registered by the service worker only after you allow each site |
| `identity`, `geolocation`, `declarativeNetRequestWithHostAccess` | required | optional, requested when the feature is used |
| `scripting` | not present | required, only to register those optional scripts |
| Other sites (icon and name lookup, Gmail feed) | covered by `<all_urls>` | `optional_host_permissions` (`https://*/*`, `http://*/*`), requested from Settings → Privacy |
| CSP | `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'` | adds `object-src 'none'; base-uri 'none'; frame-ancestors 'none'` |
| Remote code | none | none |

Kept as required: `storage`, `unlimitedStorage` (wallpapers and depth results are large), `favicon` (the browser's local favicon cache, no network).

`github.com` stays required because the public contribution graph is a page without CORS headers. Everything else the widgets call (`api.github.com`, Open-Meteo) allows cross-origin reads from an extension page.

## Every external endpoint

| Feature | Endpoint | Sends | Default |
|---|---|---|---|
| Weather | `api.open-meteo.com`, `geocoding-api.open-meteo.com` | coordinates or the city you typed | off |
| GitHub widget | `github.com/users/<name>/contributions`, `api.github.com/users/<name>/events/public` | the username you entered | only after you add the widget and a username |
| GitHub signed-in counts | `api.github.com/graphql` | your token, in an `Authorization` header | off |
| Update notice | `api.github.com/repos/rahul-codes-insta/better-tab/releases/latest` | nothing about you | **off** |
| Icon lookup online | the site you add, `itunes.apple.com`, `www.google.com/s2/favicons`, `cdn.brandfetch.io` (only with your own client ID) | the site address or app name | **off** (bundled icons, the browser's own favicon, or a letter tile) |
| Gmail accounts widget | `mail.google.com/mail/u/N/feed/atom` | your Google cookies, to Google only | off until you press Refresh and allow it |
| Search | the provider you pick | the text you typed, when you press Enter | on, by your action |
| Depth model download | Hugging Face model URL in `js/wallstore.js` | nothing | you press Download; optional |
| GitLab / Jira / Pinterest widgets | the hosts you configure | your token to that host | not added by default |

There is no analytics, telemetry or crash reporting, and nothing about browsing, notes, credentials or wallpapers leaves the computer.

## Credentials

- GitHub token: stored under `ghauth:token` in `chrome.storage.local`. Backups drop `ghauth:`, `pinterest:`, `gitlab:`, `jira:`, `gacc:` and `upd:` keys. It is sent only to `api.github.com`, never put in a URL, rendered, or logged (`scrub()` removes token-shaped text from messages).
- Storage is browser local storage on this computer. It is not a vault: do not keep passwords in notes.
- Asked-for scopes: none for public data; a classic `read:user` token only if you want signed-in counts. The setup dialog says so before you paste anything.

## Search and AI sites

Claude and ChatGPT get `?q=` links. Neither is documented for the websites, so they can change; both also offer Ctrl/⌘+Enter, which copies your text and opens the site's home page for you to paste. Perplexity, Google and GitHub use ordinary documented search URLs. BetterTab never submits a prompt, reads a conversation, or injects a script into those sites, and does not use any consumer subscription as an API.

## Permissions that cannot be narrower

- `optional_host_permissions` has to be broad (`https://*/*`) because "icons for any link" and "any GitLab/Jira host" cannot be listed ahead of time. Nothing is granted until you allow it.
- `unlimitedStorage` is for large wallpaper and depth data.

## Updates

This fork never replaces its own files: `updateCheck` is off, and "Update now" needs a separate `updateInPlace` switch (off, and `runUpdate` refuses without it). See `docs/UPSTREAM-MERGE.md`.
