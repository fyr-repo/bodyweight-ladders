// Builds dist/ from BodyweightProgressionExercises.md. No dependencies.
//
//   node build.mjs               build the site into dist/
//   node build.mjs --list-media  also print every video/image link the popup will handle
//
// The Markdown parser covers what the guide uses (and the usual extras): headings,
// paragraphs, bold/italic/strikethrough, inline code, links, images, nested lists,
// GFM tables, blockquotes, fenced code and horizontal rules.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(ROOT, 'BodyweightProgressionExercises.md');
const TEMPLATE = join(ROOT, 'template.html');
const SW_TEMPLATE = join(ROOT, 'sw.template.js');
const PUBLIC = join(ROOT, 'public');
const OUT = join(ROOT, 'dist');

const TIERS = { b: 'Beginner', i: 'Intermediate', a: 'Advanced', e: 'Elite' };
const MAIN_COLUMNS = ['exercise', 'pattern', 'area', 'skill', 'session'];

// ---------------------------------------------------------------- helpers

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s) => esc(s).replace(/"/g, '&quot;');
const plain = (html) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const slugBase = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/[\s-]+/g, '-') || 'section';
const stripNumber = (text) => text.replace(/^(\d+|[A-Z])\.\s+/, '');
const isEmptyValue = (v) => !v || v === '—' || v === '-';

const usedSlugs = new Map();
function slugify(text) {
  const base = slugBase(text);
  const n = usedSlugs.get(base) || 0;
  usedSlugs.set(base, n + 1);
  return n ? `${base}-${n}` : base;
}

// ---------------------------------------------------------------- links & media

// "42s", "3m56s", "1h2m", "50" -> seconds
function parseTime(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
}

function classify(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return { kind: 'link' };
  }
  const host = u.hostname.replace(/^(www|m)\./, '');
  const hashParams = new URLSearchParams(u.hash.slice(1));
  const time = () => parseTime(u.searchParams.get('t') || u.searchParams.get('start') || hashParams.get('t'));

  let id = null;
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else id = (/^\/(?:embed|shorts|live)\/([\w-]{11})/.exec(u.pathname) || [])[1];
  } else if (host === 'youtu.be') {
    id = u.pathname.slice(1).split('/')[0];
  }
  if (id && /^[\w-]{11}$/.test(id)) return { kind: 'video', provider: 'youtube', id, start: time() };

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const vid = (/^\/(?:video\/)?(\d+)/.exec(u.pathname) || [])[1];
    if (vid) return { kind: 'video', provider: 'vimeo', id: vid, start: time() };
  }

  if (/\.(?:jpe?g|png|gif|webp|avif)$/i.test(u.pathname)) return { kind: 'image' };
  return { kind: 'link' };
}

const media = [];
function link(url, textHtml) {
  const href = attr(url);
  const external = /^https?:/i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : '';
  const m = classify(url);
  media.push({ ...m, url, text: plain(textHtml) });
  if (m.kind === 'video') {
    const start = m.start ? ` data-start="${m.start}"` : '';
    return `<a href="${href}" class="video-link" data-provider="${m.provider}" data-id="${attr(m.id)}"${start}${external}>${textHtml}</a>`;
  }
  if (m.kind === 'image') return `<a href="${href}" class="image-link"${external}>${textHtml}</a>`;
  return `<a href="${href}"${external}>${textHtml}</a>`;
}

// ---------------------------------------------------------------- inline Markdown

