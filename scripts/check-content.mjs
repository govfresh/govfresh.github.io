#!/usr/bin/env node
// Content lint for links and context (WCAG 2.4.9, 3.2.5, plans/wcag-aaa.md
// Step 7), ported from the link rules of ScanGov's
// components/content-lint/check-content.js. Reads source files, not the
// built site, so each finding points at the line to fix.
//
// Fails (exit 1):
//   link-text     link text that doesn't say where it goes ("here", "more",
//                 "read more", "click", ...), or no text at all
//   new-tab       target="_blank", in markup, markdown attributes or scripts,
//                 or a link that says it opens a new tab or window
//   meta-refresh  a meta refresh that waits before redirecting
// Warns:
//   link-text     a bare URL as link text; two links with the same text
//                 going to different places on one page
//   section-headings  more than 300 words with no heading (2.4.10); pages
//                 only, not includes or layouts
//
// Run: node scripts/check-content.mjs [file or folder ...]   (default: .)
// Folders are walked for .md, .markdown, .html, .njk, .liquid and .js files,
// skipping build output, dependencies and vendored libraries.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const PAGE_EXTS = new Set(['.md', '.markdown', '.html', '.njk', '.liquid']);
const SCRIPT_EXTS = new Set(['.js', '.mjs']);
const SKIP_DIRS = new Set([
  'node_modules', '_site', '.git', '.jekyll-cache', '.sass-cache', 'ramp-check-report',
  'vendor', 'gf-ui', 'leaflet', 'chartjs', 'lite-yt-embed', 'docs', 'plans', 'tests', '.github',
  // Build tooling, not pages (these checks themselves live here).
  'scripts',
]);
// Minified, generated and third-party files are someone else's code
// (govfresh.github.io's Plyr audio player has its download button, the only
// part that opens a tab, turned off).
const SKIP_FILES = /\.min\.(js|css)$|^search-index|\.map$|^plyr\.js$/;

// Link text must say where the link goes on its own (WCAG 2.4.9).
const VAGUE_LINK_TEXT = new Set([
  'here', 'click here', 'click', 'click this', 'tap here', 'more', 'learn more',
  'read more', 'see more', 'more info', 'more information', 'details', 'link',
  'this', 'this link', 'this page', 'go', 'continue reading', 'read', 'website',
  'this site', 'this website', 'this article', 'this post', 'this video', 'this report',
]);

