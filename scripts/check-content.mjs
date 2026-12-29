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
//   reading-level a page that reads above grade 9 (3.1.5), scored with the
//                 Automated Readability Index the way ramp-check scores a
//                 built page; pages only, 100 words or more
//   abbreviation  an abbreviation never spelled out on the page (3.1.4):
//                 write "Full Form (ABBR)", <abbr title> or
//                 {% include abbr.html a="ABBR" %} on first use
//   glossary-term a glossary word whose first use on a page isn't linked
//                 to its glossary entry (3.1.3): {% include term.html t="slug" %}
//
// Plain language rules (Step 9) are ported from ScanGov's content-lint. The
// word lists are data/abbreviations.json and data/glossary.json, vendored to
// each site's _data/. Leave a file out of them with `contentLint: false` in
// front matter: only for a word-for-word copy of someone else's document.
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

// Shared word lists: _data/ in a site, data/ in govfresh-ui.
function readSharedJson(file, fallback) {
  for (const dir of ['_data', 'data']) {
    try {
      return JSON.parse(readFileSync(path.join(import.meta.dirname, '..', dir, file), 'utf8'));
    } catch { /* try the next place */ }
  }
  return fallback;
}
const ABBREVIATIONS = readSharedJson('abbreviations.json', {});
const GLOSSARY = readSharedJson('glossary.json', []);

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

// ---- Plain language (WCAG 3.1.3, 3.1.4, 3.1.5; plans/wcag-aaa.md Step 9) ----

// Words in capitals that aren't abbreviations a reader needs spelled out.
const ABBREVIATION_ALLOWLIST = new Set([
  'URL', 'URLS', 'HTML', 'CSS', 'PDF', 'FAQ', 'API', 'SEO', 'DNS',
  'HTTP', 'HTTPS', 'CSV', 'JSON', 'XML', 'ID', 'RSS', 'JS', 'UI', 'UX', 'AI',
  'US', 'IP', 'GET', 'COVID', 'IT', // near-universal recognition, same tier as AI
  'AA', 'AAA', // WCAG conformance levels, not acronyms in the "spell it out" sense
  'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII', // Roman numerals
  'YYYY', 'MM', 'DD', // date-format placeholders
  'OK', 'TV', 'AM', 'PM', // words or clock times, not abbreviations
  'README', // a file name
  'DKAN', 'ZDNET', // names of a product and a publication
  'MUST', 'SHALL', 'SHOULD', 'MAY', 'NOT', 'REQUIRED', 'OPTIONAL', 'RECOMMENDED', // RFC 2119 keywords in a spec
  'AND', 'OR', 'OPEN', 'DATA', 'LIVE', 'GOV', 'NAME', 'NEW', 'FREE', 'NOW', // a word in capitals for emphasis or a sign
]);

// The page text, line for line: front matter, code, scripts, styles, other
// people's words (<cite>, <q>, text in curly quotes, the text of a link to another site's PDF,
// Word, Excel or PowerPoint file, which is that file's own title) and
// template tags are blanked, keeping line breaks so line numbers match.
const DOC_HREF = String.raw`https?:\/\/[^"'\s)]*\.(?:pdf|docx?|xlsx?|pptx?|rtf|odt|ods)(?:[?#][^"'\s)]*)?`;

