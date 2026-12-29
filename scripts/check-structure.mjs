#!/usr/bin/env node
// Checks a site's built pages for page structure (WCAG 1.3.1, 1.3.5, 1.3.6,
// 2.4.1, 2.4.8, 2.4.10, 3.2.5; plans/wcag-aaa.md Step 8), ported from
// ScanGov's components/scripts/check-structure.js.
//
// Fails (exit 1):
//   landmarks     one <main>, one site <header> (banner) and one <footer>
//                 (contentinfo); every <nav> named, no two with one name
//   breadcrumb    every page but the home and 404 pages has one
//   headings      exactly one <h1>
//   icons         every Font Awesome icon is hidden from screen readers or
//                 named, and a hidden icon carries no label
//   new-tab       no target="_blank"
//   autocomplete  a field for a name, email, phone or organization says so
//                 with autocomplete (1.3.5)
//   media         every YouTube or Vimeo video, <video> and <audio> marked
//                 data-own-media (the site's own podcast and demos, set by
//                 the templates) has its own transcript on the page
//                 (media-transcript.html, which marks it
//                 data-transcript-for="<key>"), or a link to it named in the
//                 player's data-transcript-href, as a feed does (1.2.1, AAA
//                 1.2.8). The key is the YouTube or Vimeo ID, or the file
//                 name without its extension. Other people's videos embedded
//                 in posts aren't marked and aren't checked (decided
//                 2026-12-28). An own playlist can't have one transcript:
//                 embed each video.
//   frames        an <iframe> with no title (4.1.2)
// Warns:
//   headings      a heading that skips a level going down (h2 to h4)
//   forms         a form that sends data (method="post") or an embedded
//                 form (Google Forms, Microsoft Forms, Typeform, Airtable,
//                 Jotform): check it lets people review, undo or confirm
//                 before it sends (AAA 3.3.6). Search forms (GET) don't.
//   field-help    an editable field with no hint tied to it by
//                 aria-describedby: add one if the field needs it (AAA
//                 3.3.5). Search, read-only, disabled, checkbox, radio,
//                 button and hidden fields are left out.
//
// Run: node scripts/check-structure.mjs <built-site-folder> [--skip=path,path]
// (npm run lint:structure after npm run build).

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'assets') walk(p, out);
    } else if (entry.name.endsWith('.html')) out.push(p);
  }
  return out;
}

const count = (html, re) => (html.match(re) || []).length;
const attr = (attrs, name) => (attrs.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, 'i')) || [])[2];

// Fields that collect a person's details (1.3.5) and the autocomplete
// tokens that fit them.
const PERSONAL = [
  [/\b(e-?mail)\b/i, 'email'],
  [/\b(tel|phone)\b/i, 'tel'],
  [/\b(org|organi[sz]ation|company|agency)\b/i, 'organization'],
  [/\b((full|first|last|given|family|your)[-_ ]?name|name)\b/i, 'name'],
];

