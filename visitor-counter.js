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
  counter.style.cssText = 'width:100%;margin-top:.25rem;font-size:.875rem;line-height:1.5;font-variant-numeric:tabular-nums';
  const link = document.createElement('a');
  link.href = service + '/?site=' + site;
  link.referrerPolicy = 'no-referrer';
  link.style.cssText = 'display:inline-flex;align-items:center;gap:.42rem;min-height:1.65rem;color:inherit;font-weight:inherit;text-decoration:none;max-width:100%';
  link.title = 'View daily visits. Each IP address counts once a day, from midnight IST.';
  link.innerHTML = '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><circle cx="12" cy="14" r="8.25"/><path d="M9.5 2h5M12 2v3.5M18 8l2-2M12 14l3-4"/></svg>';
  const label = document.createElement('span');
  label.textContent = 'Daily visits';
  link.append(label);
  counter.append(link);
  footer.append(counter);

  const number = new Intl.NumberFormat('en-IN');
  const dayLength = 86400000;
  const indiaTime = () => Date.now() + 330 * 60000;
  const currentDay = () => Math.floor(indiaTime() / dayLength);
  let lastVisitDay;
  let lastAttempt = 0;
  let lastRead = 0;
  let pending = false;
  let inView = false;
  let refresh;
  let midnight;

  async function read(method) {
    const response = await fetch(service + '/counts/' + site, {
      method, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      keepalive: method === 'POST', signal: window.AbortSignal?.timeout?.(8000)
    });
    if (!response.ok) throw new Error();
    const { today, total } = await response.json();
    if (!Number.isSafeInteger(today) || !Number.isSafeInteger(total) || today < 0 || total < today) {
      throw new Error();
    }
    return { today, total };
  }

  // A visible footer can get more recent totals without creating a visit.
  function scheduleRead() {
    clearTimeout(refresh);
    if (!inView || document.visibilityState !== 'visible' || pending) return;
    const delay = Math.max(0, lastRead + 60000 - Date.now());
    refresh = setTimeout(() => update(false), delay);
  }

  async function update(record) {
    if (document.visibilityState !== 'visible' || pending) return;
    pending = true;
    const startDay = currentDay();
    try {
      let counts;
      if (record) {
        lastAttempt = Date.now();
        try {
          counts = await read('POST');
          lastVisitDay = startDay;
        } catch {
          // A read-only request may still return the saved totals.
        }
      }
      const { today, total } = counts || await read('GET');
      label.textContent = 'Visitors today ' + number.format(today) + ' · Total visits ' + number.format(total);
    } catch {
      label.textContent = 'Daily visits';
    } finally {
      lastRead = Date.now();
      pending = false;
      scheduleRead();
      clearTimeout(midnight);
      midnight = setTimeout(() => update(false), Math.max(1000, (startDay + 1) * dayLength - indiaTime() + 1000));
    }
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      scheduleRead();
    }).observe(counter);
  }
  function onReturn() {
    scheduleRead();
    update(lastVisitDay !== currentDay());
  }
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('pageshow', event => { if (event.persisted) onReturn(); });
  window.addEventListener('hashchange', () => {
    if (lastVisitDay !== currentDay() && Date.now() - lastAttempt >= 30000) update(true);
  });
  update(true);
})();
