# Merging upstream BetterTab changes safely

This fork never installs upstream releases. To take changes you want:

```bash
git remote add upstream https://github.com/rahul-codes-insta/better-tab   # once
git fetch upstream
git log --oneline personal-premium..upstream/main        # what is new
git diff 1d36196 upstream/main --stat                    # 1d36196 = the commit this fork started from
git checkout -b merge-upstream personal-premium
git merge upstream/main                                  # or cherry-pick single commits
node --test tests/                                       # all tests must still pass
```

Where conflicts are likely: `js/app.js` (settings, defaults, `freshState`), `js/search.js` (engines moved to `js/search-core.js`), `js/widgets-more.js` (GitHub widget rewritten), `js/google-widget.js`, `manifest.json` (content scripts moved to `js/background.js` + `js/perms.js`), `styles.css` (all fork styling is in `premium.css`).

After merging, check:

1. `manifest.json` still has no `<all_urls>` and no static `content_scripts`. If upstream added a site, add it to `FEATURE_ORIGINS` in `js/perms.js` and `WATCH` in `js/background.js` (the test compares them).
2. New `fetch(` calls are listed in `docs/PRIVACY.md`.
3. Reload at `chrome://extensions`, open two tabs, and run the checks in `docs/TESTING.md`.

Never push to `rahul-codes-insta/better-tab`; keep your own remote private.
