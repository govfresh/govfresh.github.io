// ramp-check configuration. Docs: https://github.com/Mayor-s-Office-of-Innovation/ramp-check#readme
//
// Accessibility checks for the built site: everything axe checks, plus
// motion, keyboard, reflow, text spacing and cross-page consistency.
// Same setup as the ScanGov sites (govfresh-ui plans/wcag-aaa.md, Step 1).
//
// Run: `npm run build`, then `npm run serve:a11y` in one shell and
// `npm run a11y` in another. Port 8090 is this site's test port.
export default {
  baseURL: "http://127.0.0.1:8090",

  // A page per layout: home, each section landing, one detail page per
  // section (topic, person, org, paper, research, book, brief, podcast
  // episode, Signal issue, thought, demo, DM interview, lab), services,
  // connect, search, site index, the accessibility statement and 404.
  pages: [
    "/",
    "/about/",
    "/latest/",
    "/topics/",
    "/topics/accessibility",
    "/people/",
    "/people/carlos-moreno",
    "/orgs/",
    "/orgs/code-for-america",
    "/papers/",
    "/papers/open-civic-organizations",
    "/research/",
    "/research/ai-gov",
    "/books/citizenville",
    "/briefs/",
    "/briefs/new-web-accessibility-law",
    "/podcast/",
    "/podcast/california-alpha-part-1",
    "/signal/",
    "/signal/10-happier-government",
    "/signal/signal-2025-03-14",
    "/thoughts/civic-hacking",
    "/demos/cagov",
    "/dm/andrew-hening",
    "/labs/",
    "/labs/scangov",
    "/services/",
    "/connect/",
    "/search/",
    "/site-index/",
    "/glossary/",
    "/suggest/",
    "/subscribe/",
    "/accessibility-statement/",
    "/404.html",
  ],

  // The site has a light and a dark theme, so both are checked. The
  // "reduce" cell runs the motion audit. Mobile catches reflow.
  matrix: {
    colorScheme: ["light", "dark"],
    reducedMotion: ["reduce"],
    viewport: ["mobile", "desktop"],
  },

  // WCAG 2.2 A and AA block; AAA findings warn. Switch to "wcag-aaa" once the
  // AAA findings are fixed (govfresh-ui plans/wcag-aaa.md).
  policy: "wcag22-aa",

  // Primary navigation (govfresh-ui includes/nav.html), for the cross-page
  // consistency check.
  consistency: { nav: "nav#nav" },

  // Exceptions: every entry has a rule, target, reason, and expiry date.
  allowlist: "./a11y-allowlist.json",

  // Analytics would count every test visit as a real page view, so block it.
  setup: async (page) => {
    await page.route(/google-analytics\.com|googletagmanager\.com/, (route) => route.abort());
  },

  out: "ramp-check-report",
};
