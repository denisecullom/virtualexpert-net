/* Search box on /blog.
   Filters the article cards as you type. It matches each card's own title and
   summary right away, and once /blog/search-index.json has loaded (on the first
   focus or keystroke) it also matches the article's headings and body words.
   Results are sorted best match first; clearing the box restores the list.
   Category chips (#blog-topics) narrow the list too. Each card carries
   data-category (clients | client-work | start | tools; space-separate for more
   than one) and gets small category tags. Search and category work together,
   and both can be linked: /blog?topic=clients&q=pricing */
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
  var topicsBox = document.getElementById('blog-topics');
  var chips = topicsBox ? Array.prototype.slice.call(topicsBox.querySelectorAll('.chip')) : [];
  var labels = {};
  chips.forEach(function (c) { labels[c.getAttribute('data-topic')] = c.textContent; });
  var topic = 'all';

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
    li._cats = (li.getAttribute('data-category') || '').split(/\s+/).filter(function (c) { return labels[c]; });
    if (li._cats.length) {
      var tags = document.createElement('p');
      tags.className = 'post-tags';
      li._cats.forEach(function (c) {
        var t = document.createElement('button');
        t.type = 'button';
        t.className = 'post-tag';
        t.setAttribute('data-topic', c);
        t.textContent = labels[c];
        t.title = 'Show all ' + labels[c] + ' articles';
        tags.appendChild(t);
      });
      var meta = li.querySelector('.article-meta');
      if (meta) meta.parentNode.insertBefore(tags, meta.nextSibling); else li.insertBefore(tags, li.firstChild);
    }
  });

  // Show how many articles each category has.
  chips.forEach(function (c) {
    var k = c.getAttribute('data-topic');
    var n = k === 'all' ? cards.length : cards.filter(function (li) { return li._cats.indexOf(k) > -1; }).length;
    if (k !== 'all' && !n) c.hidden = true;
    var span = document.createElement('span');
    span.className = 'chip-count';
    span.textContent = n;
    c.appendChild(document.createTextNode(' '));
    c.appendChild(span);
  });

  function inTopic(li) { return topic === 'all' || li._cats.indexOf(topic) > -1; }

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
    chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-topic') === topic)); });
    if (!q || !terms.length) {
      var shown = 0;
      original.forEach(function (li) { var ok = inTopic(li); li.hidden = !ok; if (ok) shown++; list.appendChild(li); });
      status.textContent = topic === 'all' ? '' : (shown === 1 ? '1 article in ' : shown + ' articles in ') + labels[topic];
      empty.hidden = shown > 0;
      return;
    }
    var hits = [];
    original.forEach(function (li, i) {
      var s = inTopic(li) ? score(li, terms) : 0;
      li.hidden = !s;
      if (s) hits.push({ li: li, s: s, i: i });
    });
    hits.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
    hits.forEach(function (h) { list.appendChild(h.li); });
    status.textContent = (hits.length === 1 ? '1 article found' : hits.length + ' articles found') +
      (topic === 'all' ? '' : ' in ' + labels[topic]);
    empty.hidden = hits.length > 0;
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (window.gtag) window.gtag('event', 'search', { search_term: input.value.trim(), results: hits.length });
    }, 1200);
  }

  function syncUrl() {
    var p = new URLSearchParams();
    if (topic !== 'all') p.set('topic', topic);
    var v = input.value.trim();
    if (v) p.set('q', v);
    var qs = p.toString();
    var url = location.pathname + (qs ? '?' + qs : '') + location.hash;
    history.replaceState(null, '', url);
  }

  form.hidden = false;
  input.addEventListener('focus', loadIndex);
  input.addEventListener('input', function () { loadIndex(); run(); syncUrl(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); input.blur(); });
  form.addEventListener('reset', function () { setTimeout(function () { run(); syncUrl(); input.focus(); }, 0); });
  var clearLink = document.getElementById('blog-search-clear');
  if (clearLink) clearLink.addEventListener('click', function (e) { e.preventDefault(); topic = 'all'; form.reset(); });

  function pickTopic(t) {
    topic = labels[t] ? t : 'all';
    run(); syncUrl();
    if (window.gtag) window.gtag('event', 'blog_topic_filter', { topic: topic });
  }
  if (topicsBox) topicsBox.addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (b) pickTopic(b.getAttribute('data-topic'));
  });
  list.addEventListener('click', function (e) {
    var b = e.target.closest('.post-tag');
    if (!b) return;
    pickTopic(b.getAttribute('data-topic'));
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  var params = new URLSearchParams(location.search);
  if (labels[params.get('topic')]) topic = params.get('topic');
  var start = params.get('q');
  if (start) input.value = start;
  if (start || topic !== 'all') { run(); if (start) loadIndex(); }
})();