function proseSource(content, isMarkdown) {
  let s = content;
  const front = s.match(/^---\r?\n[\s\S]*?\r?\n---/);
  if (front) s = keepLines(front[0]) + s.slice(front[0].length);
  s = s
    .replace(/<(script|style|pre|code|svg)\b[\s\S]*?<\/\1\s*>/gi, keepLines)
    .replace(/\{%-?\s*(highlight|raw)\b[\s\S]*?\{%-?\s*end\1\s*-?%\}/g, keepLines)
    .replace(/(<(cite|q)\b[^>]*>)([\s\S]*?)(<\/\2>)/gi, (m, open, tag, text, close) => open + keepLines(text) + close)
    // Words in curly quotes on one line are someone else's, quoted.
    .replace(/“[^”\n]*”/g, keepLines)
    .replace(new RegExp(`(<a\\b[^>]*\\bhref=["']${DOC_HREF}["'][^>]*>)([\\s\\S]*?)(</a>)`, 'gi'),
      (m, open, text, close) => open + keepLines(text) + close);
  if (isMarkdown) {
    s = s
      .replace(/^(```|~~~)[\s\S]*?^\1/gm, keepLines)
      .replace(/`[^`\n]*`/g, keepLines)
      .replace(new RegExp(`\\[([^\\]\\n]*)\\](\\(${DOC_HREF}\\))`, 'gi'), (m, text, href) => `[${keepLines(text)}]${href}`);
  }
  // Template tags can span lines; their insides aren't page text.
  return s.replace(/\{%[\s\S]*?%\}/g, keepLines).replace(/\{\{[\s\S]*?\}\}/g, keepLines);
}

function plainLine(raw, isMarkdown) {
  let s = raw;
  if (isMarkdown) {
    s = s
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s{0,3}\[[^\]]+\]:\s*\S+.*$/, '') // a reference link's address
      .replace(/\{:[^}]*\}/g, ' ') // kramdown attributes
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\](\([^)]*\)|\[[^\]]*\])/g, '$1')
      .replace(/<(https?:\/\/[^>\s]+)>/g, ' ');
  }
  return stripMarkdown(stripTags(s.replace(/<img\b[^>]*>/gi, ' ')));
}

// Each line of page text: { lineNo, plain, raw }.
function proseLines(source, isMarkdown) {
  const out = [];
  source.split('\n').forEach((raw, i) => {
    const plain = plainLine(raw, isMarkdown);
    if (plain) out.push({ lineNo: i + 1, plain, raw });
  });
  return out;
}

