(function () {
  function ask(text, label, onYes) {
    var d = document.createElement("dialog");
    d.className = "confirm";
    var p = document.createElement("p");
    p.textContent = text;
    var row = document.createElement("div");
    row.className = "confirm-actions";
    var no = document.createElement("button");
    no.type = "button";
    no.className = "confirm-no";
    no.textContent = "Voltar";
    var yes = document.createElement("button");
    yes.type = "button";
    yes.className = "confirm-yes";
    yes.textContent = label;
    row.appendChild(no);
    row.appendChild(yes);
    d.appendChild(p);
    d.appendChild(row);
    document.body.appendChild(d);
    var done = function () { d.close(); d.remove(); };
    no.addEventListener("click", done);
    d.addEventListener("cancel", function () { d.remove(); });
    d.addEventListener("click", function (e) { if (e.target === d) done(); });
    yes.addEventListener("click", function () { done(); onYes(); });
    d.showModal();
    no.focus();
  }
  var BUSY = '[aria-busy="true"], [data-loading]';
  function block(e) {
    if (!document.querySelector(BUSY)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("a[href], button, summary, [role=button], label, select")) block(e);
  }, true);
  document.addEventListener("submit", block, true);
  document.addEventListener("submit", function (e) {
    var s = e.submitter;
    if (!s || !s.hasAttribute("data-confirm") || s.__confirmed) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    var form = e.target;
    ask(s.getAttribute("data-confirm"), s.getAttribute("data-confirm-label") || "Confirmar", function () {
      s.__confirmed = true;
      form.requestSubmit(s);
      s.__confirmed = false;
    });
  }, true);
})();
