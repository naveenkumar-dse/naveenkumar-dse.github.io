(() => {
  'use strict';
  if (location.origin !== 'https://naveenkumar-dse.github.io') return;
  const alumni = /^\/dse-doctoral-alumni(?:\/|$)/.test(location.pathname);
  const site = alumni ? 'alumni' : 'personal';
  const service = 'https://naveen-dse-visitor-counts.keen-drum-1452.chatgpt.site';
  const footer = document.querySelector(alumni ? 'footer .foot' : 'footer');
  if (!footer || footer.querySelector('[data-visitor-count]')) return;

  const counter = document.createElement('div');
  counter.dataset.visitorCount = site;
  counter.style.cssText = 'width:100%;margin-top:.3rem;font-size:.875rem;line-height:1.6;font-variant-numeric:tabular-nums';
  const summary = document.querySelector('[data-visit-summary]');
  const link = document.createElement('a');
  link.href = service + '/?site=' + site;
  link.referrerPolicy = 'no-referrer';
  link.style.cssText = 'color:inherit;font-weight:inherit;text-decoration:underline;text-underline-offset:.18em;white-space:nowrap';
  link.title = 'One visit per IP address each day, from midnight IST.';
  link.textContent = 'Daily visits';
  counter.append(link);
  footer.append(counter);

  const number = new Intl.NumberFormat('en-IN');
  const dayLength = 86400000;
  const indiaTime = () => Date.now() + 330 * 60000;
  let midnight;
  let lastVisitDay;
  let pending = false;
  async function read(method) {
    const response = await fetch(service + '/counts/' + site, {
      method, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      signal: window.AbortSignal?.timeout?.(8000)
    });
    if (!response.ok) throw new Error();
    const { today, total } = await response.json();
    if (!Number.isSafeInteger(today) || !Number.isSafeInteger(total) || today < 0 || total < today) {
      throw new Error();
    }
    return { today, total };
  }
  async function update(record = true) {
    if (document.visibilityState !== 'visible' || pending) return;
    pending = true;
    const startDay = Math.floor(indiaTime() / dayLength);
    try {
      let counts;
      if (record) {
        try {
          counts = await read('POST');
          lastVisitDay = startDay;
        } catch {
          // The service may still be able to return its saved totals.
        }
      }
      const { today, total } = counts || await read('GET');
      const daily = document.createElement('span');
      const cumulative = document.createElement('span');
      daily.style.whiteSpace = cumulative.style.whiteSpace = 'nowrap';
      daily.textContent = 'Visitors today ' + number.format(today);
      cumulative.textContent = 'Total visits ' + number.format(total);
      counter.replaceChildren(daily, ' · ', cumulative, ' · ', link);
      if (summary) {
        summary.textContent = 'Today ' + number.format(today) + ' · Total ' + number.format(total);
        summary.hidden = false;
      }
    } catch {
      counter.replaceChildren(link);
      if (summary) summary.hidden = true;
    } finally {
      pending = false;
      // Refresh an open tab at midnight without counting an unattended tab as a new visit.
      clearTimeout(midnight);
      midnight = setTimeout(() => update(false), Math.max(1000, (startDay + 1) * dayLength - indiaTime() + 1000));
    }
  }

  function onReturn() {
    update(lastVisitDay !== Math.floor(indiaTime() / dayLength));
  }
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('pageshow', event => { if (event.persisted) onReturn(); });
  window.addEventListener('hashchange', () => {
    if (lastVisitDay !== undefined && lastVisitDay !== Math.floor(indiaTime() / dayLength)) update();
  });
  update();
})();
