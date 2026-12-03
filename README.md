# Bodyweight Progression Ladders

An installable web app built from [`BodyweightProgressionExercises.md`](BodyweightProgressionExercises.md).

Live site: https://fyr-repo.github.io/bodyweight-ladders/

## Edit the content

1. Edit `BodyweightProgressionExercises.md`. You can also edit it in the browser on GitHub: open the file, click the pencil, then **Commit changes**.
2. Push to `main`. GitHub Actions rebuilds and republishes the site in about a minute. Check progress in the **Actions** tab.

An installed app picks up the change the next time it opens with an internet connection.

### How the Markdown becomes the page

- **Tables with a `Tier` column** (`B`, `I`, `A`, `E` or `All`) get colored badges and respond to the tier filter.
- **Tables with 4 or more columns** turn into cards on phones. The `Exercise` (or `Pattern`, `Area`, `Skill`) column becomes the card title.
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
| `template.html` | Page layout, styles and scripts (filter, video popup, install button). |
| `sw.template.js` | Service worker for offline use. Its cache version changes with each build. |
| `public/` | Manifest and icons, copied into `dist/` as-is. |
| `scripts/make-icons.mjs` | Redraws the icons in `public/icons/` (`npm run icons`). |
| `.github/workflows/pages.yml` | Builds and deploys to GitHub Pages on every push to `main`. |
