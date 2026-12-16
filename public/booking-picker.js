(function () {
  function init(form) {
  if (form.dataset.ready) return;
  form.dataset.ready = "1";

  var slots = Array.prototype.slice.call(form.querySelectorAll("[data-slots] .slot"));
  var grid = form.querySelector("[data-slots]");
  var step = grid ? Number(grid.dataset.step) || 60 : 60;
  var summary = form.querySelector("[data-slots-summary]");
  var time = form.elements.namedItem("time");
  var duration = form.elements.namedItem("durationMinutes");
  var from = -1;
  var to = -1;

  function end(index) {
    var parts = slots[index].dataset.time.split(":");
    var total = Number(parts[0]) * 60 + Number(parts[1]) + step;
    return String(Math.floor(total / 60) % 24).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
  }

  function render() {
    slots.forEach(function (b, i) { b.setAttribute("aria-pressed", String(i >= from && i <= to && from >= 0)); });
    if (from < 0) {
      time.value = "";
      duration.value = "";
      summary.textContent = "Nenhum horário selecionado.";
    } else {
      var minutes = (to - from + 1) * step;
      time.value = slots[from].dataset.time;
      duration.value = String(minutes);
      summary.textContent = slots[from].dataset.time + " às " + end(to) + " (" + minutes + " min)";
    }
    summary.classList.remove("text-red-600");
    form.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function pick(i) {
    if (from < 0) { from = to = i; }
    else if (i >= from && i <= to) {
      if (from === to) from = to = -1;
      else if (i === from) from += 1;
      else if (i === to) to -= 1;
      else from = to = i;
    }
    else if (i === to + 1) to = i;
    else if (i === from - 1) from = i;
    else { from = to = i; }
    render();
  }

  slots.forEach(function (b, i) {
    b.addEventListener("click", function () { pick(i); });
    if (b.getAttribute("aria-pressed") === "true") { from = to = i; }
  });
  render();

  form.addEventListener("submit", function (e) {
    if (!time.value) {
      e.preventDefault();
      e.stopImmediatePropagation();
      summary.textContent = "Escolha ao menos um horário.";
      summary.classList.add("text-red-600");
      summary.scrollIntoView({ block: "center" });
    }
  }, true);

  var box = form.querySelector("[data-customer]");
  var q = box.querySelector("[data-customer-q]");
  var results = box.querySelector("[data-customer-results]");
  var idInput = form.elements.namedItem("customerId");
  var search = box.querySelector("[data-customer-search]");
  var chosen = box.querySelector("[data-customer-chosen]");
  var fresh = box.querySelector("[data-customer-form]");
  var fields = ["customerName", "customerPhone", "customerEmail"].map(function (n) { return form.elements.namedItem(n); });

  function show(mode) {
    search.hidden = mode !== "search";
    chosen.hidden = mode !== "chosen";
    fresh.hidden = mode !== "new";
    fields.forEach(function (f, i) { f.disabled = mode !== "new"; f.required = mode === "new" && i < 2; });
    if (mode !== "chosen") idInput.value = "";
    if (mode === "new") fields[0].focus();
  }
  show("search");

  function choose(c) {
    idInput.value = c.id;
    box.querySelector("[data-customer-label]").textContent = c.name + " · " + c.phone;
    show("chosen");
  }

  function line(text, onClick) {
    var li = document.createElement("li");
    if (!onClick) { li.className = "text-sm text-muted-foreground"; li.textContent = text; return li; }
    var b = document.createElement("button");
    b.type = "button";
    b.className = "w-full rounded-xl border px-3 py-2 text-left text-sm hover:border-primary";
    b.textContent = text;
    b.addEventListener("click", onClick);
    li.appendChild(b);
    return li;
  }

  function startNew() {
    var text = q.value.trim();
    if (/\d{3,}/.test(text)) fields[1].value = text; else fields[0].value = text;
    show("new");
    fields[1].dispatchEvent(new Event("input", { bubbles: true }));
  }

  var timer;
  var seq = 0;
  function load() {
    var text = q.value.trim();
    var mine = ++seq;
    var url = "/api/v1/customers?pageSize=10" + (text.length >= 2 ? "&q=" + encodeURIComponent(text) : "");
    fetch(url, { credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(function (body) {
        if (mine !== seq) return;
        results.textContent = "";
        var items = body.data || [];
        if (!items.length) results.appendChild(line("Nenhum cliente encontrado."));
        items.forEach(function (c) { results.appendChild(line(c.name + " · " + c.phone, function () { choose(c); })); });
      })
      .catch(function () { if (mine === seq) { results.textContent = ""; results.appendChild(line("Não foi possível buscar agora.")); } });
  }
  q.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(load, 250);
  });
  load();
  q.addEventListener("keydown", function (e) { if (e.key === "Enter") e.preventDefault(); });

  box.querySelector("[data-customer-new]").addEventListener("click", startNew);
  box.querySelector("[data-customer-clear]").addEventListener("click", function () { show("search"); q.focus(); });
  box.querySelector("[data-customer-back]").addEventListener("click", function () { show("search"); q.focus(); });

  form.addEventListener("submit", function (e) {
    if (!search.hidden) {
      e.preventDefault();
      e.stopImmediatePropagation();
      q.setCustomValidity("Busque e escolha um cliente ou cadastre um novo.");
      q.reportValidity();
      q.setCustomValidity("");
    }
  }, true);
  }

  function scan() {
    var f = document.querySelector("[data-booking-form]");
    if (f) init(f);
  }
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
})();
