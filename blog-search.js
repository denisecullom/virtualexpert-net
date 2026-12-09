/* Search box on /blog.
   Filters the article cards as you type. It matches each card's own title and
   summary right away, and once /blog/search-index.json has loaded (on the first
   focus or keystroke) it also matches the article's headings and body words.
   Results are sorted best match first; clearing the box restores the list.
   The search can be linked: /blog?q=pricing */
(function () {
  var form = document.getElementById('blog-search');
  var input = document.getElementById('blog-search-input');
  var list = document.querySelector('.article-list');
  var status = document.getElementById('blog-search-status');
  var empty = document.getElementById('blog-search-empty');
  if (!form || !input || !list) return;

  var cards = Array.prototype.slice.call(list.querySelectorAll(':scope > li'));
  var original = cards.slice();
  var index = {};
  var loading = null;

  function norm(s) {
    return (s || '').toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[‘’]/g, "'");
  }
  function pathOf(href) {
    try { return new URL(href, location.origin).pathname.replace(/\.html$/, '').replace(/\/$/, ''); }
    catch (e) { return href; }
  }

  cards.forEach(function (li) {
    var a = li.querySelector('h2 a');
    var h2 = li.querySelector('h2');
    var p = li.querySelector('p:not(.article-meta)');
    li._key = a ? pathOf(a.getAttribute('href')) : '';
    li._title = norm(h2 ? h2.textContent : '');
    li._summary = norm(p ? p.textContent : '');
  });

  function loadIndex() {
    if (loading) return loading;
    loading = fetch('/blog/search-index.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (items) {
        items.forEach(function (it) {
          index[pathOf(it.url)] = {
            title: norm(it.title),
            desc: norm(it.description),
            heads: norm((it.headings || []).join(' | ')),
            words: ' ' + norm(it.words) + ' '
          };
        });
        if (input.value.trim()) run();
      })
      .catch(function () {});
    return loading;
  }

  function score(li, terms) {
    var ix = index[li._key] || {};
    var total = 0;
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i], s = 0;
      if (li._title.indexOf(t) > -1 || (ix.title && ix.title.indexOf(t) > -1)) s += 10;
      if (li._summary.indexOf(t) > -1) s += 5;
      if (ix.desc && ix.desc.indexOf(t) > -1) s += 4;
      if (ix.heads && ix.heads.indexOf(t) > -1) s += 3;
      if (ix.words && ix.words.indexOf(' ' + t) > -1) s += 1;
      if (!s) return 0; // every word has to match somewhere
      total += s;
    }
    return total;
  }

  var timer = null;
  function run() {
    var q = norm(input.value).trim();
    var terms = q.split(/[^a-z0-9'\-]+/).filter(function (t) { return t.length > 1; });
    if (!q || !terms.length) {
      original.forEach(function (li) { li.hidden = false; list.appendChild(li); });
      status.textContent = '';
      empty.hidden = true;
      return;
    }
    var hits = [];
    original.forEach(function (li, i) {
      var s = score(li, terms);
      li.hidden = !s;
      if (s) hits.push({ li: li, s: s, i: i });
    });
    hits.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
    hits.forEach(function (h) { list.appendChild(h.li); });
    status.textContent = hits.length === 1 ? '1 article found' : hits.length + ' articles found';
    empty.hidden = hits.length > 0;
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (window.gtag) window.gtag('event', 'search', { search_term: input.value.trim(), results: hits.length });
    }, 1200);
  }

  function syncUrl() {
    var v = input.value.trim();
    var url = location.pathname + (v ? '?q=' + encodeURIComponent(v) : '') + location.hash;
    history.replaceState(null, '', url);
  }

  form.hidden = false;
  input.addEventListener('focus', loadIndex);
  input.addEventListener('input', function () { loadIndex(); run(); syncUrl(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); input.blur(); });
  form.addEventListener('reset', function () { setTimeout(function () { run(); syncUrl(); input.focus(); }, 0); });
  var clearLink = document.getElementById('blog-search-clear');
  if (clearLink) clearLink.addEventListener('click', function (e) { e.preventDefault(); form.reset(); });

  var start = new URLSearchParams(location.search).get('q');
  if (start) { input.value = start; run(); loadIndex(); }
})();
