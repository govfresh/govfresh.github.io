// Pairs with includes/share.html: copies the page address. A file rather than
// an onclick, so it works under a Content-Security-Policy without
// 'unsafe-inline'.
//
// "Link copied" stays until the next thing the reader does elsewhere (a
// click or a focus move), not for a set time (WCAG 2.2.3).
document.querySelectorAll('.share-copy-btn:not([data-ready])').forEach(function (button) {
  button.setAttribute('data-ready', '');
  var label = button.getAttribute('aria-label');
  var status = button.parentNode.querySelector('[role="status"]');
  function reset(event) {
    if (event && button.contains(event.target)) return;
    button.removeAttribute('title');
    if (status) status.textContent = '';
    document.removeEventListener('pointerdown', reset, true);
    document.removeEventListener('focusin', reset, true);
  }
  button.addEventListener('click', function () {
    navigator.clipboard.writeText(window.location.href).then(function () {
      button.title = 'Link copied';
      if (status) {
        // Emptied first so a second copy is announced again.
        status.textContent = '';
        requestAnimationFrame(function () { status.textContent = 'Link copied'; });
      }
      document.addEventListener('pointerdown', reset, true);
      document.addEventListener('focusin', reset, true);
    });
  });
});
