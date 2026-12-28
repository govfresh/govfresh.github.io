// Fades in the floating #cta-banner (button + optional sponsor credit,
// fading as a unit) once the reader has scrolled past ~40% of the viewport
// height, hides it again once the footer is visible (or immediately, on
// short pages where the footer is visible from the top). Hidden means
// `visibility: hidden` (gf-components.css), so its links leave the tab order
// and the accessibility tree too, not just the screen (WCAG 2.1.1, 2.4.7).
(function () {
  var band = document.getElementById('cta-banner');
  var buttons = band ? band.querySelectorAll('.cta-banner-button') : [];
  var footer = document.querySelector('footer');
  if (!band || !buttons.length || !footer) return;

  // The footer's position is measured on every update, not kept from an
  // IntersectionObserver callback: when Tab scrolls a footer link into view,
  // the scroll handler can run before the observer reports, and the banner
  // would cover that link for a moment (WCAG 2.4.11). A page short enough
  // to show the footer from the top never shows the banner, since it can't
  // scroll 40% of the screen with the footer still out of view.
  //
  // The banner also steps aside while the focused element reaches under it.
  // scroll-padding-bottom (gf-components.css) moves most focused things clear
  // of it, but a box taller than the screen, like a long scrolling table or
  // code block, can't move clear, and part of it would stay covered
  // (WCAG 2.4.12, AAA). Stepping aside (.is-yielding) only fades it and lets
  // clicks through; its links stay in the tab order, so Tab from that box
  // still reaches them, and the banner shows again as one takes focus.
  function focusUnderBand() {
    var el = document.activeElement;
    if (!el || el === document.body || band.contains(el)) return false;
    var r = el.getBoundingClientRect();
    var top = window.innerHeight - band.offsetHeight;
    return r.bottom > top && r.top < window.innerHeight;
  }

  function updateButton() {
    var footerVisible = footer.getBoundingClientRect().top < window.innerHeight;
    var visible = document.documentElement.scrollTop > window.innerHeight * 0.4 && !footerVisible;
    band.classList.toggle('is-visible', visible);
    band.classList.toggle('is-yielding', visible && focusUnderBand());
  }

  var ticking = false;
  function onScroll() {
    if (!ticking) {
      requestAnimationFrame(function () {
        updateButton();
        ticking = false;
      });
      ticking = true;
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  // Focus can scroll the page; update at once so a newly focused link is
  // never under the banner, even for a frame.
  document.addEventListener('focusin', updateButton);
  updateButton();
})();
