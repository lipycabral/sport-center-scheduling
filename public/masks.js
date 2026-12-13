(function () {
  var digits = function (v) { return v.replace(/\D/g, ""); };
  var masks = {
    phone: function (v) {
      var d = digits(v).slice(0, 11);
      if (d.length === 0) return "";
      if (d.length <= 2) return "(" + d;
      var tail = d.length > 10 ? d.slice(2, 7) + "-" + d.slice(7) : d.slice(2, 6) + (d.length > 6 ? "-" + d.slice(6) : "");
      return "(" + d.slice(0, 2) + ") " + tail;
    },
    money: function (v) {
      var s = v.replace(/[^\d,]/g, "");
      var i = s.indexOf(",");
      if (i === -1) return s.slice(0, 8);
      return s.slice(0, i).slice(0, 8) + "," + s.slice(i + 1).replace(/,/g, "").slice(0, 2);
    },
  };
  function apply(el) {
    var fn = masks[el.getAttribute("data-mask")];
    if (!fn) return;
    var next = fn(el.value);
    if (next !== el.value) el.value = next;
  }
  document.addEventListener("input", function (e) {
    if (e.target && e.target.getAttribute && e.target.hasAttribute("data-mask")) apply(e.target);
  });
  document.querySelectorAll("[data-mask]").forEach(apply);
})();
