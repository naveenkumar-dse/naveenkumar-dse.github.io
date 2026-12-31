(() => {
  'use strict';
  const snapshot = window.scholarCounts;
  const verified = snapshot?.papers && /^\d{4}-\d{2}-\d{2}$/.test(snapshot.date)
    ? new Date(snapshot.date+'T00:00:00Z') : null;
  if (verified && Number.isFinite(verified.getTime()) && verified.toISOString().slice(0,10) === snapshot.date) {
    const checked = verified.toLocaleDateString('en-GB', {
      day:'numeric', month:'short', year:'numeric', timeZone:'UTC'
    });
    for (const link of document.querySelectorAll('[data-scholar]')) {
      const record = snapshot.papers[link.dataset.scholar];
      const title = link.closest('.entry').querySelector('h3').textContent.trim();
      link.setAttribute('aria-label', 'View '+title+' on Google Scholar');
      if (!record || !Number.isSafeInteger(record.count) || record.count<=0 ||
          !/^\d{1,22}(,\d{1,22}){0,19}$/.test(record.cites)) continue;
      const count = record.count.toLocaleString('en-IN');
      const units = record.count===1 ? ' citation' : ' citations';
      link.href = 'https://scholar.google.com/scholar?hl=en&cites='+record.cites;
      const number = document.createElement('b');
      number.textContent = count;
      link.append(number);
      link.title = count+units+' on Google Scholar as of '+checked;
      link.setAttribute('aria-label', link.title+' for '+title);
    }
    const note = document.querySelector('.scholar-verified');
    if (note && document.querySelector('[data-scholar] b')) {
      const date = note.querySelector('time');
      date.dateTime = snapshot.date;
      date.textContent = checked;
      note.hidden = false;
    }
  }

  // Preserve the publisher link and initials if a cover cannot be loaded.
  for (const image of document.querySelectorAll('.venue-home .cover')) {
    const home = image.parentElement;
    const show = () => home.classList.toggle('has-cover', image.naturalWidth > 0);
    if (image.complete) show();
    else image.addEventListener('load', show, { once: true });
    const position = () => {
      home.classList.remove('dismissed');
      const box = home.getBoundingClientRect();
      const margin = Math.min(110, innerHeight / 2);
      const centre = Math.max(margin, Math.min(innerHeight - margin, box.top + box.height / 2));
      home.style.setProperty('--cover-offset', (centre - box.top) + 'px');
    };
    home.addEventListener('mouseenter', position);
    home.addEventListener('focus', position);
  }

  const menu = document.querySelector('.menu');
  const nav = document.getElementById(menu.getAttribute('aria-controls'));
  const mobile = matchMedia('(max-width: 56rem)');
  const showMenu = open => {
    menu.hidden = !mobile.matches;
    menu.setAttribute('aria-expanded', String(open));
    nav.hidden = mobile.matches && !open;
  };
  showMenu(false);
  mobile.addEventListener('change', () => showMenu(false));
  menu.addEventListener('click', () => showMenu(nav.hidden));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      document.querySelectorAll('.venue-home:is(:hover, :focus-visible)').forEach(link => link.classList.add('dismissed'));
    }
    if (event.key === 'Escape' && mobile.matches && !nav.hidden) {
      showMenu(false);
      menu.focus();
    }
  });

  document.querySelectorAll('.tog').forEach(button => {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    button.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-expanded', String(!panel.hidden));
    });
  });

  document.querySelectorAll('.copy').forEach(button => {
    const source = button.parentElement.querySelector('pre');
    button.setAttribute('aria-live', 'polite');
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(source.textContent);
        button.textContent = 'Copied';
      } catch {
        const selection = window.getSelection();
        selection.selectAllChildren(source);
        button.textContent = document.execCommand('copy') ? 'Copied' : 'Selected for copying';
      }
      setTimeout(() => { button.textContent = 'Copy BibTeX'; }, 2200);
    });
  });
})();
