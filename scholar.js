// Fills the sidebar Google Scholar box and the "Cited by" badges on the Research page.
// Data comes from data/scholar.js (window.SCHOLAR), which a weekly GitHub Action refreshes.
(function () {
  var S = window.SCHOLAR;
  if (!S || !S.citations) return;

  function norm(t) { return (t || "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 45); }

  var box = document.querySelector(".scholar-box");
  if (box) {
    box.querySelectorAll("[data-s]").forEach(function (el) {
      var k = el.getAttribute("data-s");
      if (k === "updated") {
        var d = new Date(S.updated + "T00:00:00");
        el.textContent = "Updated " + d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
      } else if (S[k] != null) {
        el.textContent = S[k];
      }
    });
    box.hidden = false;
  }

  var pubs = (S.publications || []).map(function (p) { return { key: norm(p.title), cites: p.cites, url: p.url }; });
  document.querySelectorAll(".entry").forEach(function (entry) {
    var badge = entry.querySelector(".cites");
    var title = entry.querySelector(".title");
    if (!badge || !title) return;
    var key = norm(title.textContent);
    for (var i = 0; i < pubs.length; i++) {
      var p = pubs[i];
      if (p.key && (p.key.indexOf(key.slice(0, 30)) === 0 || key.indexOf(p.key.slice(0, 30)) === 0)) {
        badge.textContent = "Google Scholar citations: " + p.cites;
        badge.href = p.url || "https://scholar.google.com/citations?user=" + S.user;
        badge.target = "_blank";
        badge.rel = "noopener";
        badge.hidden = false;
        break;
      }
    }
  });
})();
