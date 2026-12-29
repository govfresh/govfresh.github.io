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
// Warns:
//   headings      a heading that skips a level going down (h2 to h4)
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