// An abbreviation counts as spelled out when the page gives its full form in
// parentheses, "Full Form (ABBR)" or "ABBR (full form)", or marks it with <abbr title> or the
// abbr include. Anywhere on the page, not strictly before: a layout can show
// front matter (a description, a list) above the body.
function spelledOut(content, lines) {
  const marked = new Set();
  for (const m of content.matchAll(/<abbr\b[^>]*\btitle=[^>]*>\s*([A-Z]{2,6})\s*<\/abbr>/g)) marked.add(m[1]);
  for (const m of content.matchAll(/\{%-?\s*include\s+abbr\.html\s+a\s*=\s*["']([A-Z]{2,6})["']/g)) marked.add(m[1]);
  for (const { plain } of lines) {
    for (const m of plain.matchAll(/\(([A-Z]{2,6})s?[,)]/g)) marked.add(m[1]);
    // A name made of abbreviations and numbers: "(CC BY 4.0)".
    for (const m of plain.matchAll(/\(((?:[A-Z]{2,6}|[\d.]+)(?:\s+(?:[A-Z]{2,6}|[\d.]+))+)\)/g)) {
      for (const a of m[1].split(/\s+/)) if (/^[A-Z]+$/.test(a)) marked.add(a);
    }
    // Or the other way round: "HAFO (hack around, find out)".
    for (const m of plain.matchAll(/\b([A-Z]{2,6})s?\s+\([a-z]/gi)) if (/^[A-Z]+$/.test(m[1])) marked.add(m[1]);
  }
  return marked;
}

function checkAbbreviations(content, lines, links, report) {
  const marked = spelledOut(content, lines);
  // Link text to the page that explains it counts too (WCAG technique G55):
  // "[OCDS](/standards/ocds/)".
  for (const { text, href } of links) {
    if (href.startsWith('#')) continue;
    for (const m of text.matchAll(/\b([A-Z]{2,6})\b/g)) marked.add(m[1]);
  }
  const seen = new Set();
  for (const { lineNo, plain } of lines) {
    for (const m of plain.matchAll(/\b([A-Z]{2,6})\b/g)) {
      const abbr = m[1];
      if (ABBREVIATION_ALLOWLIST.has(abbr) || marked.has(abbr) || seen.has(abbr)) continue;
      // Part of a domain name ("CA.gov") or a word with a capital run
      // inside it ("GovFresh" is fine; "SFgov" too).
      const after = plain.slice(m.index + abbr.length);
      if (/^\.(gov|com|org|net|io|us)\b/i.test(after) || /^[a-z]/.test(after)) continue;
      // Part of a longer name: "JSON-LD", "GOV.UK", "MIT License".
      const before = plain.slice(0, m.index);
      if (/[-.]$/.test(before) || /^-\w/.test(after) || /^ licen[cs]e\b/i.test(after)) continue;
      // A line all in capitals is a shout, a sign or a title, not an abbreviation.
      const letters = plain.replace(/[^A-Za-z]/g, '');
      if (letters.length > 12 && letters === letters.toUpperCase()) continue;
      seen.add(abbr);
      const known = ABBREVIATIONS[abbr];
      report(lineNo, 'warn', 'abbreviation', known
        ? `"${abbr}" is never spelled out on this page: write "${known} (${abbr})" or {% include abbr.html a="${abbr}" %} on first use (WCAG 3.1.4)`
        : `"${abbr}" is never spelled out on this page: write "Full Form (${abbr})" on first use, or add it to govfresh-ui's data/abbreviations.json (WCAG 3.1.4)`);
    }
  }
}

// Unknown keys would render as plain text, so they fail.
function checkPlainLanguageIncludes(content, report) {
  for (const m of content.matchAll(/\{%-?\s*include\s+abbr\.html\s+a\s*=\s*["']([^"']*)["']/g)) {
    if (!ABBREVIATIONS[m[1]]) report(lineOf(content, m.index), 'error', 'abbreviation', `abbr.html: "${m[1]}" is not in data/abbreviations.json`);
  }
  const slugs = new Set(GLOSSARY.map((e) => e.slug));
  for (const m of content.matchAll(/\/glossary\/#([\w-]+)/g)) {
    if (!slugs.has(m[1]) && !m[1].startsWith('abbr-') && !['words', 'abbreviations'].includes(m[1])) report(lineOf(content, m.index), 'error', 'glossary-term', `Link to /glossary/#${m[1]}: "${m[1]}" is not in data/glossary.json`);
  }
  for (const m of content.matchAll(/\{%-?\s*include\s+term\.html\s+t\s*=\s*["']([^"']*)["']/g)) {
    if (!slugs.has(m[1])) report(lineOf(content, m.index), 'error', 'glossary-term', `term.html: "${m[1]}" is not in data/glossary.json`);
  }
}

// Automated Readability Index of the page body, measured the way ramp-check
// measures a rendered page (its src/checks/reading-level.js): headings and
// code are left out, every line is its own sentence unless it ends in . ! ?,
// and capitalized words that don't start a sentence are dropped as names.
// Source lines are joined first so a paragraph wrapped over several lines
// reads as one block, while list items, table rows and HTML blocks stay
// separate, as they are on the page.
const READING_LEVEL_MAX_GRADE = 9; // end of lower secondary (WCAG 3.1.5)
const READING_LEVEL_MIN_WORDS = 100;

function bodyText(source, isMarkdown) {
  const blocks = [];
  let current = [];
  const flush = () => {
    if (current.length) blocks.push(current.join(' '));
    current = [];
  };
  for (const raw of source.split('\n')) {
    if (/<h[1-6]\b/i.test(raw) || (isMarkdown && /^\s{0,3}#{1,6}\s/.test(raw))) { flush(); continue; }
    const plain = plainLine(raw, isMarkdown);
    if (!plain) { flush(); continue; }
    const ownLine = /^\s*([-*+]|\d+\.|\|)\s/.test(raw)
      || /<\/?(p|li|td|th|tr|div|dt|dd|br|section|figcaption|blockquote)\b/i.test(raw);
    if (ownLine) {
      flush();
      blocks.push(plain);
    } else {
      current.push(plain);
    }
  }
  flush();
  return blocks.join('\n');
}

export function automatedReadabilityIndex(text) {
  let words = 0;
  let characters = 0;
  let sentences = 0;
  for (const raw of text.split(/(?<=[.!?])\s+|\n+/)) {
    const tokens = raw
      .split(/\s+/)
      .map((w) => w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ''))
      .filter(Boolean);
    if (tokens.length === 0) continue;
    sentences++;
    tokens.forEach((w, i) => {
      if (i > 0 && /^[A-Z]/.test(w)) return;
      words++;
      characters += w.replace(/[^A-Za-z0-9]/g, '').length;
    });
  }
  if (!words || !sentences) return { words, sentences, ari: null };
  const ari = Math.round((4.71 * (characters / words) + 0.5 * (words / sentences) - 21.43) * 10) / 10;
  return { words, sentences, ari };
}

function checkReadingLevel(source, isMarkdown, report) {
  const { words, sentences, ari } = automatedReadabilityIndex(bodyText(source, isMarkdown));
  if (ari === null || words < READING_LEVEL_MIN_WORDS) return;
  if (Math.round(ari) <= READING_LEVEL_MAX_GRADE) return;
  report(1, 'warn', 'reading-level', `Reads at grade ${Math.round(ari)} (Automated Readability Index ${ari}: ${words} words in ${sentences} sentences); aim for grade ${READING_LEVEL_MAX_GRADE} or below with shorter sentences and words (WCAG 3.1.5)`);
}

// Unusual words (WCAG 3.1.3): the first use of a glossary word on a page
// links to its glossary entry, with the term include or a link to
// /glossary/#slug. Link text to the page that explains the word counts too
// (WCAG technique G55).
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function checkGlossaryTerms(content, lines, report) {
  for (const entry of GLOSSARY) {
    if (new RegExp(`\\{%-?\\s*include\\s+term\\.html\\s+t\\s*=\\s*["']${escapeRe(entry.slug)}["']`).test(content)) continue;
    if (content.includes(`glossary/#${entry.slug}`)) continue;
    const re = new RegExp(`(^|[^\\w.-])(${entry.match.map(escapeRe).join('|')})(?![\\w-]|\\.\\w)`, 'i');
    // Not in headings, captions, labels or table headers, and not in card
    // text: a card is one big link, which would cover a link inside it.
    // Nor in a label line such as "Schemas: 3".
    const label = new RegExp(`^(?:[-*+]|\\d+\\.)?\\s*(${entry.match.map(escapeRe).join('|')})\\s*:`, 'i');
    // Nor a capitalized use inside a sentence, which is part of a name
    // ("Agile Government Leadership"), unless the word is always written
    // that way ("JSON-LD").
    const lower = /^[a-z]/.test(entry.term);
    const asName = (plain) => {
      const m = plain.match(re);
      const at = m.index + m[1].length;
      return lower && /^[A-Z]/.test(m[2]) && at > 0 && !/[.!?:]\s*$|^\W*$/.test(plain.slice(0, at));
    };
    const hit = lines.find(({ plain, raw }) => re.test(plain) && !label.test(plain) && !asName(plain)
      && !/^\s*#{1,6}\s|<h[1-6]\b|<caption\b|<label\b|<th\b|class="card-text/i.test(raw));
    if (!hit) continue;
    const linkSpans = [...hit.raw.matchAll(/\[[^\]]*\]\([^)]*\)|<a\b[\s\S]*?<\/a>/gi)].map((m) => [m.index, m.index + m[0].length]);
    const first = hit.raw.match(new RegExp(re.source, 'i'));
    if (first && linkSpans.some(([a, b]) => first.index >= a && first.index < b)) continue;
    report(hit.lineNo, 'warn', 'glossary-term', `"${hit.plain.match(re)[2]}" is in the glossary; link its first use to /glossary/#${entry.slug}, or use {% include term.html t="${entry.slug}" %} (WCAG 3.1.3)`);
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

  // Plain language. A word-for-word copy of someone else's document keeps
  // their words: `contentLint: false` in front matter.
  checkPlainLanguageIncludes(content, report);
  const front = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (front && /^contentLint:\s*false\s*$/m.test(front[1])) return violations;
  const source = proseSource(content, isMarkdown);
  const lines = proseLines(source, isMarkdown);
  checkAbbreviations(content, lines, extractLinks(source, isMarkdown), report);
  // Redirect stubs and files that build robots.txt, feeds or data aren't
  // pages a person reads.
  const notAPage = /^permalink:\s*["']?[^"'\n]*\.(txt|xml|json|webmanifest)["']?\s*$/m.test(content)
    || /http-equiv=["']refresh["']/i.test(content);
  if (!isPartial(file) && !notAPage) {
    checkReadingLevel(source, isMarkdown, report);
    checkGlossaryTerms(content, lines, report);
  }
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
