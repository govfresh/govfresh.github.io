// Site search for includes/site-search.html: loads the site's index once a
// box is used, matches as you type, and draws the results.
//
// Matching: every typed word must start a word of the name, the other
// names, what it is, the text, or the hidden text (t); case and accents do not matter. An exact
// name comes first, then a name that starts with what was typed, then
// other names, then the rest. Ties keep the index's kind order.
//
// Everything from the index or the box is added as text (textContent),
// never as HTML, so nothing in either can run as code.
(function () {
  'use strict';

  var BOX_LIMIT = 8;
  var GROUP_LIMIT = 10;
  var SNIPPET = 170;
  var loads = {};

  function fold(text) {
    return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function words(text) {
    return fold(text).split(/[^a-z0-9]+/).filter(Boolean);
  }

  function startsAny(list, term) {
    for (var i = 0; i < list.length; i++) if (list[i].indexOf(term) === 0) return true;
    return false;
  }

  // Loads and prepares an index once per address.
  function load(url) {
    if (!loads[url]) {
      loads[url] = fetch(url, { credentials: 'same-origin' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (data) {
          var order = {};
          var names = {};
          (data.kinds || []).forEach(function (k, i) { order[k.id] = i; names[k.id] = k.name; });
          var entries = (data.entries || []).map(function (e) {
            var other = (e.a || []).join(' ');
            return {
              e: e,
              rank: order[e.k] === undefined ? 99 : order[e.k],
              name: fold(e.n),
              nameWords: words(e.n),
              otherNames: (e.a || []).map(fold),
              otherWords: words(other),
              restWords: words((e.w || '') + ' ' + (e.d || '') + ' ' + (e.t || ''))
            };
          });
          return { kinds: data.kinds || [], names: names, entries: entries };
        })
        .catch(function (err) {
          delete loads[url];
          throw err;
        });
    }
    return loads[url];
  }

  // Lower is better; -1 when not every term matches.
  function score(item, terms, query) {
    var inName = 0;
    var inOther = 0;
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      if (startsAny(item.nameWords, t)) inName++;
      else if (startsAny(item.otherWords, t)) inOther++;
      else if (!startsAny(item.restWords, t)) return -1;
    }
    if (item.name === query || item.otherNames.indexOf(query) !== -1) return 0;
    if (item.name.indexOf(query) === 0) return 1;
    if (inName === terms.length) return 2;
    if (inName + inOther === terms.length) return 3;
    return 4;
  }

  function search(index, text) {
    var terms = words(text);
    if (!terms.length) return { terms: terms, hits: [] };
    var query = fold(text).trim();
    var hits = [];
    index.entries.forEach(function (item) {
      var s = score(item, terms, query);
      if (s >= 0) hits.push({ item: item, score: s });
    });
    hits.sort(function (a, b) {
      return a.score - b.score || a.item.rank - b.item.rank ||
        a.item.e.n.length - b.item.e.n.length || a.item.name.localeCompare(b.item.name);
    });
    return { terms: terms, hits: hits };
  }

  // Text with every word that starts with a term wrapped in mark.search-hit.
  function marked(text, terms) {
    var frag = document.createDocumentFragment();
    String(text).split(/([^\p{L}\p{N}]+)/u).forEach(function (part) {
      if (!part) return;
      var f = fold(part);
      var hit = /[\p{L}\p{N}]/u.test(part) && terms.some(function (t) { return f.indexOf(t) === 0; });
      if (hit) {
        var mark = document.createElement('mark');
        mark.className = 'search-hit';
        mark.textContent = part;
        frag.appendChild(mark);
      } else {
        frag.appendChild(document.createTextNode(part));
      }
    });
    return frag;
  }

  // About SNIPPET characters of text, starting a little before the first
  // matched word, cut at word boundaries.
  function snippet(text, terms) {
    var start = 0;
    var parts = text.split(/(\s+)/);
    var pos = 0;
    for (var i = 0; i < parts.length; i++) {
      var f = fold(parts[i]).replace(/^[^a-z0-9]+/, '');
      if (terms.some(function (t) { return f.indexOf(t) === 0; })) { start = pos; break; }
      pos += parts[i].length;
    }
    start = Math.max(0, start - 60);
    if (start > 0) start = text.indexOf(' ', start) + 1 || start;
    var end = Math.min(text.length, start + SNIPPET);
    if (end < text.length) end = text.lastIndexOf(' ', end) > start ? text.lastIndexOf(' ', end) : end;
    return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  }

  function plural(n) {
    return n.toLocaleString() + (n === 1 ? ' result' : ' results');
  }

  function resultItem(hit, terms, base, withText) {
    var e = hit.item.e;
    var li = document.createElement('li');
    var a = document.createElement('a');
    a.href = base + e.h;
    a.className = 'gf-search-name';
    a.appendChild(marked(e.n, terms));
    li.appendChild(a);
    if (e.w) {
      var what = document.createElement('span');
      what.className = 'gf-search-what';
      what.textContent = e.w;
      li.appendChild(what);
    }
    if (withText && e.d) {
      var line = document.createElement('span');
      line.className = 'search-snippet';
      line.appendChild(marked(snippet(e.d, terms), terms));
      li.appendChild(line);
    }
    return li;
  }

  function setup(root) {
    if (root.dataset.gfSearchReady) return;
    root.dataset.gfSearchReady = 'true';

    var mode = root.dataset.mode || 'box';
    var base = root.dataset.base || '';
    var input = root.querySelector('.gf-search-input');
    var form = root.querySelector('form');
    var count = root.querySelector('.gf-search-count');
    var status = root.querySelector('[data-gf-search-status]');
    var results = root.querySelector('[data-gf-search-results]');
    var empty = root.querySelector('[data-gf-search-empty]');
    var typing = null;
    var speaking = null;
    var index = null;
    // The results page can show one kind in full: ?q=smith&kind=person.
    var only = mode === 'page' ? new URLSearchParams(window.location.search).get('kind') : null;

    function resultsUrl(text, kind) {
      return root.dataset.results + '?q=' + encodeURIComponent(text) +
        (kind ? '&kind=' + encodeURIComponent(kind) : '');
    }

    function say(text) {
      clearTimeout(speaking);
      speaking = setTimeout(function () { status.textContent = text; }, 700);
    }

    function showCount(parts) {
      count.textContent = '';
      if (!parts) { count.hidden = true; return; }
      var strong = document.createElement('span');
      strong.className = 'gf-search-total';
      strong.textContent = parts[0];
      count.appendChild(strong);
      if (parts[1]) count.appendChild(document.createTextNode(' / ' + parts[1]));
      count.hidden = false;
    }

    function failed() {
      results.textContent = '';
      showCount(['Search could not load.']);
      var retry = document.createElement('a');
      retry.href = mode === 'page' ? window.location.href : resultsUrl(input.value.trim());
      retry.className = 'ms-2';
      retry.textContent = 'Try again';
      count.appendChild(retry);
      say('Search could not load.');
    }

    function clear() {
      results.textContent = '';
      showCount(null);
      if (empty) empty.hidden = true;
      status.textContent = '';
    }

    function drawBox(found) {
      var hits = found.hits;
      var list = document.createElement('ul');
      list.className = 'gf-search-list';
      hits.slice(0, BOX_LIMIT).forEach(function (hit) { list.appendChild(resultItem(hit, found.terms, base, false)); });
      results.appendChild(list);
      if (hits.length > BOX_LIMIT) {
        var more = document.createElement('p');
        more.className = 'gf-search-more';
        var link = document.createElement('a');
        link.href = resultsUrl(input.value.trim());
        link.textContent = 'All ' + plural(hits.length);
        more.appendChild(link);
        results.appendChild(more);
      }
    }

    function drawPage(found, kinds) {
      var text = input.value.trim();
      var groups = {};
      found.hits.forEach(function (hit) { (groups[hit.item.e.k] = groups[hit.item.e.k] || []).push(hit); });
      if (kinds.length === 1) {
        var back = document.createElement('p');
        var all = document.createElement('a');
        all.href = resultsUrl(text);
        all.textContent = 'All results for “' + text + '”';
        back.appendChild(all);
        results.appendChild(back);
      }
      kinds.forEach(function (kind) {
        var list = groups[kind.id];
        if (!list) return;
        var limit = kinds.length === 1 ? list.length : GROUP_LIMIT;
        var section = document.createElement('section');
        section.className = 'gf-search-group';
        var h2 = document.createElement('h2');
        h2.textContent = kind.name + ' (' + list.length.toLocaleString() + ')';
        section.appendChild(h2);
        var ol = document.createElement('ol');
        ol.className = 'gf-search-list gf-search-list-page';
        list.slice(0, limit).forEach(function (hit) { ol.appendChild(resultItem(hit, found.terms, base, true)); });
        section.appendChild(ol);
        if (list.length > limit) {
          var more = document.createElement('p');
          more.className = 'gf-search-more';
          var link = document.createElement('a');
          link.href = resultsUrl(text, kind.id);
          link.textContent = 'Show all ' + list.length.toLocaleString() + ' in ' + kind.name;
          more.appendChild(link);
          section.appendChild(more);
        }
        results.appendChild(section);
      });
    }

    function draw() {
      var text = input.value.trim();
      results.textContent = '';
      if (empty) empty.hidden = true;
      if (!text) { clear(); return; }
      var found = search(index, text);
      var matching = 'matching “' + text + '”';
      var kinds = index.kinds;
      if (mode === 'page' && only) {
        var one = index.kinds.filter(function (k) { return k.id === only; });
        if (one.length) {
          kinds = one;
          found.hits = found.hits.filter(function (hit) { return hit.item.e.k === only; });
          matching += ' / ' + one[0].name;
        }
      }
      if (!found.hits.length) {
        showCount(['0 results', matching]);
        if (empty) empty.hidden = false;
        say('0 results');
        return;
      }
      if (mode === 'page') {
        showCount([plural(found.hits.length), matching]);
        drawPage(found, kinds);
      } else {
        drawBox(found);
        showCount(found.hits.length > BOX_LIMIT
          ? ['Best ' + BOX_LIMIT + ' of ' + plural(found.hits.length), matching]
          : [plural(found.hits.length), matching]);
      }
      say(plural(found.hits.length));
    }

    function update(now) {
      clearTimeout(typing);
      if (mode === 'page') {
        var url = new URL(window.location.href);
        if (input.value.trim()) url.searchParams.set('q', input.value.trim());
        else url.searchParams.delete('q');
        window.history.replaceState(null, '', url);
      }
      if (!input.value.trim()) { clear(); return; }
      typing = setTimeout(function () {
        if (index) { draw(); return; }
        showCount(['Loading results…']);
        load(root.dataset.index).then(function (data) {
          index = data;
          draw();
        }, failed);
      }, now ? 0 : 150);
    }

    function links() {
      return Array.prototype.slice.call(results.querySelectorAll('a'));
    }

    input.addEventListener('input', function () { update(false); });

    input.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown') {
        var first = links()[0];
        if (first) { event.preventDefault(); first.focus(); }
      } else if (event.key === 'Escape') {
        input.value = '';
        update(true);
      }
    });

    results.addEventListener('keydown', function (event) {
      var all = links();
      var at = all.indexOf(document.activeElement);
      if (at === -1) return;
      if (event.key === 'ArrowDown' && at < all.length - 1) {
        event.preventDefault();
        all[at + 1].focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        (at === 0 ? input : all[at - 1]).focus();
      } else if (event.key === 'Escape') {
        input.value = '';
        input.focus();
        update(true);
      }
    });

    // The results page draws in place; a box opens the results page.
    form.addEventListener('submit', function (event) {
      if (mode === 'page') {
        event.preventDefault();
        update(true);
      } else if (!input.value.trim()) {
        event.preventDefault();
        input.focus();
      }
    });

    if (mode === 'page') {
      var q = new URLSearchParams(window.location.search).get('q');
      if (q) {
        input.value = q;
        update(true);
      }
      input.focus();
    }
  }

  function start() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-gf-search]'), setup);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
