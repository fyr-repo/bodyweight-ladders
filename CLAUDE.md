# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A static, installable web app (PWA) generated from one Markdown file, `BodyweightProgressionExercises.md`. Content edits go in that file. `build.mjs` turns it into `dist/`, and GitHub Actions (`.github/workflows/pages.yml`) deploys `dist/` to GitHub Pages on every push to `main`. The live site is https://fyr-repo.github.io/bodyweight-ladders/.

The project has **zero dependencies**: no `node_modules`, no bundler, no framework. `build.mjs` and `scripts/make-icons.mjs` use only Node built-ins, and the page's CSS and JS are inline in `template.html`. Keep it that way. Extend the hand-written parser instead of adding a Markdown library.

## Commands

Requires Node ≥ 22 (CI uses 24). `preview` also needs `python3`.

```sh
npm run build     # build dist/; prints section, table, ladder and link counts
npm run preview   # build, then serve dist/ at http://localhost:8000
npm run media     # build, then list every video/image link with its parsed ID and start time
npm run icons     # regenerate public/icons/* from scripts/make-icons.mjs (commit the output)
```

There are no tests or linter. To check a change:

1. Run `npm run build`. It throws if a `{{PLACEHOLDER}}` in a template is left unfilled, and its counts show whether tables were classified as expected.
2. Run `npm run preview` and look at the page in a browser.

Use the local server, not `dist/index.html` opened as a file: YouTube embeds and the service worker only work over `http(s)://`.

## Architecture

```
BodyweightProgressionExercises.md ┐
template.html                     ├─ build.mjs ─→ dist/index.html, dist/sw.js
sw.template.js                    ┘
public/ (manifest, icons) ── copied as-is ─→ dist/
```

### build.mjs (build time)

- **Parser:** a small Markdown parser that covers only what the guide uses:
  - headings
  - paragraphs (a single newline becomes `<br>`)
  - emphasis and inline code
  - links and images
  - nested lists
  - GFM tables
  - blockquotes, code fences and `---`
  - `<details>` boxes
- **Collapsible boxes:** `<details>`, `<summary>…</summary>` and `</details>` must each be on a line of their own. Any attributes on `<details>` (such as `open`) are dropped. The summary is rendered as an `h2` and gets a Contents entry.
- **Tables:** `renderTable` classifies each table by its header row as a ladder, an accessory table, or a table that turns into cards on phones. The rules for content editors are in the README section "How the Markdown becomes the page". Update that section whenever you change `renderTable`.
- **Links:** `classify()` turns YouTube and Vimeo links into `a.video-link` with `data-provider`, `data-id` and `data-start`, and direct image URLs into `a.image-link`.
- **Module shape:** it's a one-shot script with module-level state (`usedSlugs`, `ladderKeys`, `media`, `doc`, `ctx`), not an importable module.

### template.html (in the browser)

A single inline IIFE at the bottom runs the whole page:

- the Contents menu and the active-section highlight
- ladder progress
- the **My current** view
- the video and image popup
- the install button
- service-worker registration

The script has no data of its own. It reads the DOM that `build.mjs` produced.

**That DOM is the contract between the two files.** `build.mjs` emits these, and the script queries them by name:

- `table` attributes: `data-ladder`, `data-group`, `data-sub`, `data-anchor`
- `tr` attributes: `data-step`, `data-name`
- a `button.check` in each step row
- `td` classes `col-lvl`, `col-tier`, `col-main` and `col-field`, plus `data-label` and `.is-empty`

So:

- Renaming any of these names means changing both files.
- `stripNumber()` is duplicated in both files, and the two copies must match.
- The "Start with the warm-up" link in My current looks for the `##` heading whose text starts with "Warm-up".
- A small script in `<head>` reads `bwl-view` before first paint, so the page never flashes the wrong view.

### Saved progress (localStorage)

`bwl-progress-v1` stores `{ ladderKey: stepKey }`, where the step key is the last level marked done.

- **Ladder key:** the slug of the nearest `###` heading above the table (or the `##` heading if there is no `###`), with a leading `1. ` or `A. ` stripped.
- **Step key:** the slug of the row's main-column (Exercise) text.

What content edits do to saved progress:

- Renumbering sections is safe.
- Renaming a ladder's heading resets that ladder.
- Renaming the exercise someone last ticked resets that ladder for them.
- Inserting or reordering levels changes which levels count as done, because progress means "everything up to this step".

Changing the key name or the stored shape discards every user's progress, so bump the `-v1` suffix only on purpose. The other keys are `bwl-view` (`guide` or `current`) and `bwl-ios-hint-dismissed`.

### Service worker and updates

- **Versioning:** `sw.template.js` becomes `dist/sw.js`, with `{{VERSION}}` set to a hash of `build.mjs`, the Markdown, `template.html`, `sw.template.js` and the manifest. A new version makes installed apps download a fresh cache and delete the old one.
- **Caching:** the page is network-first, so edits show up online and the cached copy is used offline. Other same-origin files are cache-first, and only the files listed in `ASSETS` are stored for offline use. If you add a file to `public/` that must work offline, add it to `ASSETS`.
- **Icons:** icons are not part of the hash. If a commit changes only icons, `sw.js` stays the same and installed apps keep showing the old cached icons until some other change bumps the version.
