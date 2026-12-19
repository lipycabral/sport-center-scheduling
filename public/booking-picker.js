(function () {
  var DAYS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

  function init(dialog) {
    if (dialog.dataset.ready) return;
    dialog.dataset.ready = "1";
    var form = dialog.querySelector("[data-booking-form]");
    var durations = JSON.parse(dialog.dataset.durations || "{}");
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

    q.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(load, 250); });
    q.addEventListener("keydown", function (e) { if (e.key === "Enter") e.preventDefault(); });
    box.querySelector("[data-customer-new]").addEventListener("click", function () {
      var text = q.value.trim();
      if (/\d{3,}/.test(text)) fields[1].value = text; else fields[0].value = text;
      show("new");
      fields[1].dispatchEvent(new Event("input", { bubbles: true }));
    });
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

    dialog.addEventListener("click", function (e) {
      if (e.target === dialog || (e.target.closest && e.target.closest("[data-modal-close]"))) dialog.close();
    });

    dialog.__open = function (courtId, date, time, duration) {
      form.elements.namedItem("date").value = date;
      form.elements.namedItem("time").value = time;
      if (courtId) form.elements.namedItem("courtId").value = courtId;
      var minutes = durations[courtId] || 60;
      if (duration) minutes = duration;
      form.elements.namedItem("durationMinutes").value = String(minutes);
      var parts = date.split("-");
      var weekday = DAYS[new Date(date + "T00:00:00Z").getUTCDay()];
      form.querySelector("[data-when]").textContent = weekday + ", " + parts[2] + "/" + parts[1] + "/" + parts[0] + " às " + time;
      q.value = "";
      show("search");
      load();
      form.dispatchEvent(new Event("input", { bubbles: true }));
      if (!dialog.open) dialog.showModal();
    };

    show("search");
    if (dialog.hasAttribute("data-auto")) dialog.__open(dialog.dataset.court, dialog.dataset.date, dialog.dataset.time);
  }

  document.addEventListener("click", function (e) {
    var cell = e.target.closest && e.target.closest("[data-new-booking]");
    if (!cell) return;
    var dialog = document.querySelector("[data-booking-dialog]");
    if (dialog && dialog.__open) dialog.__open(cell.dataset.court, cell.dataset.date, cell.dataset.time);
  });

  function scan() {
    var d = document.querySelector("[data-booking-dialog]");
    if (d) init(d);
  }
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
})();
