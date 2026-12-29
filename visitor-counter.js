(() => {
  'use strict';
  if (location.origin !== 'https://naveenkumar-dse.github.io') return;
  const alumni = location.pathname.startsWith('/dse-doctoral-alumni/');
  const site = alumni ? 'alumni' : 'personal';
  const service = 'https://naveen-dse-visitor-counts.keen-drum-1452.chatgpt.site';
  const footer = document.querySelector(alumni ? 'footer .foot' : 'footer');
  if (!footer || footer.querySelector('[data-visitor-count]')) return;

  const counter = document.createElement('div');
  counter.dataset.visitorCount = site;
  counter.hidden = true;
  counter.style.cssText = 'width:100%;margin-top:.3rem;font-size:.875rem;line-height:1.6;font-variant-numeric:tabular-nums';
  const link = document.createElement('a');
  link.href = service + '/';
  link.referrerPolicy = 'no-referrer';
  link.style.cssText = 'color:inherit;font-weight:inherit;text-decoration:none';
  link.title = 'One visit per IP address each day, from midnight IST. See how visits are counted.';
  counter.append(link);
  footer.append(counter);

  const number = new Intl.NumberFormat('en-IN');
  const dayLength = 86400000;
  const indiaTime = () => Date.now() + 330 * 60000;
  let midnight;
  let lastVisitDay;
  let pending = false;
  async function update(record = true) {
    if (document.visibilityState !== 'visible' || pending) return;
    pending = true;
    const startDay = Math.floor(indiaTime() / dayLength);
    try {
      const response = await fetch(service + '/counts/' + site, {
        method: record ? 'POST' : 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) throw new Error();
      const { today, total } = await response.json();
      if (!Number.isSafeInteger(today) || !Number.isSafeInteger(total) || today < 0 || total < today) {
        throw new Error();
      }
      const daily = document.createElement('span');
      const cumulative = document.createElement('span');
      daily.style.whiteSpace = cumulative.style.whiteSpace = 'nowrap';
      daily.textContent = 'Visitors today ' + number.format(today);
      cumulative.textContent = 'Total visits ' + number.format(total);
      link.replaceChildren(daily, ' · ', cumulative);
      counter.hidden = false;
      if (record) lastVisitDay = startDay;
    } catch {
      counter.hidden = true;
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
  update();
})();
