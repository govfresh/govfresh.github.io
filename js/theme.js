(function () {
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  function applyTheme(dark) {
    var theme = dark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-bs-theme', theme);
  }
  applyTheme(mq.matches);
  mq.addEventListener('change', function (e) { applyTheme(e.matches); });
})();

// Focus in a scrolling box (a wide table, a code block): scroll the focused
// link or button, with its focus ring, fully into the box. Browsers leave a
// partly visible one where it is, so its far edge sat cut off by the box
// (WCAG 2.4.12). Loaded on every page with the theme, so no site adds a tag.
(function () {
  var RING = 6; // --gf-focus-width + --gf-focus-offset, plus 1px
  function scroller(el) {
    for (var box = el.parentElement; box && box !== document.body; box = box.parentElement) {
      var s = getComputedStyle(box);
      if ((/auto|scroll/.test(s.overflowX) && box.scrollWidth > box.clientWidth) ||
          (/auto|scroll/.test(s.overflowY) && box.scrollHeight > box.clientHeight)) return box;
    }
    return null;
  }
  function shift(lo, hi, boxLo, boxHi) {
    if (hi - lo > boxHi - boxLo - 2 * RING) return lo - RING - boxLo; // too big: show its start
    if (hi + RING > boxHi) return hi + RING - boxHi;
    if (lo - RING < boxLo) return lo - RING - boxLo;
    return 0;
  }
  document.addEventListener('focusin', function (e) {
    var el = e.target;
    if (!el || !el.getBoundingClientRect) return;
    var box = scroller(el);
    if (!box) return;
    var r = el.getBoundingClientRect();
    var b = box.getBoundingClientRect();
    var left = b.left + box.clientLeft;
    var top = b.top + box.clientTop;
    box.scrollLeft += shift(r.left, r.right, left, left + box.clientWidth);
    box.scrollTop += shift(r.top, r.bottom, top, top + box.clientHeight);
  });
})();