function inline(src) {
  const slots = [];
  const keep = (html) => `\u0000${slots.push(html) - 1}\u0000`;
  const LINK = /\[((?:[^\[\]]|\[[^\]]*\])+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;

  src = src.replace(/\\([\\`*_{}\[\]()#+\-.!|<>~])/g, (_, c) => keep(esc(c)));
  src = src.replace(/`([^`]+)`/g, (_, code) => keep(`<code>${esc(code)}</code>`));
  src = src.replace(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (_, alt, url) =>
    keep(`<img src="${attr(url)}" alt="${attr(alt)}" loading="lazy">`),
  );
  src = src.replace(LINK, (_, text, url) => keep(link(url, inline(text))));
  src = src.replace(/<(https?:\/\/[^>\s]+)>/g, (_, url) => keep(link(url, esc(url))));

  src = esc(src)
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
    .replace(/(^|[^\w*])\*(?=\S)([\s\S]*?\S)\*(?![\w*])/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_(?=\S)([\s\S]*?\S)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');

  return src.replace(/\u0000(\d+)\u0000/g, (_, i) => slots[+i]);
}

// ---------------------------------------------------------------- tables

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let k = 0; k < s.length; k++) {
    if (s[k] === '\\' && s[k + 1] === '|') {
      cur += '\\|';
      k++;
    } else if (s[k] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else cur += s[k];
  }
  cells.push(cur.trim());
  return cells;
}

// A table is a *ladder* (progress can be tracked) when it has a Tier column.
// A table whose first column is "Accessory" lists optional extras for that muscle group.
const ladderKeys = new Set();
let ladderCount = 0;

function renderTable(headerLine, separatorLine, rowLines, ctx) {
  const headers = splitRow(headerLine).map(inline);
  const labels = headers.map(plain);
  const aligns = splitRow(separatorLine).map((c) =>
    /^:-+:$/.test(c) ? 'center' : /^-+:$/.test(c) ? 'right' : /^:-+$/.test(c) ? 'left' : '',
  );
  const lower = labels.map((l) => l.toLowerCase());
  const lvlCol = lower.findIndex((l) => l === 'lvl' || l === 'level');
  const tierCol = lower.indexOf('tier');
  const accCol = lower.indexOf('accessory');
  const mainCol = lower.findIndex((l) => MAIN_COLUMNS.includes(l));
  const ladder = tierCol >= 0 && accCol < 0;
  const cards = labels.length >= 4 || (mainCol >= 0 && labels.length >= 3);

  const role = (k) =>
    k === lvlCol ? 'col-lvl'
    : k === tierCol ? 'col-tier'
    : k === accCol ? 'col-acc'
    : k === mainCol ? 'col-main'
    : 'col-field';
  const align = (k) => (aligns[k] ? ` style="text-align:${aligns[k]}"` : '');

  let tableAttrs = '';
  if (ladder) {
    const heading = ctx.h3 || ctx.h2 || 'ladder';
    let key = slugBase(stripNumber(heading));
    while (ladderKeys.has(key)) key += '-2';
    ladderKeys.add(key);
    ladderCount++;
    tableAttrs =
      ` data-ladder="${key}" data-group="${attr(ctx.h2)}"` +
      (ctx.h3 ? ` data-sub="${attr(ctx.h3)}"` : '') +
      ` data-anchor="${ctx.h3Id || ctx.h2Id}"`;
  }

  const tableClass = ['tbl', cards && 'tbl-cards', ladder && 'tbl-ladder', accCol >= 0 && 'tbl-accessory']
    .filter(Boolean)
    .join(' ');
  let html = `<div class="table-wrap${cards ? ' cards-wrap' : ''}"><table class="${tableClass}"${tableAttrs}><thead><tr>`;
  if (ladder) html += '<th scope="col" class="col-check"><span class="sr-only">Done</span></th>';
  html += headers.map((h, k) => `<th scope="col" class="${role(k)}"${align(k)}>${h}</th>`).join('');
  html += '</tr></thead><tbody>';

  const stepKeys = new Set();
  rowLines.forEach((line, index) => {
    const cells = splitRow(line);
    const raw = (k) => (cells[k] ?? '').trim();
    const t = tierCol >= 0 ? raw(tierCol).toLowerCase() : '';
    const tier = TIERS[t] ? t : t === 'all' ? 'all' : '';
    const name = mainCol >= 0 ? plain(inline(raw(mainCol))) : '';
    // A step is a numbered level of the ladder; rows like "— | All | Tibialis raises" are extras.
    const isStep = ladder && TIERS[tier] && !(lvlCol >= 0 && isEmptyValue(raw(lvlCol)));

    let rowAttrs = tier ? ` data-tier="${tier}"` : '';
    if (name) rowAttrs += ` data-name="${attr(name)}"`;
    if (isStep) {
      let key = name ? slugBase(name) : `level-${index + 1}`;
      while (stepKeys.has(key)) key += '-2';
      stepKeys.add(key);
      rowAttrs += ` data-step="${key}"`;
    }
    html += `<tr${rowAttrs}>`;
    if (ladder) {
      html += isStep
        ? '<td class="col-check"><button type="button" class="check" aria-pressed="false"><span class="sr-only"></span></button></td>'
        : '<td class="col-check is-blank"></td>';
    }
    labels.forEach((label, k) => {
      const value = raw(k);
      let content;
      if (k === tierCol && TIERS[tier]) {
        content = `<span class="tier tier-${tier}" title="${TIERS[tier]}"><span aria-hidden="true">${tier.toUpperCase()}</span><span class="sr-only">${TIERS[tier]}</span></span>`;
      } else if (k === tierCol && tier === 'all') {
        content = '<span class="tier tier-all">All</span>';
      } else if (k === accCol) {
        content = `<span class="acc-tag">${inline(value)}</span>`;
      } else {
        content = inline(value);
        if (k === mainCol && isStep) content += ' <span class="current-pill">Current</span>';
        // One wrapper per value, so the phone card layout (label | value grid) keeps "video · guide" together.
        if (role(k) === 'col-field') content = `<span class="v">${content}</span>`;
      }
      const empty = isEmptyValue(value);
      html += `<td class="${role(k)}${empty ? ' is-empty' : ''}" data-label="${attr(label)}"${align(k)}>${content}</td>`;
    });
    html += '</tr>';
  });
  return `${html}</tbody></table></div>`;
}

// ---------------------------------------------------------------- lists

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

function renderList(lines) {
  const root = { indent: -1, children: [] };
  const stack = [root];
  for (const line of lines) {
    const m = LIST_ITEM.exec(line);
    if (m) {
      const indent = m[1].length;
      while (stack.length > 1 && indent <= stack.at(-1).indent) stack.pop();
      const item = { indent, ordered: /\d/.test(m[2]), start: parseInt(m[2], 10), text: m[3], children: [] };
      stack.at(-1).children.push(item);
      stack.push(item);
    } else if (stack.length > 1) {
      stack.at(-1).text += `\n${line.trim()}`;
    }
  }
  const render = (items) => {
    const ordered = items[0].ordered;
    const start = ordered && items[0].start !== 1 ? ` start="${items[0].start}"` : '';
    const body = items
      .map((it) => {
        const text = it.text.split('\n').map(inline).join('<br>');
        return `<li>${text}${it.children.length ? render(it.children) : ''}</li>`;
      })
      .join('');
    return ordered ? `<ol${start}>${body}</ol>` : `<ul>${body}</ul>`;
  };
  return root.children.length ? render(root.children) : '';
}

// ---------------------------------------------------------------- blocks

const isBlank = (l) => !l.trim();
const isFence = (l) => /^ {0,3}(```|~~~)/.test(l);
const isHeading = (l) => /^ {0,3}#{1,6}(\s|$)/.test(l);
const isHr = (l) => /^ {0,3}([-*_])( *\1){2,} *$/.test(l);
const isQuote = (l) => /^ {0,3}>/.test(l);
const isList = (l) => LIST_ITEM.test(l);
const isTableSep = (l) => l !== undefined && l.includes('-') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(l);
const isTableStart = (l, next) => l.includes('|') && isTableSep(next);
// Collapsible boxes, written the GitHub way: <details> / <summary>Title</summary> / … / </details>
const isHtmlBlock = (l) => /^ {0,3}<\/?(details|summary)\b/i.test(l);
const startsBlock = (l, next) =>
  isFence(l) || isHeading(l) || isHr(l) || isQuote(l) || isList(l) || isTableStart(l, next) || isHtmlBlock(l);

const doc = { title: '', description: '', toc: [] };
// The headings a table sits under (used to name ladders).
const ctx = { h2: '', h2Id: '', h3: '', h3Id: '' };

function h2Html(text, html, id, anchor = true) {
  doc.toc.push({ id, text });
  ctx.h2 = text;
  ctx.h2Id = id;
  ctx.h3 = '';
  ctx.h3Id = '';
  const link = anchor ? `<a class="anchor" href="#${id}" aria-label="Link to this section">#</a>` : '';
  return `<h2 id="${id}" data-title="${attr(text)}">${html}${link}</h2>`;
}

function parseBlocks(md) {
  const lines = md.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (isBlank(line)) {
      i++;
      continue;
    }

    if (isFence(line)) {
      const fence = line.trim().slice(0, 3);
      const lang = line.trim().slice(3).trim();
      const body = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence)) body.push(lines[i++]);
      i++;
      out.push(`<pre><code${lang ? ` class="language-${attr(lang)}"` : ''}>${esc(body.join('\n'))}</code></pre>`);
      continue;
    }

    if (isHeading(line)) {
      const m = /^ {0,3}(#{1,6})\s*(.*?)\s*#*\s*$/.exec(line);
      const level = m[1].length;
      const html = inline(m[2]);
      const text = plain(html);
      const id = slugify(text);
      if (level === 1 && !doc.title) doc.title = text;
      if (level === 2) {
        out.push(h2Html(text, html, id));
      } else {
        if (level === 3) {
          ctx.h3 = text;
          ctx.h3Id = id;
        }
        out.push(`<h${level} id="${id}">${html}</h${level}>`);
      }
      i++;
      continue;
    }

    if (isHtmlBlock(line)) {
      const tag = line.trim();
      const summary = /^<summary>(.*)<\/summary>$/i.exec(tag);
      if (/^<details\b/i.test(tag)) {
        out.push('<details class="box">');
      } else if (summary) {
        // The summary becomes the box's section heading (and a contents entry).
        const html = inline(summary[1]);
        const text = plain(html);
        out.push(`<summary>${h2Html(text, html, slugify(text), false)}</summary><div class="box-body">`);
      } else if (/^<\/details>/i.test(tag)) {
        out.push('</div></details>');
      } else {
        out.push(tag);
      }
      i++;
      continue;
    }

    if (isHr(line)) {
      out.push('<hr>');
      i++;
      continue;
    }

    if (isTableStart(line, lines[i + 1])) {
      const header = line;
      const sep = lines[i + 1];
      const rows = [];
      i += 2;
      while (i < lines.length && !isBlank(lines[i]) && lines[i].includes('|')) rows.push(lines[i++]);
      out.push(renderTable(header, sep, rows, ctx));
      continue;
    }

    if (isQuote(line)) {
      const body = [];
      while (i < lines.length && isQuote(lines[i])) body.push(lines[i++].replace(/^ {0,3}> ?/, ''));
      out.push(`<blockquote>${parseBlocks(body.join('\n'))}</blockquote>`);
      continue;
    }

    if (isList(line)) {
      const body = [];
      while (i < lines.length) {
        const l = lines[i];
        if (isBlank(l)) {
          // A blank line ends the list unless the list carries on after it.
          if (i + 1 < lines.length && (isList(lines[i + 1]) || /^\s{2,}\S/.test(lines[i + 1]))) {
            i++;
            continue;
          }
          break;
        }
        if (isList(l) || /^\s{2,}\S/.test(l)) body.push(l);
        else if (startsBlock(l, lines[i + 1])) break;
        else body.push(l); // lazy continuation of the previous item
        i++;
      }
      out.push(renderList(body));
      continue;
    }

    // Paragraph: single newlines become line breaks, as the guide is written line-by-line.
    const para = [];
    while (i < lines.length && !isBlank(lines[i]) && !(para.length && startsBlock(lines[i], lines[i + 1]))) {
      para.push(lines[i++].trim());
    }
    const html = para.map(inline).join('<br>\n');
    if (!doc.description && doc.title) doc.description = plain(html);
    out.push(`<p>${html}</p>`);
  }
  return out.join('\n');
}

// ---------------------------------------------------------------- page

function renderToc(items) {
  const li = items
    .map(({ id, text }) => {
      const m = /^(\d+)\.\s+(.*)$/.exec(text);
      const num = m ? m[1] : '';
      const label = m ? m[2] : text;
      return `<li><a href="#${id}"><span class="toc-num">${num}</span><span>${esc(label)}</span></a></li>`;
    })
    .join('');
  return `<ol class="toc">${li}</ol>`;
}

function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => (key in values ? values[key] : match));
}

const markdown = readFileSync(SOURCE, 'utf8');
const template = readFileSync(TEMPLATE, 'utf8');
const swTemplate = readFileSync(SW_TEMPLATE, 'utf8');
const manifest = readFileSync(join(PUBLIC, 'manifest.webmanifest'), 'utf8');

const content = parseBlocks(markdown);
const version = createHash('sha256')
  .update(readFileSync(fileURLToPath(import.meta.url))) // this build script
  .update(markdown)
  .update(template)
  .update(swTemplate)
  .update(manifest)
  .digest('hex')
  .slice(0, 10);
const description = doc.description.length > 200 ? `${doc.description.slice(0, 197).trimEnd()}…` : doc.description;
const updated = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const unfilled = /\{\{\w+\}\}/;
const page = fill(template, {
  TITLE: attr(doc.title || 'Bodyweight Progression Ladders'),
  DESC: attr(description),
  TOC: renderToc(doc.toc),
  CONTENT: content,
  VERSION: version,
  UPDATED: esc(updated),
});
const sw = fill(swTemplate, { VERSION: version });
if (unfilled.test(page.replace(content, '')) || unfilled.test(sw)) throw new Error('Unfilled {{placeholder}} left in output');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(PUBLIC, OUT, { recursive: true });
writeFileSync(join(OUT, 'index.html'), page);
writeFileSync(join(OUT, 'sw.js'), sw);

const count = (kind) => media.filter((m) => m.kind === kind).length;
console.log(
  `Built dist/ (version ${version}): ${doc.toc.length} sections, ${(content.match(/<table/g) || []).length} tables ` +
    `(${ladderCount} ladders), ` +
    `${media.length} links (${count('video')} videos, ${count('image')} images).`,
);

if (process.argv.includes('--list-media')) {
  for (const m of media.filter((x) => x.kind !== 'link')) {
    const what = m.kind === 'video' ? `${m.provider.padEnd(7)} ${m.id.padEnd(11)} start=${String(m.start).padStart(3)}s` : 'image'.padEnd(31);
    console.log(`  ${what}  "${m.text}"  ${m.url}`);
  }
}
