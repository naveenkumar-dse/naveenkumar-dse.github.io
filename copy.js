// Abstract / Cite toggles and the Copy BibTeX button on the Research page.
document.querySelectorAll('.tog').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var panel = document.getElementById(btn.getAttribute('data-t'));
    var open = panel.hidden;
    panel.hidden = !open;
    btn.classList.toggle('open', open);
  });
});
document.querySelectorAll('.panel .copy').forEach(function (btn) {
  btn.addEventListener('click', function () {
    var text = btn.parentNode.querySelector('pre').textContent;
    var done = function () { btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = 'Copy BibTeX'; }, 1500); };
    if (navigator.clipboard) { navigator.clipboard.writeText(text).then(done); }
    else { var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); done(); }
  });
});