const lineOf = (content, index) => content.slice(0, index).split('\n').length;
const keepLines = (m) => m.replace(/[^\n]/g, ' ');
const hasTemplate = (s) => /\{\{|\{%/.test(s);

function stripTags(s) {
  return s
    .replace(/\{%[\s\S]*?%\}/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;|&apos;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

// An image's alt text names the link it sits in, as a screen reader reads it.
function imageAlts(s) {
  return s
    .replace(/<img\b[^>]*>/gi, (img) => ` ${attr(img, 'alt') ?? ''} `)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, ' $1 ');
}

function stripMarkdown(s) {
  return s
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function attr(attrs, name) {
  const m = attrs.match(new RegExp(`\\b${name}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, 'i'));
  return m ? m[2] : undefined;
}

// Every link in a page: { line, text, href, rawText }. HTML <a> tags (across
// lines), markdown [text](url) and [text][ref], and <https://...> autolinks.
// A link named by aria-label uses that name, as a screen reader does.
function extractLinks(content, isMarkdown) {
  const links = [];
  let m;
  const aRe = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;
  while ((m = aRe.exec(content))) {
    const href = attr(m[1], 'href');
    if (!href) continue;
    const label = attr(m[1], 'aria-label');
    const text = label ?? stripTags(imageAlts(m[2]));
    links.push({ line: lineOf(content, m.index), text, href, rawText: label ?? m[2] });
  }
  if (!isMarkdown) return links;
  const refs = new Map();
  for (const r of content.matchAll(/^ {0,3}\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s|$)/gm)) refs.set(r[1].toLowerCase(), r[2]);
  // Link text may hold one level of brackets: [the [draft] plan](url).
  const mdRe = /(^|[^!\\\]])\[((?:[^\[\]\n]|\[[^\]\n]*\])+)\](?:\(\s*<?([^)\s>]+)>?[^)]*\)|\[([^\]\n]*)\])/g;
  while ((m = mdRe.exec(content))) {
    const href = m[3] ?? refs.get((m[4] || m[2]).toLowerCase());
    if (!href) continue;
    const index = m.index + m[1].length;
    links.push({ line: lineOf(content, index), text: stripMarkdown(stripTags(imageAlts(m[2]))), href, rawText: m[2] });
  }
  const autoRe = /<(https?:\/\/[^>\s]+)>/g;
  while ((m = autoRe.exec(content))) {
    links.push({ line: lineOf(content, m.index), text: m[1], href: m[1], rawText: m[1] });
  }
  return links;
}

function checkLinkText(links, report) {
  for (const { line, text, rawText } of links) {
    if (/\bnew (tab|window)\b/i.test(text)) {
      report(line, 'error', 'new-tab', `Link says it opens a new tab ("${text}"); links open in the same tab, so take the words out (WCAG 3.2.5)`);
    }
    if (hasTemplate(rawText)) continue;
    // A link with no text, no image alt and no label is an empty stop for a
    // screen reader (2.4.4). An SVG may name it with its own <title>.
    if (!text && !/aria-label|<title\b/i.test(rawText)) {
      report(line, 'error', 'link-text', 'Link has no text; give it some, or remove it (WCAG 2.4.4)');
      continue;
    }
    const clean = text.toLowerCase().replace(/^[\s«←‹]+|[.,:;!…→»›>)\s]+$/g, '').replace(/\s+/g, ' ').trim();
    if (VAGUE_LINK_TEXT.has(clean)) {
      report(line, 'error', 'link-text', `Link text "${text}" doesn't say where it goes; name the page instead (WCAG 2.4.9)`);
    } else if (/^(https?:\/\/|www\.)\S+$/i.test(text.trim())) {
      report(line, 'warn', 'link-text', `Link text is a bare URL ("${text}"); name the page instead, unless showing the address is the point`);
    }
  }
}

// Two links on one page with the same text should go to the same place.
function normalizeHref(href) {
  return href.replace(/#.*$/, '').replace(/^https?:\/\/(www\.)?/i, '//').replace(/(\/index)?(\.html?)?\/?$/i, '');
}

function checkDuplicateLinkText(links, report) {
  const byText = new Map();
  for (const l of links) {
    if (hasTemplate(l.rawText) || hasTemplate(l.href) || l.href.startsWith('#')) continue;
    const key = l.text.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!key) continue;
    const href = normalizeHref(l.href);
    const first = byText.get(key);
    if (!first) { byText.set(key, { href, raw: l.href, line: l.line }); continue; }
    if (first.href === href || first.reported) continue;
    first.reported = true;
    report(l.line, 'warn', 'link-text', `Two links named "${l.text}" go to different places (line ${first.line}: ${first.raw}, here: ${l.href}); give each its own name (WCAG 2.4.9)`);
  }
}

// Links open in the same tab (WCAG 3.2.5, decided 2026-12-28).
function checkNewTab(content, report, isScript) {
  const re = isScript
    ? /\btarget\s*[=:]\s*(["'`])_blank\1|\.target\s*=\s*(["'`])_blank\2|setAttribute\(\s*(["'])target\3\s*,\s*(["'])_blank\4|window\.open\(/g
    : /\btarget\s*[=:]\s*(["']?)_blank\1/gi;
  let m;
  while ((m = re.exec(content))) {
    report(lineOf(content, m.index), 'error', 'new-tab', 'Opens a new tab; open links in the same tab, so the page never changes context on its own (WCAG 3.2.5)');
  }
}

// Redirects are instant (WCAG 2.2.1, 3.2.5): no meta refresh delay above 0.
function checkMetaRefresh(content, report) {
  const re = /<meta\b[^>]*http-equiv\s*=\s*(["'])refresh\1[^>]*>/gi;
  let m;
  while ((m = re.exec(content))) {
    const delay = parseFloat(attr(m[0], 'content') || '0');
    if (!(delay > 0)) continue;
    report(lineOf(content, m.index), 'error', 'meta-refresh', `meta refresh waits ${delay} seconds; use 0 so the redirect is instant (WCAG 3.2.5)`);
  }
}

// A long run of text with no heading is hard to scan (WCAG 2.4.10). Warn
// once per run of more than SECTION_WORD_LIMIT words between headings.
const SECTION_WORD_LIMIT = 300;
const isPartial = (file) => /(^|[\\/])_?(includes|layouts)[\\/]/.test(file);

function checkSectionLength(markup, isMarkdown, report) {
  const lines = markup.split('\n');
  let start = 0;
  if (lines[0]?.trim() === '---') {
    const close = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
    start = close + 1;
  }
  let words = 0;
  let sectionStart = start + 1;
  let reported = false;
  for (let i = start; i < lines.length; i++) {
    const raw = lines[i];
    if (/<h[1-6]\b/i.test(raw) || (isMarkdown && /^#{1,6}\s/.test(raw))) {
      words = 0; sectionStart = i + 1; reported = false;
      continue;
    }
    const plain = stripTags(raw.replace(/\{\{[\s\S]*?\}\}/g, ' '));
    words += plain.split(/\s+/).filter((w) => /[A-Za-z]/.test(w)).length;
    if (words > SECTION_WORD_LIMIT && !reported) {
      reported = true;
      report(sectionStart, 'warn', 'section-headings', `More than ${SECTION_WORD_LIMIT} words with no heading from here; break the text up with headings (WCAG 2.4.10)`);
    }
  }
}

export function lintFile(file) {
  const ext = path.extname(file).toLowerCase();
  const raw = readFileSync(file, 'utf8');
  const violations = [];
  const report = (line, severity, rule, message) => violations.push({ line, severity, rule, message });
  if (SCRIPT_EXTS.has(ext)) {
    checkNewTab(raw.replace(/\/\*[\s\S]*?\*\//g, keepLines).replace(/(^|[^:])\/\/.*$/gm, (s, p) => p + keepLines(s.slice(p.length))), report, true);
    return violations;
  }
  if (!PAGE_EXTS.has(ext)) return violations;
  // Comments aren't page text. Blank them but keep line breaks, so line
  // numbers still match the file.
  const content = raw
    .replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, keepLines)
    .replace(/\{#[\s\S]*?#\}/g, keepLines)
    .replace(/<!--[\s\S]*?-->/g, keepLines);
  const pageText = content.replace(/<script\b[\s\S]*?<\/script>/gi, keepLines);
  const isMarkdown = ext === '.md' || ext === '.markdown';
  // Code in a markdown page is shown, not run.
  const markup = isMarkdown
    ? pageText.replace(/^(```|~~~)[\s\S]*?^\1/gm, keepLines).replace(/`([^`\n]*)`/g, (m, code) => code.replace(/[<>"'=[\]()]/g, ' '))
    : pageText;
  checkMetaRefresh(markup, report);
  checkNewTab(markup, report, false);
  // Inline scripts can open tabs too.
  for (const s of content.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    const offset = s.index + s[0].indexOf(s[1]);
    const before = lineOf(content, offset) - 1;
    checkNewTab(s[1], (line, ...rest) => report(line + before, ...rest), true);
  }
  const links = extractLinks(markup, isMarkdown);
  checkLinkText(links, report);
  checkDuplicateLinkText(links, report);
  if (!isPartial(file)) checkSectionLength(markup.replace(/<(style|pre)\b[\s\S]*?<\/\1>/gi, keepLines), isMarkdown, report);
  return violations;
}

// Found by walking a folder, these aren't pages: a name starting with "_"
// (a draft Jekyll never builds), and Markdown with no front matter (a
// README, which Jekyll copies as is). Name a file to check it anyway.
function unpublished(full, name, ext) {
  if (name.startsWith('_')) return true;
  if (ext !== '.md' && ext !== '.markdown') return false;
  return !readFileSync(full, 'utf8').startsWith('---');
}

function walk(target, files) {
  const stat = statSync(target);
  if (stat.isFile()) { files.push(target); return; }
  for (const name of readdirSync(target)) {
    if (SKIP_DIRS.has(name) || name.startsWith('.')) continue;
    const full = path.join(target, name);
    const s = statSync(full);
    const ext = path.extname(name).toLowerCase();
    if (s.isDirectory()) walk(full, files);
    else if ((PAGE_EXTS.has(ext) || SCRIPT_EXTS.has(ext)) && !SKIP_FILES.test(name) && !unpublished(full, name, ext)) files.push(full);
  }
}

function main(args) {
  const files = [];
  for (const t of args.length ? args : ['.']) walk(t, files);
  let errors = 0;
  let warnings = 0;
  for (const file of files.sort()) {
    const violations = lintFile(file);
    if (!violations.length) continue;
    console.log(`\n${file}`);
    for (const v of violations.sort((a, b) => a.line - b.line)) {
      console.log(`  [${v.severity}] line ${v.line} (${v.rule}): ${v.message}`);
      if (v.severity === 'error') errors++; else warnings++;
    }
  }
  console.log(`\n${files.length} files checked: ${errors} errors, ${warnings} warnings.`);
  return errors ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('check-content.mjs')) {
  process.exit(main(process.argv.slice(2)));
}
