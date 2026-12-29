(() => {
  'use strict';
  if (location.origin !== 'https://naveenkumar-dse.github.io') return;
  const alumni = /^\/dse-doctoral-alumni(?:\/|$)/.test(location.pathname);
  const site = alumni ? 'alumni' : 'personal';
  const service = 'https://naveen-dse-visitor-counts.keen-drum-1452.chatgpt.site';
  const footer = document.querySelector(alumni ? 'footer .foot' : 'footer');
  if (!footer || footer.querySelector('[data-visitor-count]')) return;

  const style = document.createElement('style');
  style.textContent = `
    [data-visitor-count] { width:100%; margin-top:.42rem; font-size:.875rem; line-height:1.4; }
    [data-visitor-count] a { color:inherit; display:inline-flex; align-items:center; max-width:100%; gap:.5rem; text-decoration:none; font-weight:inherit; }
    [data-visitor-count] a:hover .vc-name { text-decoration:underline; text-underline-offset:3px; }
    [data-visitor-count] a:focus-visible { outline:2px solid currentColor; outline-offset:4px; border-radius:4px; }
    [data-visitor-count] .vc-values { display:inline-flex; align-items:center; gap:.95rem; flex-wrap:wrap; }
    [data-visitor-count] .vc-part { display:inline-flex; align-items:center; gap:.45rem; white-space:nowrap; }
    [data-visitor-count] .vc-name { position:relative; }
    [data-visitor-count] .vc-text { position:absolute; overflow:hidden; width:1px; height:1px; clip-path:inset(50%); }
    [data-visitor-count] .vc-face {
      display:inline-flex; gap:1px; background:#081422; padding:2px; border-radius:5px;
      box-shadow:0 0 0 1px #7490aa66,inset 0 1px 0 #ffffff1f,0 1px 2px #081a3026;
    }
    [data-visitor-count] .vc-slot {
      position:relative; overflow:hidden; width:1.02rem; height:1.43rem; border-radius:2px;
      background:linear-gradient(#284057,#142940 49%,#102338 50%,#1b354e);
    }
    [data-visitor-count] .vc-slot svg { position:absolute; inset:0; width:100%; height:100%; color:#adffed; }
    [data-visitor-count] .vc-slot.vc-pad svg { color:#7294a9; }
    @media (max-width:450px) {
      [data-visitor-count] .vc-part { flex-direction:column; gap:.22rem; }
      [data-visitor-count] .vc-values { gap:.35rem 1.25rem; justify-content:center; }
      [data-visitor-count] a { gap:.8rem; }
    }
    @media (forced-colors:active) {
      [data-visitor-count] .vc-face { display:none; }
      [data-visitor-count] .vc-text { position:static; width:auto; height:auto; clip-path:none; }
    }
  `;
  document.head.append(style);
  const counter = document.createElement('div');
  counter.dataset.visitorCount = site;
  const link = document.createElement('a');
  link.href = service + '/?site=' + site;
  link.referrerPolicy = 'no-referrer';
  link.title = 'View daily visits. Each IP address counts once a day, from midnight IST.';
  link.innerHTML = '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><circle cx="12" cy="14" r="8.25"/><path d="M9.5 2h5M12 2v3.5M18 8l2-2M12 14l3-4"/></svg>';
  const label = document.createElement('span');
  label.className = 'vc-values';
  label.textContent = 'Daily visits';
  link.append(label);
  counter.append(link);
  footer.append(counter);

  const number = new Intl.NumberFormat('en-IN');
  // Clockwise from the top, with the centre segment last.
  const segments = ['M4 4H10','M11 5V9','M11 11V15','M10 16H4','M3 15V11','M3 9V5','M4 10H10'];
  const masks = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
  function digit(value) {
    const image = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    image.setAttribute('viewBox', '0 0 14 20');
    image.setAttribute('aria-hidden', 'true');
    const strokes = document.createElementNS(image.namespaceURI, 'path');
    strokes.setAttribute('d', segments.filter((_, i) => masks[value] & (1 << i)).join(''));
    strokes.setAttribute('stroke', 'currentColor');
    strokes.setAttribute('stroke-width', '1.65');
    strokes.setAttribute('stroke-linecap', 'round');
    strokes.setAttribute('fill', 'none');
    image.append(strokes);
    return image;
  }

  function display(name) {
    const part = document.createElement('span');
    part.className = 'vc-part';
    part.innerHTML = '<span class="vc-name"></span><span class="vc-face" aria-hidden="true"></span>';
    const caption = part.firstElementChild;
    const face = part.lastElementChild;
    const text = document.createElement('span');
    text.className = 'vc-text';
    caption.append(name, text);
    let previous;
    function show(value) {
      if (value === previous) return;
      text.textContent = ' ' + number.format(value) + ' ';
      const digits = String(value).padStart(3, '0');
      const roll = previous !== undefined && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const direction = value < previous ? -1 : 1;
      previous = value;
      while (face.childElementCount > digits.length) face.firstElementChild.remove();
      while (face.childElementCount < digits.length) {
        const slot = document.createElement('span');
        slot.className = 'vc-slot';
        face.prepend(slot);
      }
      [...face.children].forEach((slot, index) => {
        const next = digits[index];
        slot.classList.toggle('vc-pad', index < digits.length - String(value).length);
        if (slot.dataset.digit === next) return;
        slot.dataset.digit = next;
        const old = slot.lastElementChild;
        const current = digit(next);
        slot.replaceChildren(current);
        if (!roll || !old || !current.animate) return;
        slot.prepend(old);
        const options = { duration: 340, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'forwards' };
        old.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(' + (-100 * direction) + '%)' }], options)
          .onfinish = () => old.remove();
        current.animate([{ transform: 'translateY(' + (100 * direction) + '%)' }, { transform: 'translateY(0)' }], options);
      });
    }
    return { part, show };
  }
  const daily = display('Visitors today');
  const cumulative = display('Total visits');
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
      daily.show(today);
      cumulative.show(total);
      if (!label.contains(daily.part)) label.replaceChildren(daily.part, cumulative.part);
      link.setAttribute('aria-label', 'Visitors today ' + today + ', total visits ' + total + '. View daily report.');
    } catch {
      link.removeAttribute('aria-label');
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
