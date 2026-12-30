(() => {
  'use strict';
  const endpoint = 'https://naveen-dse-visitor-counts.keen-drum-1452.chatgpt.site/daily';
  const sites = ['alumni', 'personal'];
  const names = { alumni: 'DSE alumni directory', personal: 'Personal website' };
  const $ = selector => document.querySelector(selector);
  const bySite = site => document.querySelector('[data-site="' + site + '"]');
  const fmt = n => n.toLocaleString('en-IN');
  const dayMs = 86400000;
  const date = day => new Date(day).toLocaleDateString('en-GB',
    { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const validDay = day => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day));
  const validCount = n => Number.isSafeInteger(n) && n >= 0;
  const selectedRange = new URLSearchParams(location.search).get('period');
  let range = ['7', 'all'].includes(selectedRange) ? selectedRange : '30';
  let data;
  let timer;

  function cell(row, text, scope, span = 1) {
    const el = document.createElement(scope ? 'th' : 'td');
    el.textContent = text;
    if (scope) el.scope = scope;
    if (span > 1) el.colSpan = span;
    row.append(el);
    return el;
  }

  function render(keepScroll = false) {
    if (!data) return;
    const site = location.hash.slice(1);
    const columns = sites.includes(site) ? [site] : sites;
    const both = columns.length === 2;
    const title = both ? 'Both sites' : names[site];
    document.title = 'Website visits | ' + title;
    $('#compare').hidden = both;
    for (const id of sites) {
      const panel = bySite(id);
      if (id === site) panel.setAttribute('aria-current', 'page');
      else panel.removeAttribute('aria-current');
      const values = panel.querySelectorAll('dd');
      values[0].textContent = fmt(data.byId[id].get(data.day)?.visits ?? 0);
      values[1].textContent = fmt(data.total[id]);
    }
    for (const button of document.querySelectorAll('[data-days]')) {
      button.setAttribute('aria-pressed', String(button.dataset.days === range));
    }

    const scrollTop = keepScroll === true ? $('.history').scrollTop : 0;
    const table = $('table');
    table.classList.toggle('paired', both);
    table.setAttribute('aria-label', 'Daily counts for ' + title);
    const head = $('thead');
    head.replaceChildren();
    if (both) {
      const top = head.insertRow();
      cell(top, 'Date · IST', 'col').rowSpan = 2;
      cell(top, 'DSE directory', 'colgroup', 2);
      cell(top, 'Personal site', 'colgroup', 2);
    }
    const sub = head.insertRow();
    if (!both) cell(sub, 'Date · IST', 'col');
    for (const id of columns) {
      cell(sub, 'Visits', 'col');
      cell(sub, 'Unique IPs', 'col');
    }

    const body = $('tbody');
    const foot = $('tfoot');
    body.replaceChildren();
    foot.replaceChildren();
    const first = data.rows.filter(r => columns.includes(r.site)).map(r => r.day).sort()[0];
    const totals = columns.map(() => [0, 0]);
    // Missing dates after a site's first observation have zero visits.
    // Dates before then have no observation and remain blank.
    for (let t = Date.parse(data.day); first && t >= Date.parse(first); t -= dayMs) {
      if (range !== 'all' && body.rows.length >= Number(range)) break;
      const day = new Date(t).toISOString().slice(0, 10);
      const tr = body.insertRow();
      cell(tr, date(day), 'row');
      columns.forEach((id, i) => {
        const item = data.byId[id].get(day);
        const known = data.start[id] && day >= data.start[id];
        ['visits', 'ips'].forEach((key, j) => {
          const n = item?.[key] ?? 0;
          cell(tr, known ? fmt(n) : '—');
          totals[i][j] += n;
        });
      });
    }
    if (body.rows.length > 1) {
      const tr = foot.insertRow();
      cell(tr, 'Period total', 'row');
      totals.forEach(([visits]) => {
        cell(tr, fmt(visits));
        // The same address can occur on multiple days. It cannot be
        // deduplicated across dates with daily anonymous counts.
        cell(tr, '—').title = 'Unique IP addresses are counted separately each day.';
      });
    }
    table.hidden = !first;
    $('.history').scrollTop = scrollTop;
    $('#start').textContent = first ? 'Daily records begin on ' + date(first) + '.' : 'No visits recorded yet.';
    $('#report').hidden = false;
  }

  function preference() {
    let excluded = false;
    try { excluded = localStorage.getItem('nk-exclude-visits') === 'yes'; } catch {}
    $('#preference').textContent = excluded ? 'Your visits are excluded on this browser' : 'Manage my visits';
  }

  // A temporary connection failure must not replace the last good report.
  async function getHistory() {
    for (const delay of [0, 750, 2000]) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      try {
        const response = await fetch(endpoint, {
          cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
          signal: window.AbortSignal?.timeout?.(8000)
        });
        if (response.ok) return response;
        if (response.status === 429 || response.status === 403) break;
      } catch {
        if (navigator.onLine === false) break;
      }
    }
    throw new Error('Daily counts are unavailable');
  }

  async function refresh() {
    if ($('#refresh').disabled) return;
    clearTimeout(timer);
    $('#refresh').disabled = true;
    try {
      const response = await getHistory();
      const { day, now, rows } = await response.json();
      if (!validDay(day) || !Number.isSafeInteger(now) || !Array.isArray(rows)) throw new Error();
      const byId = { personal: new Map(), alumni: new Map() };
      const total = { personal: 0, alumni: 0 };
      const start = {};
      for (const item of rows) {
        const id = item.site;
        if (!sites.includes(id) || !validDay(item.day) || item.day > day ||
            !validCount(item.visits) || !validCount(item.ips) || byId[id].has(item.day)) throw new Error();
        byId[id].set(item.day, item);
        total[id] += item.visits;
        if (!start[id] || item.day < start[id]) start[id] = item.day;
      }
      data = { day, rows, byId, total, start };
      $('#stamp').dateTime = new Date(now).toISOString();
      $('#stamp').textContent = date(day) + ' · ' + new Date(now).toLocaleTimeString('en-GB', {
        hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata'
      }) + ' IST';
      $('#status').hidden = true;
      render(true);
    } catch {
      $('#status').hidden = false;
      $('#status').textContent = data ? 'Showing the last available figures. Select Refresh to try again.'
        : 'The visit report is temporarily unavailable. Select Refresh to try again.';
    } finally {
      $('#refresh').disabled = false;
      if (!document.hidden) timer = setTimeout(refresh, 60000);
    }
  }

  for (const button of document.querySelectorAll('[data-days]')) {
    button.addEventListener('click', () => {
      range = button.dataset.days;
      const query = range === '30' ? '' : '?period=' + range;
      history.replaceState(null, '', location.pathname + query + location.hash);
      render();
    });
  }
  $('#refresh').addEventListener('click', refresh);
  window.addEventListener('hashchange', render);
  window.addEventListener('storage', preference);
  window.addEventListener('pageshow', preference);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer);
    else refresh();
  });
  preference();
  refresh();
})();
