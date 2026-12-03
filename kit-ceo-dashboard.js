// CEO Dashboard Builder for kit buyers (/kit-ceo-dashboard). The VA picks the client's key
// numbers, sets targets, previews the dashboard, downloads a ready-made spreadsheet (built in
// the browser with ExcelJS, loaded only when they click download) and gets the Claude prompts
// that write the weekly CEO summary from it. Nothing is sent anywhere.
(function () {
  'use strict';
  var KP = window.KitProfile;
  if (!KP) return;

  var PRESETS = [
    { g: 'Sales', items: [
      ['Revenue', '$', 'Higher', 'Stripe / QuickBooks'], ['New customers', '#', 'Higher', 'CRM'], ['Sales calls booked', '#', 'Higher', 'Calendar / Cal.com'],
      ['Proposals sent', '#', 'Higher', 'CRM'], ['Close rate', '%', 'Higher', 'CRM'], ['Pipeline value', '$', 'Higher', 'CRM'], ['Average sale', '$', 'Higher', 'Stripe / QuickBooks']] },
    { g: 'Marketing', items: [
      ['New leads', '#', 'Higher', 'Website forms / CRM'], ['Website visitors', '#', 'Higher', 'Google Analytics'], ['Email subscribers', '#', 'Higher', 'Email tool'],
      ['Social followers', '#', 'Higher', 'Instagram / LinkedIn'], ['Cost per lead', '$', 'Lower', 'Ads manager']] },
    { g: 'Cash', items: [
      ['Cash in bank', '$', 'Higher', 'Bank'], ['Overdue invoices', '$', 'Lower', 'QuickBooks'], ['Expenses', '$', 'Lower', 'QuickBooks'], ['Profit', '$', 'Higher', 'QuickBooks']] },
    { g: 'Operations', items: [
      ['Projects delivered', '#', 'Higher', 'Project tool'], ['Overdue tasks', '#', 'Lower', 'Asana / Trello'], ['Open support tickets', '#', 'Lower', 'Help desk / inbox'], ['Average reply time (hours)', 'hrs', 'Lower', 'Help desk / inbox']] },
    { g: 'Customers', items: [
      ['New reviews', '#', 'Higher', 'Google Business Profile'], ['Customer satisfaction', '%', 'Higher', 'Survey'], ['Refunds', '$', 'Lower', 'Stripe'], ['Repeat customers', '#', 'Higher', 'CRM']] }
  ];
  var DEFAULTS = ['Revenue', 'New leads', 'Sales calls booked', 'Cash in bank', 'Overdue invoices', 'Overdue tasks'];

  function preset(name) {
    for (var i = 0; i < PRESETS.length; i++) for (var j = 0; j < PRESETS[i].items.length; j++) if (PRESETS[i].items[j][0] === name) return PRESETS[i].items[j];
    return null;
  }
  function blankMetric(name) {
    var pr = preset(name) || [name || 'New metric', '#', 'Higher', ''];
    return { name: pr[0], unit: pr[1], dir: pr[2], source: pr[3], target: '', now: '', last: '', owner: '' };
  }
  function defaultConfig() { return { cadence: 'Weekly', metrics: DEFAULTS.map(blankMetric) }; }

  var cfg;
  function loadCfg() {
    var c = KP.getExtra('dashboard');
    cfg = c && c.metrics ? JSON.parse(JSON.stringify(c)) : defaultConfig();
  }
  function saveCfg() { KP.setExtra('dashboard', cfg); }

  var listEl = document.getElementById('db-metrics');
  var pickEl = document.getElementById('db-presets');
  var tilesEl = document.getElementById('db-tiles');
  var promptsEl = document.getElementById('db-prompts');
  var cadEl = document.getElementById('db-cadence');
  if (!listEl) return;

  function num(v) { if (v === '' || v == null) return null; var n = parseFloat(String(v).replace(/[$,%\s]/g, '')); return isNaN(n) ? null : n; }
  function fmt(v, unit) {
    if (v == null) return '–';
    if (unit === '$') return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
    if (unit === '%') return v.toLocaleString('en-US', { maximumFractionDigits: 1 }) + '%';
    if (unit === 'hrs') return v.toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' hrs';
    return v.toLocaleString('en-US', { maximumFractionDigits: 1 });
  }
  function status(m) {
    var v = num(m.now), t = num(m.target);
    if (v == null || t == null) return '';
    if (m.dir === 'Higher') return v >= t ? 'On track' : v >= t * 0.9 ? 'Watch' : 'Off track';
    return v <= t ? 'On track' : v <= t * 1.1 ? 'Watch' : 'Off track';
  }
  var period = function () { return cfg.cadence === 'Monthly' ? 'month' : 'week'; };

  function renderPresets() {
    var on = cfg.metrics.map(function (m) { return m.name; });
    pickEl.innerHTML = PRESETS.map(function (g) {
      return '<div class="db-pgroup"><p class="kp-group">' + g.g + '</p><div class="db-chips">' + g.items.map(function (it) {
        var sel = on.indexOf(it[0]) > -1;
        return '<button type="button" class="db-chip' + (sel ? ' on' : '') + '" aria-pressed="' + sel + '" data-name="' + KP.esc(it[0]) + '">' + (sel ? '✓ ' : '+ ') + KP.esc(it[0]) + '</button>';
      }).join('') + '</div></div>';
    }).join('');
    pickEl.querySelectorAll('.db-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        var name = b.getAttribute('data-name');
        var idx = cfg.metrics.map(function (m) { return m.name; }).indexOf(name);
        if (idx > -1) cfg.metrics.splice(idx, 1); else cfg.metrics.push(blankMetric(name));
        changed(true);
      });
    });
  }

  function renderList() {
    var per = period();
    listEl.innerHTML = cfg.metrics.map(function (m, i) {
      return '<div class="db-metric">' +
        '<div class="db-mhead"><input type="text" class="db-name" data-i="' + i + '" data-k="name" value="' + KP.esc(m.name) + '" aria-label="Metric name">' +
        '<button type="button" class="db-x" data-del="' + i + '" aria-label="Remove ' + KP.esc(m.name) + '">×</button></div>' +
        '<div class="db-grid">' +
        sel(i, 'unit', 'Unit', m.unit, [['$', '$ amount'], ['#', 'Number'], ['%', 'Percent'], ['hrs', 'Hours']]) +
        sel(i, 'dir', 'Better when', m.dir, [['Higher', 'Higher'], ['Lower', 'Lower']]) +
        inp(i, 'target', 'Target per ' + per, m.target, 'e.g. 12000') +
        inp(i, 'now', 'This ' + per, m.now, 'optional') +
        inp(i, 'last', 'Last ' + per, m.last, 'optional') +
        inp(i, 'source', 'Where it comes from', m.source, 'e.g. QuickBooks') +
        inp(i, 'owner', 'Who updates it', m.owner, 'e.g. VA, every Monday') +
        '</div></div>';
    }).join('') || '<p class="ft-hint">Pick at least one metric above.</p>';
    listEl.querySelectorAll('[data-k]').forEach(function (el) {
      el.addEventListener('input', function () {
        cfg.metrics[+el.getAttribute('data-i')][el.getAttribute('data-k')] = el.value;
        changed(false);
      });
      el.addEventListener('change', function () { if (el.getAttribute('data-k') === 'name') changed(true); });
    });
    listEl.querySelectorAll('[data-del]').forEach(function (b) {
      b.addEventListener('click', function () { cfg.metrics.splice(+b.getAttribute('data-del'), 1); changed(true); });
    });
  }
  function inp(i, k, label, v, ph) {
    return '<label class="ft-field">' + label + '<input type="text" data-i="' + i + '" data-k="' + k + '" value="' + KP.esc(v || '') + '" placeholder="' + KP.esc(ph) + '" autocomplete="off"></label>';
  }
  function sel(i, k, label, v, opts) {
    return '<label class="ft-field">' + label + '<select data-i="' + i + '" data-k="' + k + '">' + opts.map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('') + '</select></label>';
  }

  function renderTiles() {
    var P = KP.current();
    document.getElementById('db-title').textContent = (P.business || 'Your client') + ' · CEO dashboard';
    tilesEl.innerHTML = cfg.metrics.map(function (m) {
      var v = num(m.now), l = num(m.last), st = status(m);
      var ch = '', cls = '';
      if (v != null && l != null) {
        var d = v - l, good = m.dir === 'Higher' ? d >= 0 : d <= 0;
        cls = d === 0 ? '' : good ? ' good' : ' bad';
        ch = (d > 0 ? '▲ ' : d < 0 ? '▼ ' : '') + fmt(Math.abs(d), m.unit) + (l !== 0 ? ' (' + Math.round(d / Math.abs(l) * 100) + '%)' : '') + ' vs last ' + period();
      }
      return '<div class="db-tile"><p class="db-tname">' + KP.esc(m.name) + '</p><p class="db-tval">' + fmt(v, m.unit) + '</p>' +
        '<p class="db-tch' + cls + '">' + (ch || '&nbsp;') + '</p>' +
        '<p class="db-tfoot">' + (num(m.target) != null ? 'Target ' + fmt(num(m.target), m.unit) : 'No target yet') +
        (st ? ' <span class="db-st db-' + st.replace(' ', '-').toLowerCase() + '">' + st + '</span>' : '') + '</p></div>';
    }).join('');
  }

  // ---------- Prompts ----------
  function defs() {
    return cfg.metrics.map(function (m) {
      return '- ' + m.name + ' (' + unitWord(m.unit) + '): target ' + (m.target ? fmt(num(m.target), m.unit) : '[target]') + ' per ' + period() + ', better when ' + m.dir.toLowerCase() + '. Source: ' + (m.source || '[source]') + '. Updated by: ' + (m.owner || '[who]') + '.';
    }).join('\n');
  }
  function unitWord(u) { return u === '$' ? 'dollars' : u === '%' ? 'percent' : u === 'hrs' ? 'hours' : 'count'; }
  function numbersTable() {
    var rows = ['Metric | This ' + period() + ' | Last ' + period() + ' | Target', '--- | --- | --- | ---'];
    cfg.metrics.forEach(function (m) {
      rows.push(m.name + ' | ' + (m.now ? fmt(num(m.now), m.unit) : '[ ]') + ' | ' + (m.last ? fmt(num(m.last), m.unit) : '[ ]') + ' | ' + (m.target ? fmt(num(m.target), m.unit) : '[ ]'));
    });
    return rows.join('\n');
  }
  function buildPrompts() {
    var P = KP.current();
    var who = KP.firstName(P), biz = KP.val(P, 'business', 'business name');
    var per = period(), when = cfg.cadence === 'Monthly' ? 'the 1st of each month at 7:10am' : 'Mondays at 7:10am';
    var sheet = '"' + biz + ' CEO Dashboard" Google Sheet';
    return [
      { title: '1. Claude project instructions: CEO Dashboard Analyst', note: 'Projects → New project → "CEO Dashboard – ' + biz + '" → paste this under Instructions. Connect Google Drive so it can read the sheet.',
        text: '# CEO Dashboard Analyst\n\nYou turn ' + who + '\'s ' + cfg.cadence.toLowerCase() + ' numbers into a short, honest report on how the business is doing and what to do next.\n\n## The numbers\nThey live in the ' + sheet + ', tab "Data", one row per ' + per + '. The newest ' + per + ' is the last filled row.\n' + defs() + '\n\n## Status rules\n- On track: at or better than target.\n- Watch: within 10% of target.\n- Off track: more than 10% worse than target.\n\n## How to report\n- Lead with a 3-line summary ' + who + ' can read in 20 seconds.\n- Then a table: metric, this ' + per + ', last ' + per + ', change, target, status.\n- Explain each Watch or Off track number in one line, and say what would fix it.\n- Tie it to the goals: ' + KP.val(P, 'goals', 'top goals') + '\n- End with the 3 actions that matter most this ' + per + '.\n- Never invent or estimate a number. If one is missing, say which and leave it blank. Show your math for every change.\n\n---\n\n' + KP.profileText(P) },
      { title: '2. Scheduled task: the ' + cfg.cadence.toLowerCase() + ' CEO report', note: 'Type this in a chat in the project and approve the schedule ' + KP.esc(when) + '. Run it once by hand first.',
        text: 'Scheduled task: CEO report, ' + when + '.\n\nYou work for ' + KP.val(P, 'name', 'client') + ' at ' + biz + '. Read the "Data" tab of the ' + sheet + '. Compare the newest ' + per + ' with the one before and with these targets:\n' + defs() + '\n\nDeliver: (1) a 3-line summary; (2) a table: metric, this ' + per + ', last ' + per + ', change, target, status (On track = at or better than target, Watch = within 10%, Off track = worse); (3) one line on each Watch or Off track number and what would fix it; (4) 3 actions for ' + who + ' this ' + per + '. Under 350 words.\nNever invent a number. If the newest row is empty, say "The numbers for this ' + per + ' aren\'t in yet" and stop. Never change the sheet.' },
      { title: '3. One-off: write this ' + per + '\'s summary now', note: 'Uses the numbers you typed above. Paste into any Claude chat.',
        text: 'You work for ' + KP.val(P, 'name', 'client') + ' at ' + biz + ', ' + KP.val(P, 'what', 'what the business does') + '\nGoals: ' + KP.val(P, 'goals', 'top goals') + '\n\nHere are this ' + per + '\'s numbers:\n\n' + numbersTable() + '\n\nWrite ' + who + '\'s ' + cfg.cadence.toLowerCase() + ' CEO summary: a 3-line summary, the table with change and status (On track, Watch within 10%, Off track), one line on what drove each big change if the numbers show it, and 3 actions for this ' + per + '. Use only these numbers and show your math. Under 300 words.' },
      { title: '4. Have Claude draw the dashboard', note: 'Paste into Claude, then paste the "Data" tab (select it, copy). Claude builds an interactive dashboard you can share with ' + KP.esc(who) + '.',
        text: 'Build an interactive CEO dashboard for ' + biz + ' as an artifact from the data I paste below (one row per ' + per + ', newest at the bottom).\n\nMetrics and targets:\n' + defs() + '\n\nShow: a row of KPI tiles (latest value, change vs last ' + per + ' with a green or red arrow based on whether higher or lower is better, and the target with an On track / Watch / Off track badge); a line chart for each metric over time with its target as a dashed line; and a short "What to look at" box that names the 2 numbers most off target. Clean, calm design, readable on a phone. Use only the data given.\n\nData:\n[paste the Data tab here]' }
    ];
  }
  var prompts = [];
  function renderPrompts() {
    prompts = buildPrompts();
    promptsEl.innerHTML = prompts.map(function (s, i) {
      return '<div class="pb-sec"><div class="pb-sec-head"><h3>' + KP.esc(s.title) + '</h3><button type="button" class="btn btn-light btn-sm" data-copy="' + i + '">Copy</button></div>' +
        '<p class="ft-note" style="margin:4px 0 0">' + s.note + '</p><pre class="ft-prompt">' + KP.esc(s.text) + '</pre></div>';
    }).join('');
    promptsEl.querySelectorAll('[data-copy]').forEach(function (b) {
      b.addEventListener('click', function () { KP.copy(prompts[+b.getAttribute('data-copy')].text, b); });
    });
  }

  function changed(full) {
    saveCfg();
    if (full) { renderPresets(); renderList(); }
    renderTiles();
    renderPrompts();
  }

  // ---------- Spreadsheet ----------
  function loadExcel() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = '/vendor/exceljs.min.js';
      s.onload = function () { res(window.ExcelJS); };
      s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function colL(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function numFmt(u) { return u === '$' ? '"$"#,##0' : u === '%' ? '0.0"%"' : u === 'hrs' ? '0.0' : '#,##0'; }

  function periodStart(offset) {
    var d = new Date(); d.setHours(0, 0, 0, 0);
    if (cfg.cadence === 'Monthly') { d.setDate(1); d.setMonth(d.getMonth() + offset); }
    else { var day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day + offset * 7); }
    return d;
  }

  function buildWorkbook(ExcelJS) {
    var P = KP.current();
    var biz = (P.business || 'Client').trim();
    var per = period(), ROWS = cfg.cadence === 'Monthly' ? 24 : 52;
    var first = 3, last = first + ROWS - 1;
    var ink = 'FF1F2A37', teal = 'FF0F766E', cream = 'FFF7F3EC', line = 'FFE5DED3';
    var wb = new ExcelJS.Workbook();
    wb.creator = 'VirtualExpert.net CEO Dashboard Builder';

    var dash = wb.addWorksheet('Dashboard', { views: [{ showGridLines: false }], properties: { tabColor: { argb: teal } } });
    var data = wb.addWorksheet('Data', { views: [{ state: 'frozen', xSplit: 1, ySplit: 2 }] });
    var how = wb.addWorksheet('How to use', { views: [{ showGridLines: false }] });

    // Data tab
    data.getCell('A1').value = 'Add one row per ' + per + ', top to bottom, with no gaps. The Dashboard tab always shows the newest filled row.';
    data.getCell('A1').font = { italic: true, color: { argb: 'FF6B7280' } };
    var hdr = data.getRow(2);
    hdr.getCell(1).value = cfg.cadence === 'Monthly' ? 'Month' : 'Week starting';
    cfg.metrics.forEach(function (m, i) { hdr.getCell(i + 2).value = m.name + (m.unit === '$' ? ' ($)' : m.unit === '%' ? ' (%)' : m.unit === 'hrs' ? ' (hrs)' : ''); });
    hdr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hdr.eachCell(function (c) { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ink } }; c.alignment = { wrapText: true, vertical: 'middle' }; });
    hdr.height = 34;
    data.getColumn(1).width = 16;
    cfg.metrics.forEach(function (m, i) { data.getColumn(i + 2).width = Math.max(14, Math.min(26, m.name.length + 6)); data.getColumn(i + 2).numFmt = numFmt(m.unit); });
    var hasLast = cfg.metrics.some(function (m) { return num(m.last) != null; });
    var hasNow = cfg.metrics.some(function (m) { return num(m.now) != null; });
    var startOffset = hasLast ? -1 : 0;
    for (var r = first; r <= last; r++) {
      var cell = data.getCell('A' + r);
      if (r === first) cell.value = periodStart(startOffset);
      else cell.value = cfg.cadence === 'Monthly' ? { formula: 'EDATE(A' + (r - 1) + ',1)' } : { formula: 'A' + (r - 1) + '+7' };
      cell.numFmt = cfg.cadence === 'Monthly' ? 'mmm yyyy' : 'mmm d, yyyy';
      if ((r - first) % 2) data.getRow(r).eachCell({ includeEmpty: true }, function () {});
    }
    cfg.metrics.forEach(function (m, i) {
      var col = i + 2;
      if (hasLast && num(m.last) != null) data.getCell(first, col).value = num(m.last);
      if (hasNow && num(m.now) != null) data.getCell(hasLast ? first + 1 : first, col).value = num(m.now);
    });

    // Dashboard tab
    dash.mergeCells('A1:K1');
    dash.getCell('A1').value = biz + ' · CEO Dashboard';
    dash.getCell('A1').font = { size: 20, bold: true, color: { argb: ink } };
    dash.getRow(1).height = 32;
    dash.getCell('A2').value = 'Latest ' + per + ':';
    dash.getCell('A2').font = { color: { argb: 'FF6B7280' } };
    var firstCol = cfg.metrics.length ? 'B' : 'A';
    dash.getCell('B2').value = { formula: 'IFERROR(INDEX(Data!$A$' + first + ':$A$' + last + ',COUNT(Data!' + firstCol + '$' + first + ':' + firstCol + '$' + last + ')),"")' };
    dash.getCell('B2').numFmt = cfg.cadence === 'Monthly' ? 'mmmm yyyy' : 'mmm d, yyyy';
    dash.getCell('B2').font = { bold: true };
    dash.getCell('A2').alignment = { horizontal: 'left' };

    var heads = ['Metric', 'Target', 'Better when', 'This ' + per, 'Last ' + per, 'Change', 'Change %', 'Status', 'Source', 'Updated by'];
    var hr = dash.getRow(4);
    heads.forEach(function (h, i) { hr.getCell(i + 1).value = h; });
    hr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hr.height = 24;
    hr.eachCell(function (c) { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ink } }; c.alignment = { vertical: 'middle' }; });
    [28, 14, 12, 14, 14, 13, 11, 13, 24, 22].forEach(function (w, i) { dash.getColumn(i + 1).width = w; });

    cfg.metrics.forEach(function (m, i) {
      var r = 5 + i, L = colL(i + 2), rng = 'Data!' + L + '$' + first + ':' + L + '$' + last;
      var row = dash.getRow(r);
      row.getCell(1).value = { formula: 'Data!' + L + '2' };
      row.getCell(1).font = { bold: true };
      row.getCell(2).value = num(m.target) != null ? num(m.target) : null;
      row.getCell(3).value = m.dir;
      row.getCell(4).value = { formula: 'IF(COUNT(' + rng + ')>0,INDEX(' + rng + ',COUNT(' + rng + ')),"")' };
      row.getCell(5).value = { formula: 'IF(COUNT(' + rng + ')>1,INDEX(' + rng + ',COUNT(' + rng + ')-1),"")' };
      row.getCell(6).value = { formula: 'IF(AND(ISNUMBER(D' + r + '),ISNUMBER(E' + r + ')),D' + r + '-E' + r + ',"")' };
      row.getCell(7).value = { formula: 'IF(AND(ISNUMBER(D' + r + '),ISNUMBER(E' + r + ')),IF(E' + r + '=0,"",(D' + r + '-E' + r + ')/ABS(E' + r + ')),"")' };
      row.getCell(8).value = { formula: 'IF(OR(NOT(ISNUMBER(D' + r + ')),NOT(ISNUMBER(B' + r + '))),"",IF(C' + r + '="Higher",IF(D' + r + '>=B' + r + ',"On track",IF(D' + r + '>=B' + r + '*0.9,"Watch","Off track")),IF(D' + r + '<=B' + r + ',"On track",IF(D' + r + '<=B' + r + '*1.1,"Watch","Off track"))))' };
      row.getCell(9).value = m.source || '';
      row.getCell(10).value = m.owner || '';
      [2, 4, 5, 6].forEach(function (c) { row.getCell(c).numFmt = numFmt(m.unit); });
      row.getCell(7).numFmt = '0%';
      row.getCell(8).font = { bold: true };
      row.height = 22;
      row.eachCell({ includeEmpty: true }, function (c, n) {
        if (n > 10) return;
        c.border = { bottom: { style: 'thin', color: { argb: line } } };
        c.alignment = { vertical: 'middle' };
        if (i % 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cream } };
      });
    });
    var lastRow = 4 + cfg.metrics.length;
    if (cfg.metrics.length) {
      dash.dataValidations && cfg.metrics.forEach(function (m, i) {
        dash.getCell('C' + (5 + i)).dataValidation = { type: 'list', allowBlank: false, formulae: ['"Higher,Lower"'] };
      });
      dash.addConditionalFormatting({ ref: 'H5:H' + lastRow, rules: [
        { type: 'containsText', operator: 'containsText', text: 'On track', priority: 1, style: { font: { color: { argb: 'FF166534' }, bold: true }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFDCFCE7' } } } },
        { type: 'containsText', operator: 'containsText', text: 'Watch', priority: 2, style: { font: { color: { argb: 'FF92400E' }, bold: true }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEF3C7' } } } },
        { type: 'containsText', operator: 'containsText', text: 'Off track', priority: 3, style: { font: { color: { argb: 'FF991B1B' }, bold: true }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } } } }
      ] });
    }
    var nr = lastRow + 2;
    dash.getCell('A' + nr).value = 'On track = at or better than target. Watch = within 10% of target. Off track = more than 10% worse. Edit targets in column B. Add numbers on the Data tab.';
    dash.getCell('A' + nr).font = { italic: true, color: { argb: 'FF6B7280' } };
    dash.mergeCells('A' + nr + ':J' + nr);

    // How to use
    var steps = [
      ['How to use this dashboard', true],
      ['1. Upload it to Google Drive and open it with Google Sheets (File → Save as Google Sheets), or keep it in Excel.', false],
      ['2. Rename it "' + biz + ' CEO Dashboard" so the Claude prompts can find it.', false],
      ['3. Every ' + per + ', add one row on the Data tab. Fill rows in order with no gaps.', false],
      ['4. The Dashboard tab updates itself: latest ' + per + ', change, and On track / Watch / Off track.', false],
      ['5. In Claude, create the "CEO Dashboard" project with the instructions from the CEO Dashboard Builder, connect Google Drive, and schedule the report.', false],
      ['6. Check the first two reports against the sheet before you trust the schedule.', false],
      ['', false],
      ['Metric definitions', true]
    ];
    cfg.metrics.forEach(function (m) { steps.push([m.name + ': ' + unitWord(m.unit) + ', better when ' + m.dir.toLowerCase() + '. Source: ' + (m.source || '–') + '. Updated by: ' + (m.owner || '–') + '.', false]); });
    steps.push(['', false]);
    steps.push(['Made with the CEO Dashboard Builder from VirtualExpert.net', false]);
    how.getColumn(1).width = 120;
    steps.forEach(function (s, i) {
      var c = how.getCell('A' + (i + 1)); c.value = s[0]; c.alignment = { wrapText: true };
      if (s[1]) c.font = { bold: true, size: 14, color: { argb: ink } };
    });
    return wb;
  }

  document.getElementById('db-xlsx').addEventListener('click', function () {
    var btn = this, old = btn.textContent;
    if (!cfg.metrics.length) { alertMsg('Pick at least one metric first.'); return; }
    btn.textContent = 'Building…'; btn.disabled = true;
    loadExcel().then(function (ExcelJS) {
      return buildWorkbook(ExcelJS).xlsx.writeBuffer();
    }).then(function (buf) {
      KP.download(KP.slug(KP.current().business) + '-ceo-dashboard.xlsx', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      alertMsg('');
    }).catch(function () {
      alertMsg('The spreadsheet could not be built. Refresh the page and try again.');
    }).then(function () { btn.textContent = old; btn.disabled = false; });
  });
  function alertMsg(t) { var el = document.getElementById('db-msg'); if (el) el.textContent = t; }

  document.getElementById('db-add').addEventListener('click', function () {
    cfg.metrics.push(blankMetric('New metric')); changed(true);
    var names = listEl.querySelectorAll('.db-name'); if (names.length) { names[names.length - 1].focus(); names[names.length - 1].select(); }
  });
  cadEl.addEventListener('change', function () { cfg.cadence = cadEl.value; changed(true); });

  KP.mount(document.getElementById('kp-root'));
  function init() { loadCfg(); cadEl.value = cfg.cadence; renderPresets(); renderList(); renderTiles(); renderPrompts(); }
  KP.onChange(function () {
    var c = KP.getExtra('dashboard');
    if (!c || c !== cfg) { init(); }
  });
  init();
  window.__kitDashboard = { buildWorkbook: buildWorkbook, loadExcel: loadExcel };
})();
