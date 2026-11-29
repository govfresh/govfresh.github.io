// Pairs with includes/share.html: copies the page address. A file rather than
// an onclick, so it works under a Content-Security-Policy without
// 'unsafe-inline'.
document.querySelectorAll('.share-copy-btn:not([data-ready])').forEach(function (button) {
  button.setAttribute('data-ready', '');
  var label = button.getAttribute('aria-label');
  var status = button.parentNode.querySelector('[role="status"]');
  button.addEventListener('click', function () {
    navigator.clipboard.writeText(window.location.href).then(function () {
      button.title = 'Link copied';
      if (status) status.textContent = 'Link copied';
      setTimeout(function () {
        button.title = label;
        if (status) status.textContent = '';
      }, 3000);
    });
  });
});
