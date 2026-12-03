# Bodyweight Progression Ladders

An installable web app built from [`BodyweightProgressionExercises.md`](BodyweightProgressionExercises.md).

Live site: https://fyr-repo.github.io/bodyweight-ladders/

## Edit the content

1. Edit `BodyweightProgressionExercises.md`. You can also edit it in the browser on GitHub: open the file, click the pencil, then **Commit changes**.
2. Push to `main`. GitHub Actions rebuilds and republishes the site in about a minute. Check progress in the **Actions** tab.

An installed app picks up the change the next time it opens with an internet connection.

### How the Markdown becomes the page

- **Tables with a `Tier` column** (`B`, `I`, `A`, `E` or `All`) are *ladders*. They get colored badges, a tick box on each level and a progress bar. Progress is saved in the browser's local storage and keyed by the heading above the table (the number is ignored) plus the exercise name. If you rename a heading or exercise, that ladder's saved progress resets. Rows with `—` as the level (like *Tibialis raises*) are extras, not levels.
- **Tables whose first column is `Accessory`** are optional extras for that muscle group. They're shown with a dashed border and an *Accessory* tag, and aren't tracked.
- **Tables with 4 or more columns, or 3 with an `Exercise` column,** turn into cards on phones. The `Exercise` (or `Pattern`, `Area`, `Skill`, `Session`) column becomes the card title.
- **A collapsible box:** wrap a section in `<details>`, `<summary>Title</summary>`, …, `</details>`. The summary becomes the box's heading and a Contents entry.
- **Contents** lists every `##` heading and each box's summary: in the sidebar on wide screens, and in the **Contents** menu in the top bar on every screen size.
- **My current** (top bar) shows one card per ladder with its current level. It's built automatically from the ladders.
- **YouTube and Vimeo links** open in a popup player. A start time in the link, like `?t=1m15s` or `#t=26s`, is kept. Direct image links (`.jpg`, `.png`) open in the same popup.
- **A line break inside a paragraph** is kept as a line break.

## Preview locally

```sh
npm run preview          # builds, then serves dist/ at http://localhost:8000
npm run media            # builds and lists every video/image link with its parsed ID and start time
```

Use the local server, not the `dist/index.html` file opened directly. YouTube embeds and offline mode only work over `http(s)://`.

## Install on a phone

- **Android (Chrome):** open the site and tap **Install app** in the top bar (or ⋮ → *Install app*).
- **iPhone/iPad (Safari):** open the site, tap **Share**, then **Add to Home Screen**.

## Files

| File | What it is |
|---|---|
| `BodyweightProgressionExercises.md` | The content. This is the only file you need to edit. |
| `build.mjs` | Turns the Markdown into `dist/`. Uses only Node's built-in modules. |
| `template.html` | Page layout, styles and scripts (contents menu, video popup, install button). |
| `sw.template.js` | Service worker for offline use. Its cache version changes with each build. |
| `public/` | Manifest and icons, copied into `dist/` as-is. |
| `scripts/make-icons.mjs` | Redraws the icons in `public/icons/` (`npm run icons`). |
| `.github/workflows/pages.yml` | Builds and deploys to GitHub Pages on every push to `main`. |
