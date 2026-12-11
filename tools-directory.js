// /tools AI tools directory: search box, category chips, free-plan and VA-pick filters.
// Cards carry data-cat, data-price, data-pick and data-search (lowercase text to match).
(function () {
  var q = document.getElementById('td-q');
  if (!q) return;
  var cards = [].slice.call(document.querySelectorAll('.td-card'));
  var sections = [].slice.call(document.querySelectorAll('.td-section'));
  var chips = [].slice.call(document.querySelectorAll('.td-search .chip'));
  var free = document.getElementById('td-free');
  var picks = document.getElementById('td-picks');
  var status = document.getElementById('td-status');
  var empty = document.getElementById('td-empty');
  var cat = 'all';
  var timer;

  function apply() {
    var words = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    var shown = 0;
    cards.forEach(function (c) {
      var ok = (cat === 'all' || c.dataset.cat === cat) &&
        (!free.checked || c.dataset.price === 'free') &&
        (!picks.checked || c.dataset.pick === '1') &&
        words.every(function (w) { return c.dataset.search.indexOf(w) !== -1; });
      c.hidden = !ok;
      if (ok) shown++;
    });
    sections.forEach(function (s) { s.hidden = !s.querySelector('.td-card:not([hidden])'); });
    empty.hidden = shown > 0;
    var filtered = words.length || cat !== 'all' || free.checked || picks.checked;
    status.textContent = filtered ? shown + (shown === 1 ? ' tool' : ' tools') + ' shown' : '';
    if (words.length) {
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (typeof gtag === 'function') gtag('event', 'search', { search_term: q.value.trim(), page: 'tools' });
      }, 1200);
    }
  }

  function setCat(c) {
    cat = c;
    chips.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.cat === c ? 'true' : 'false'); });
    apply();
  }

  chips.forEach(function (b) { b.addEventListener('click', function () { setCat(b.dataset.cat); }); });
  q.addEventListener('input', apply);
  free.addEventListener('change', apply);
  picks.addEventListener('change', apply);
  q.form.addEventListener('reset', function () { setTimeout(apply, 0); });
  document.getElementById('td-reset').addEventListener('click', function (e) {
    e.preventDefault();
    q.value = ''; free.checked = false; picks.checked = false; setCat('all');
  });
  // Deep link: /tools#meetings opens that category
  var h = location.hash.slice(1);
  if (h && chips.some(function (b) { return b.dataset.cat === h; })) setCat(h);
})();