export function checkPage(rel, html) {
  const problems = [];
  // Redirect stubs and fragments have no page structure to check.
  if (/http-equiv=["']refresh["']/i.test(html)) return problems;
  if (!/<body\b/i.test(html)) return problems;
  const body = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<template\b[\s\S]*?<\/template>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  const report = (severity, rule, message) => problems.push([severity, rule, message]);

  const mains = count(body, /<main\b/gi);
  if (mains !== 1) report('error', 'landmarks', `${mains} <main> elements; a page needs exactly one`);

  // A page with no site navigation (a print page) keeps everything in <main>.
  const hasNav = /<nav\b/i.test(body);
  const [beforeMain] = body.split(/<main\b/i);
  const banners = count(beforeMain, /<header\b/gi) + count(body, /role=["']banner["']/gi);
  if (hasNav && banners !== 1) report('error', 'landmarks', `${banners} page headers (banner); nav.html wraps the site nav in one <header>`);
  const afterMain = body.split(/<\/main>/i).pop();
  const footers = count(afterMain, /<footer\b/gi);
  if (hasNav && footers !== 1) report('error', 'landmarks', `${footers} page footers (contentinfo); a page needs exactly one`);

  const names = new Map();
  for (const m of body.matchAll(/<nav\b([^>]*)>/gi)) {
    const label = attr(m[1], 'aria-label');
    if (!label && !/\baria-labelledby=/i.test(m[1])) {
      report('error', 'landmarks', `<nav${m[1].slice(0, 80)}> has no name; add aria-label`);
      continue;
    }
    // A nav shown only on phones and its twin shown only on wider screens
    // are never on screen together, so they may share a name.
    if (label && !/\bd-(sm-|md-|lg-|xl-)?none\b/.test(m[1])) {
      const key = label.toLowerCase();
      names.set(key, (names.get(key) || 0) + 1);
    }
  }
  for (const [name, n] of names) {
    if (n > 1) report('error', 'landmarks', `${n} navs named "${name}"; give each nav its own name`);
  }

  const isHome = rel === 'index.html' || rel === '404.html' || rel === '404/index.html';
  const crumbs = count(body, /aria-label=["']breadcrumb["']/gi);
  if (hasNav && !isHome && crumbs !== 1) report('error', 'breadcrumb', `${crumbs} breadcrumbs; every page but home and 404 has one (breadcrumb.html, WCAG 2.4.8)`);

  // Headings: one h1, and no level skipped going down (1.3.1, 2.4.10).
  const levels = [...body.matchAll(/<h([1-6])\b/gi)].map((m) => +m[1]);
  const h1s = levels.filter((l) => l === 1).length;
  if (h1s !== 1) report('error', 'headings', `${h1s} <h1> elements; a page needs exactly one`);
  for (let i = 1; i < levels.length; i++) {
    if (levels[i] > levels[i - 1] + 1) {
      report('warn', 'headings', `heading skips from h${levels[i - 1]} to h${levels[i]}`);
      break;
    }
  }

  for (const m of body.matchAll(/<(i|svg|span)\b([^>]*\bclass=(["'])[^"']*\bfa-[a-z][^"']*\3[^>]*)>/gi)) {
    const attrs = m[2];
    if (/\baria-hidden=["']true["']/i.test(attrs)) {
      if (/\baria-label=/i.test(attrs)) report('error', 'icons', `icon <${m[1]}${attrs.slice(0, 80)}> has a label that aria-hidden hides; put the words on the link or in visually-hidden text`);
      continue;
    }
    if (/\b(aria-label|aria-labelledby|title)=/i.test(attrs)) continue;
    report('error', 'icons', `icon <${m[1]}${attrs.slice(0, 80)}> has no aria-hidden="true" and no name`);
  }

  const blanks = count(body, /\btarget=["']?_blank/gi);
  if (blanks) report('error', 'new-tab', `${blanks} links open a new tab (target="_blank"); open in the same tab (WCAG 3.2.5)`);

  for (const m of body.matchAll(/<input\b([^>]*)>/gi)) {
    const a = m[1];
    const type = (attr(a, 'type') || 'text').toLowerCase();
    if (!['text', 'email', 'tel'].includes(type) || attr(a, 'autocomplete')) continue;
    const key = [attr(a, 'name'), attr(a, 'id'), type === 'text' ? '' : type].join(' ');
    const hit = PERSONAL.find(([re]) => re.test(key));
    if (hit) report('error', 'autocomplete', `field "${attr(a, 'name') || attr(a, 'id') || type}" collects a person's details; add autocomplete="${hit[1]}" (WCAG 1.3.5)`);
  }

  // Frames (4.1.2): every frame is named.
  for (const f of body.matchAll(/<iframe\b([^>]*)>/gi)) {
    if (!(attr(f[1], 'title') || '').trim()) report('error', 'frames', `<iframe src="${(attr(f[1], 'src') || '').slice(0, 60)}"> has no title; name what it holds (WCAG 4.1.2)`);
  }

  // Forms (AAA 3.3.5, 3.3.6).
  for (const f of body.matchAll(/<form\b([^>]*)>/gi)) {
    if ((attr(f[1], 'method') || 'get').toLowerCase() === 'post') report('warn', 'forms', `form to ${attr(f[1], 'action') || 'this page'} sends data; let people review, undo or confirm before it does (WCAG 3.3.6)`);
  }
  for (const f of body.matchAll(/<iframe\b[^>]*\bsrc=["']([^"']*(?:docs\.google\.com\/forms|forms\.office\.com|forms\.microsoft\.com|typeform\.com|airtable\.com\/embed|jotform\.com)[^"']*)/gi)) {
    report('warn', 'forms', `an embedded form (${f[1].slice(0, 50)}) sends data from inside a frame we don't control; link to it instead, or check it lets people review, undo or confirm (WCAG 3.3.6)`);
  }
  for (const f of body.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)) {
    const a = f[2];
    const type = (attr(a, 'type') || (f[1] === 'input' ? 'text' : f[1])).toLowerCase();
    if (['search', 'hidden', 'checkbox', 'radio', 'submit', 'button', 'reset', 'image', 'range', 'color', 'file'].includes(type)) continue;
    if (/\b(readonly|disabled)\b/i.test(a) || attr(a, 'aria-describedby')) continue;
    report('warn', 'field-help', `field "${attr(a, 'name') || attr(a, 'id') || type}" has no hint tied to it (aria-describedby); add one if people need to know what to enter (WCAG 3.3.5)`);
  }

  // Media (1.2.1, AAA 1.2.8): each of the site's own players has its own
  // transcript.
  const transcripts = new Set([...body.matchAll(/\bdata-transcript-for=["']([^"']+)["']/gi)].map((t) => t[1]));
  const links = new Set([...body.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["']/gi)].map((t) => t[1]));
  const fileKey = (src) => decodeURIComponent(src.split(/[?#]/)[0].split('/').pop() || '').replace(/\.\w{2,4}$/, '');
  const videoRe = /<lite-youtube\b([^>]*)>|<iframe\b([^>]*\bsrc=["'][^"']*(?:youtube(?:-nocookie)?\.com\/embed|player\.vimeo\.com\/video)\/([^"'?&/]+)[^>]*)>/gi;
  for (const v of body.matchAll(videoRe)) {
    const id = v[1] !== undefined ? (attr(v[1], 'videoid') || '').split('?')[0] : v[3];
    const tag = v[1] ?? v[2];
    if (!/\bdata-own-media\b/i.test(tag)) continue;
    const href = attr(tag, 'data-transcript-href');
    if (href && links.has(href)) continue;
    if (id === 'videoseries') report('error', 'media', 'a YouTube playlist is embedded; it can\'t have one transcript, so embed each video with its own (WCAG 1.2.8)');
    else if (!transcripts.has(id)) report('error', 'media', `video ${id} has no transcript; add _data/transcripts/${id}.yml (youtube.html shows it under the player) (WCAG 1.2.8)`);
  }
  for (const p of body.matchAll(/<(audio|video)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
    if (!/\bdata-own-media\b/i.test(p[2])) continue;
    const src = attr(p[2], 'src') || attr((p[3].match(/<source\b[^>]*>/i) || [''])[0], 'src') || '';
    const key = fileKey(src);
    const href = attr(p[2], 'data-transcript-href');
    if (transcripts.has(key) || (href && links.has(href))) continue;
    report('error', 'media', `${p[1]} ${key || '(no source)'} has no transcript; add _data/transcripts/${key}.yml and include media-transcript.html, or link to it with data-transcript-href (WCAG ${p[1] === 'audio' ? '1.2.1' : '1.2.8'})`);
  }

  return problems;
}

function main() {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith('--'));
  const skip = (args.find((a) => a.startsWith('--skip=')) || '--skip=').slice(7).split(',').filter(Boolean);
  if (!root) {
    console.error('Usage: node scripts/check-structure.mjs <built-site-folder> [--skip=path,path]');
    return 2;
  }
  const files = walk(root).filter((f) => {
    const rel = path.relative(root, f).split(path.sep).join('/');
    return !skip.some((s) => rel.startsWith(s));
  });
  let errors = 0;
  let warns = 0;
  const summary = new Map();
  for (const file of files) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    for (const [severity, rule, message] of checkPage(rel, readFileSync(file, 'utf8'))) {
      if (severity === 'error') errors++; else warns++;
      const key = `[${severity}] (${rule}) ${message}`;
      if (!summary.has(key)) summary.set(key, []);
      summary.get(key).push(rel);
    }
  }
  for (const [key, pages] of summary) {
    console.log(`${key}\n    ${pages.length} page(s), e.g. ${pages.slice(0, 3).join(', ')}`);
  }
  console.log(`\n${files.length} pages checked: ${errors} errors, ${warns} warnings.`);
  return errors ? 1 : 0;
}

if (process.argv[1]?.endsWith('check-structure.mjs')) process.exit(main());
