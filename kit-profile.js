// Client business questionnaire for the kit buyer tools (/kit-tools, /kit-prompt-builder,
// /kit-ceo-dashboard). The VA fills it in once per client. Answers are saved in this
// browser only (localStorage) and fill in every prompt the tools generate. Nothing is sent
// anywhere.
(function () {
  'use strict';

  var KEY = 've_kit_clients_v1';
  var ACTIVE = 've_kit_active_client_v1';

  // The questionnaire. "group" makes the headings; "rows" sets textarea height.
  var FIELDS = [
    { group: 'The client' },
    { id: 'name', label: "Client's name", ph: 'e.g. Maria Lopez' },
    { id: 'role', label: 'Their role', ph: 'e.g. owner, founder, managing partner' },
    { id: 'business', label: 'Business name', ph: 'e.g. Studio M Interiors' },
    { id: 'website', label: 'Website', ph: 'e.g. studiom.com', optional: true },
    { group: 'The business' },
    { id: 'what', label: 'What the business does, in one or two sentences', ph: 'e.g. A two-person interior design studio in Austin that redesigns kitchens and living rooms for families.', rows: 2 },
    { id: 'offers', label: 'What they sell, with prices if you know them', ph: 'e.g. Design consults ($350), full-room design ($4,500+), a $49 online style guide', rows: 2 },
    { id: 'customers', label: 'Who their customers are', ph: 'e.g. Busy homeowners in their 30s-50s renovating for the first time', rows: 2 },
    { id: 'location', label: 'Where they work, and their time zone', ph: 'e.g. Austin, Texas (Central time), clients across Texas' },
    { id: 'size', label: 'Team size and who does what', ph: 'e.g. Maria (owner, design), Jo (project manager), plus me as VA', optional: true },
    { id: 'goals', label: 'Their top goals for the next 90 days', ph: 'e.g. Book 6 full-room projects, cut email time in half, launch a newsletter', rows: 2 },
    { group: 'How they sound' },
    { id: 'tone', label: 'Tone', type: 'select', options: ['Warm and friendly', 'Direct and clear', 'Polished and formal', 'Upbeat and energetic', 'Calm and reassuring'] },
    { id: 'voice', label: 'Three things about how they write', ph: 'e.g. Short sentences. First names only. Never uses exclamation marks.', rows: 2 },
    { id: 'signoff', label: 'How they sign off', ph: 'e.g. Best, Maria' },
    { id: 'words', label: 'Words or phrases they use, or never use', ph: 'e.g. Says "your home", never "your project". Never says "cheap".', optional: true, rows: 2 },
    { group: 'Tools they use' },
    { id: 'ai', label: 'AI assistant', type: 'select', options: ['Claude', 'ChatGPT', 'Both'] },
    { id: 'email', label: 'Email and calendar', ph: 'e.g. Gmail and Google Calendar' },
    { id: 'tools', label: 'Other tools', ph: 'e.g. QuickBooks, Instagram, Squarespace, HoneyBook, Google Drive', rows: 2 },
    { group: 'Rules' },
    { id: 'vip', label: 'People and topics to always flag', ph: 'e.g. Her accountant Dan, any client named in the Projects sheet, "refund", "deadline"', rows: 2 },
    { id: 'never', label: 'Things AI must never do or say for this client', ph: 'e.g. Never quote prices. Never promise dates. Never mention other clients by name.', rows: 2 },
    { id: 'extra', label: 'Anything else the AI should know', ph: 'e.g. The busy season is March to June. She is on vacation Dec 20 - Jan 3.', optional: true, rows: 2 }
  ];

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function save(all) {
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* private mode: still works for this visit */ }
  }
  function getActiveId() {
    try { return localStorage.getItem(ACTIVE) || ''; } catch (e) { return ''; }
  }
  function setActiveId(id) {
    try { localStorage.setItem(ACTIVE, id); } catch (e) {}
  }

  var clients = load();
  var activeId = getActiveId();
  if (!clients[activeId]) {
    var ids = Object.keys(clients);
    activeId = ids.length ? ids[0] : 'c' + Date.now();
    if (!clients[activeId]) clients[activeId] = {};
  }
  var listeners = [];

  function current() { return clients[activeId] || {}; }

  // Value or a [placeholder] the VA fills in later.
  function val(p, id, fallback) {
    var v = (p[id] || '').trim();
    return v || '[' + (fallback || id) + ']';
  }

  // The reusable business profile, written to paste into a Claude project's instructions
  // (or upload as a file called business-profile.md).
  function profileText(p) {
    p = p || current();
    var biz = val(p, 'business', 'business name');
    var lines = [];
    lines.push('# Business profile: ' + biz);
    lines.push('');
    lines.push('## Who you work for');
    lines.push('- Client: ' + val(p, 'name', 'client name') + ', ' + val(p, 'role', 'role') + ' at ' + biz + (p.website ? ' (' + p.website.trim() + ')' : ''));
    lines.push('- What the business does: ' + val(p, 'what', 'what the business does'));
    lines.push('- What they sell: ' + val(p, 'offers', 'products and services, with prices'));
    lines.push('- Customers: ' + val(p, 'customers', 'who their customers are'));
    lines.push('- Location and time zone: ' + val(p, 'location', 'location and time zone'));
    if (p.size) lines.push('- Team: ' + p.size.trim());
    lines.push('- Goals for the next 90 days: ' + val(p, 'goals', 'top goals'));
    lines.push('');
    lines.push('## How ' + firstName(p) + ' sounds');
    lines.push('- Tone: ' + (p.tone || 'Warm and friendly').toLowerCase());
    lines.push('- Voice rules: ' + val(p, 'voice', 'three things about how they write'));
    if (p.words) lines.push('- Words: ' + p.words.trim());
    lines.push('- Sign-off: ' + val(p, 'signoff', 'sign-off'));
    lines.push('');
    lines.push('## Tools');
    lines.push('- AI assistant: ' + (p.ai || 'Claude'));
    lines.push('- Email and calendar: ' + val(p, 'email', 'email and calendar'));
    lines.push('- Other tools: ' + val(p, 'tools', 'other tools'));
    lines.push('');
    lines.push('## Always flag');
    lines.push('- ' + val(p, 'vip', 'people and topics to always flag'));
    lines.push('- Anything about money, contracts, legal issues, complaints or deadlines.');
    lines.push('');
    lines.push('## Rules');
    lines.push('- Draft only. Never send, post, publish, pay, delete or change anything unless ' + firstName(p) + ' or their VA approves it first.');
    lines.push("- Don't guess. If you don't know a fact, write [NEEDS ANSWER] and keep going.");
    lines.push("- Never invent numbers, quotes, reviews, client stories or results.");
    if ((p.never || '').trim()) lines.push('- ' + p.never.trim());
    if ((p.extra || '').trim()) { lines.push(''); lines.push('## Good to know'); lines.push('- ' + p.extra.trim()); }
    return lines.join('\n');
  }

  function firstName(p) {
    var n = ((p || current()).name || '').trim();
    return n ? n.split(/\s+/)[0] : '[client]';
  }

  function completeness(p) {
    p = p || current();
    var req = FIELDS.filter(function (f) { return f.id && !f.optional && f.type !== 'select'; });
    var done = req.filter(function (f) { return (p[f.id] || '').trim(); }).length;
    return { done: done, total: req.length };
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  function clientLabel(p, id) {
    return (p.business || p.name || '').trim() || 'New client';
  }

  // Render the questionnaire into an element. Calls onChange(profile) after each edit.
  function mount(root) {
    if (!root) return;
    var html = '';
    html += '<div class="kp-bar">';
    html += '<label class="ft-field kp-pick">Client <select id="kp-client"></select></label>';
    html += '<button type="button" class="btn btn-ghost btn-sm" id="kp-new">+ New client</button>';
    html += '<button type="button" class="btn btn-ghost btn-sm" id="kp-del">Delete</button>';
    html += '</div>';
    html += '<p class="ft-hint" id="kp-status"></p>';
    html += '<details class="kp-q" id="kp-details"><summary>Business questionnaire <span id="kp-count"></span></summary><div class="ft-fields kp-fields">';
    FIELDS.forEach(function (f) {
      if (f.group) { html += '<p class="kp-group">' + esc(f.group) + '</p>'; return; }
      html += '<label class="ft-field">' + esc(f.label) + (f.optional ? ' <small>Optional</small>' : '');
      if (f.type === 'select') {
        html += '<select data-kp="' + f.id + '">' + f.options.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select>';
      } else if (f.rows) {
        html += '<textarea data-kp="' + f.id + '" rows="' + f.rows + '" placeholder="' + esc(f.ph) + '"></textarea>';
      } else {
        html += '<input type="text" data-kp="' + f.id + '" autocomplete="off" placeholder="' + esc(f.ph) + '">';
      }
      html += '</label>';
    });
    html += '</div></details>';
    root.innerHTML = html;

    var sel = root.querySelector('#kp-client');
    var inputs = root.querySelectorAll('[data-kp]');
    var details = root.querySelector('#kp-details');

    function fillSelect() {
      sel.innerHTML = Object.keys(clients).map(function (id) {
        return '<option value="' + id + '"' + (id === activeId ? ' selected' : '') + '>' + esc(clientLabel(clients[id], id)) + '</option>';
      }).join('');
    }
    function fillInputs() {
      var p = current();
      inputs.forEach(function (el) {
        var id = el.getAttribute('data-kp');
        if (el.tagName === 'SELECT') el.value = p[id] || el.options[0].value;
        else el.value = p[id] || '';
      });
      status();
    }
    function status() {
      var c = completeness();
      root.querySelector('#kp-count').textContent = '(' + c.done + ' of ' + c.total + ' answered)';
      root.querySelector('#kp-status').textContent = c.done < c.total
        ? 'Answer the questionnaire once per client. Every prompt below fills itself in from it. Blanks show up as [brackets] for you to fill.'
        : 'Saved in this browser. Every prompt below uses these answers.';
    }
    function changed() {
      listeners.forEach(function (fn) { fn(current()); });
    }

    inputs.forEach(function (el) {
      el.addEventListener('input', function () {
        clients[activeId] = clients[activeId] || {};
        clients[activeId][el.getAttribute('data-kp')] = el.value;
        save(clients);
        if (el.getAttribute('data-kp') === 'business' || el.getAttribute('data-kp') === 'name') {
          var opt = sel.querySelector('option[value="' + activeId + '"]');
          if (opt) opt.textContent = clientLabel(clients[activeId]);
        }
        status();
        changed();
      });
      el.addEventListener('change', function () { el.dispatchEvent(new Event('input')); });
    });
    sel.addEventListener('change', function () {
      activeId = sel.value; setActiveId(activeId); fillInputs(); changed();
    });
    root.querySelector('#kp-new').addEventListener('click', function () {
      activeId = 'c' + Date.now(); clients[activeId] = {}; save(clients); setActiveId(activeId);
      fillSelect(); fillInputs(); details.open = true; changed();
      var first = root.querySelector('[data-kp="name"]'); if (first) first.focus();
    });
    root.querySelector('#kp-del').addEventListener('click', function () {
      var label = clientLabel(current());
      if (!window.confirm('Delete the saved answers for ' + label + ' from this browser?')) return;
      delete clients[activeId];
      var ids = Object.keys(clients);
      activeId = ids.length ? ids[0] : 'c' + Date.now();
      if (!clients[activeId]) clients[activeId] = {};
      save(clients); setActiveId(activeId); fillSelect(); fillInputs(); changed();
    });

    fillSelect();
    fillInputs();
    if (completeness().done < 3) details.open = true;
    setActiveId(activeId);
  }

  // Copy text to the clipboard and flash the button label.
  function copy(text, btn) {
    function done() {
      if (!btn) return;
      var old = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = old; }, 1400);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(ta);
    }
  }

  function download(name, text, type) {
    var blob = text instanceof Blob ? text : new Blob([text], { type: type || 'text/markdown;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function slug(s) {
    return String(s || 'client').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'client';
  }

  // Small per-client storage for the other tools (e.g. dashboard metrics).
  function getExtra(key) { var p = current(); return p['_' + key]; }
  function setExtra(key, value) {
    clients[activeId] = clients[activeId] || {};
    clients[activeId]['_' + key] = value;
    save(clients);
  }

  window.KitProfile = {
    mount: mount,
    current: current,
    val: val,
    firstName: firstName,
    profileText: profileText,
    onChange: function (fn) { listeners.push(fn); },
    copy: copy,
    download: download,
    slug: slug,
    esc: esc,
    getExtra: getExtra,
    setExtra: setExtra
  };
})();
