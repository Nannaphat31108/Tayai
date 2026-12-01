(function () {
  "use strict";

  var CFG = window.TAYAI_CONFIG || {};
  var HAS_DB = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  var STORE_KEY = "tayai_bookings_v1";
  var BUS_LABEL = { vip: "รถทัวร์ปรับอากาศ VIP", fan: "รถบัสพัดลม", charter: "รับจ้างไม่ประจำทาง" };
  var STATUS_LABEL = { pending: "รอยืนยัน", confirmed: "ยืนยันแล้ว", completed: "เดินทางแล้ว", cancelled: "ยกเลิก" };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isoDate(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function thDate(iso) {
    if (!iso) return "-";
    var p = iso.split("-");
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });
  }
  function daysBetween(a, b) {
    var pa = a.split("-"), pb = b.split("-");
    return Math.round((new Date(+pb[0], +pb[1] - 1, +pb[2]) - new Date(+pa[0], +pa[1] - 1, +pa[2])) / 864e5) + 1;
  }
  function normPhone(p) { return String(p || "").replace(/\D/g, ""); }
  function makeCode() {
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = "";
    var arr = new Uint32Array(4);
    (window.crypto || window.msCrypto).getRandomValues(arr);
    for (var i = 0; i < 4; i++) s += chars[arr[i] % chars.length];
    var d = new Date();
    return "TY-" + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + s;
  }
  function loadLocal() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch (e) { return []; }
  }
  function saveLocal(list) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch (e) { /* storage unavailable */ }
  }

  // ---------- nav ----------
  var topbar = $(".topbar"), toggle = $(".nav-toggle"), nav = $("#nav");
  toggle.addEventListener("click", function () {
    var open = nav.classList.toggle("is-open");
    topbar.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", open);
  });
  $$("#nav a").forEach(function (a) {
    a.addEventListener("click", function () {
      nav.classList.remove("is-open"); topbar.classList.remove("menu-open");
      toggle.setAttribute("aria-expanded", "false");
    });
  });
  $("#year").textContent = new Date().getFullYear() + 543;

  // ---------- lightbox ----------
  var lb = $("#lightbox"), lbImg = $("img", lb), items = $$(".g-item"), lbIndex = 0;
  function showLb(i) {
    lbIndex = (i + items.length) % items.length;
    var it = items[lbIndex];
    lbImg.src = it.dataset.src;
    lbImg.alt = $("img", it).alt;
  }
  items.forEach(function (it, i) {
    it.addEventListener("click", function () { showLb(i); lb.hidden = false; $(".lightbox__close").focus(); });
  });
  function closeLb() { lb.hidden = true; items[lbIndex].focus(); }
  $(".lightbox__close").addEventListener("click", closeLb);
  $(".lightbox__prev").addEventListener("click", function () { showLb(lbIndex - 1); });
  $(".lightbox__next").addEventListener("click", function () { showLb(lbIndex + 1); });
  lb.addEventListener("click", function (e) { if (e.target === lb) closeLb(); });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLb();
    if (e.key === "ArrowLeft") showLb(lbIndex - 1);
    if (e.key === "ArrowRight") showLb(lbIndex + 1);
  });

  // ---------- booking wizard ----------
  var form = $("#bookingForm");
  var steps = $$(".step", form), stepTabs = $$(".steps li");
  var prevBtn = $("#prevBtn"), nextBtn = $("#nextBtn"), submitBtn = $("#submitBtn");
  var errBox = $("#formError");
  var current = 1;

  var today = isoDate(new Date());
  form.startDate.min = today;
  form.endDate.min = today;
  form.startDate.addEventListener("change", function () {
    form.endDate.min = form.startDate.value || today;
    if (!form.endDate.value || form.endDate.value < form.startDate.value) form.endDate.value = form.startDate.value;
  });

  // fleet buttons preselect bus type
  $$("[data-bus]").forEach(function (b) {
    b.addEventListener("click", function () {
      var r = form.querySelector('input[name="busType"][value="' + b.dataset.bus + '"]');
      if (r) r.checked = true;
    });
  });

  // stepper
  var busesInput = form.buses;
  $("[data-dec]").addEventListener("click", function () { busesInput.value = Math.max(1, (+busesInput.value || 1) - 1); });
  $("[data-inc]").addEventListener("click", function () { busesInput.value = Math.min(50, (+busesInput.value || 1) + 1); });

  function goTo(n) {
    current = n;
    steps.forEach(function (s) { s.classList.toggle("is-active", +s.dataset.step === n); });
    stepTabs.forEach(function (t, i) {
      t.classList.toggle("is-active", i + 1 === n);
      t.classList.toggle("is-done", i + 1 < n);
    });
    prevBtn.hidden = n === 1;
    nextBtn.hidden = n === steps.length;
    submitBtn.hidden = n !== steps.length;
    errBox.textContent = "";
    if (n === steps.length) renderSummary();
    $(".booking__box").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function validateStep(n) {
    var step = steps[n - 1], firstBad = null, msg = "";
    $$("input, select, textarea", step).forEach(function (el) {
      var f = el.closest(".field");
      if (f) f.classList.remove("is-invalid");
    });
    $$("[required]", step).forEach(function (el) {
      if (el.type === "radio") return;
      var bad = el.type === "checkbox" ? !el.checked : !String(el.value).trim();
      if (!bad && el.type === "number") bad = +el.value < +(el.min || 1);
      if (bad) {
        var f = el.closest(".field");
        if (f) f.classList.add("is-invalid");
        if (!firstBad) firstBad = el;
      }
    });
    if (firstBad) msg = firstBad.type === "checkbox" ? "กรุณายินยอมให้ติดต่อกลับเพื่อยืนยันการจอง" : "กรุณากรอกข้อมูลที่มีเครื่องหมาย * ให้ครบ";

    if (!msg && n === 1 && form.endDate.value < form.startDate.value) {
      msg = "วันเดินทางกลับต้องไม่ก่อนวันเดินทางไป"; firstBad = form.endDate;
    }
    if (!msg && n === 3 && normPhone(form.phone.value).length < 9) {
      msg = "กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง"; firstBad = form.phone;
      form.phone.closest(".field").classList.add("is-invalid");
    }
    errBox.textContent = msg;
    if (firstBad) firstBad.focus();
    return !msg;
  }

  function collect() {
    var fd = new FormData(form);
    return {
      start_date: fd.get("startDate"),
      end_date: fd.get("endDate"),
      pickup_time: fd.get("pickupTime") || null,
      trip_type: fd.get("tripType"),
      pickup_area: fd.get("pickupArea"),
      pickup_place: (fd.get("pickupPlace") || "").trim(),
      destination: (fd.get("destination") || "").trim(),
      bus_type: fd.get("busType"),
      passengers: +fd.get("passengers") || null,
      buses: +fd.get("buses") || 1,
      extras: fd.getAll("extras"),
      name: (fd.get("name") || "").trim(),
      phone: (fd.get("phone") || "").trim(),
      line_id: (fd.get("lineId") || "").trim(),
      org: (fd.get("org") || "").trim(),
      note: (fd.get("note") || "").trim()
    };
  }

  function summaryRows(b) {
    var days = b.start_date && b.end_date ? daysBetween(b.start_date, b.end_date) : 0;
    return [
      ["วันเดินทาง", thDate(b.start_date) + (b.end_date && b.end_date !== b.start_date ? " – " + thDate(b.end_date) : "") + (days ? " (" + days + " วัน)" : "")],
      ["เวลารับ", b.pickup_time || "-"],
      ["ประเภทงาน", b.trip_type],
      ["จุดรับ", b.pickup_area + (b.pickup_place ? " · " + b.pickup_place : "")],
      ["ปลายทาง", b.destination],
      ["รถ", (BUS_LABEL[b.bus_type] || b.bus_type) + " × " + b.buses + " คัน"],
      ["ผู้โดยสาร", (b.passengers || "-") + " คน"],
      ["เพิ่มเติม", b.extras && b.extras.length ? b.extras.join(", ") : "-"]
    ];
  }

  function renderSummary() {
    var b = collect();
    $("#summary").innerHTML = "<h4>สรุปการจอง</h4><dl>" + summaryRows(b).map(function (r) {
      return "<dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd>";
    }).join("") + "</dl>";
  }

  function bookingText(b) {
    var lines = ["📋 คำขอจองรถ ตายายพาทัวร์", "รหัส: " + b.code];
    summaryRows(b).forEach(function (r) { lines.push(r[0] + ": " + r[1]); });
    lines.push("ผู้ติดต่อ: " + b.name + " (" + b.phone + ")");
    if (b.line_id) lines.push("LINE: " + b.line_id);
    if (b.org) lines.push("หน่วยงาน: " + b.org);
    if (b.note) lines.push("หมายเหตุ: " + b.note);
    return lines.join("\n");
  }

  nextBtn.addEventListener("click", function () { if (validateStep(current)) goTo(current + 1); });
  prevBtn.addEventListener("click", function () { goTo(current - 1); });

  async function sendToDb(b) {
    var payload = Object.assign({}, b, { phone_digits: normPhone(b.phone) });
    var res = await fetch(CFG.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/tayai_bookings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: CFG.SUPABASE_ANON_KEY,
        Authorization: "Bearer " + CFG.SUPABASE_ANON_KEY,
        Prefer: "return=minimal"
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
  }

  var lastBooking = null;

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!validateStep(current)) return;
    var b = collect();
    b.code = makeCode();
    b.created_at = new Date().toISOString();
    b.status = "pending";

    submitBtn.disabled = true;
    submitBtn.textContent = "กำลังส่ง...";
    var synced = false;
    if (HAS_DB) {
      try { await sendToDb(b); synced = true; }
      catch (err) { console.error(err); }
    }
    submitBtn.disabled = false;
    submitBtn.textContent = "ยืนยันการจอง";

    b.synced = synced;
    var list = loadLocal(); list.unshift(b); saveLocal(list);
    lastBooking = b;
    showDone(b);
    renderMyList();
  });

  function showDone(b) {
    form.hidden = true;
    $(".steps").hidden = true;
    var done = $("#done");
    done.hidden = false;
    $("#doneCode").textContent = b.code;
    $("#doneMsg").textContent = b.synced
      ? "ระบบได้รับคำขอจองแล้ว ทีมงานจะโทรยืนยันราคาและรายละเอียดกลับโดยเร็วที่สุด"
      : "กรุณากด “ส่งรายละเอียดทาง LINE” หรือโทรหาเราเพื่อยืนยันการจอง ทีมงานจะแจ้งราคาให้ทันที";
    var text = encodeURIComponent(bookingText(b));
    var line = CFG.LINE_OA_ID
      ? "https://line.me/R/oaMessage/" + encodeURIComponent(CFG.LINE_OA_ID) + "/?" + text
      : "https://line.me/R/msg/text/?" + text;
    $("#lineShare").href = line;
    done.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  $("#copyBtn").addEventListener("click", function () {
    if (!lastBooking) return;
    var btn = this, txt = bookingText(lastBooking);
    var ok = function () { btn.textContent = "คัดลอกแล้ว ✓"; setTimeout(function () { btn.textContent = "คัดลอกรายละเอียด"; }, 2000); };
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(ok, function () { window.prompt("คัดลอกข้อความนี้", txt); });
    else window.prompt("คัดลอกข้อความนี้", txt);
  });

  $("#newBooking").addEventListener("click", function () {
    form.reset();
    form.startDate.min = today;
    $("#done").hidden = true;
    form.hidden = false;
    $(".steps").hidden = false;
    goTo(1);
  });

  // ---------- my bookings ----------
  function renderMyList() {
    var list = loadLocal();
    $("#myList").innerHTML = list.map(function (b) {
      var st = b.status || "pending";
      return '<article class="bk"><div class="bk__top"><span class="bk__code">' + esc(b.code) +
        '</span><span class="status status--' + esc(st) + '">' + esc(STATUS_LABEL[st] || st) + "</span></div>" +
        "<p>" + esc(thDate(b.start_date)) + " · " + esc(b.destination) + "</p>" +
        "<p>" + esc(BUS_LABEL[b.bus_type] || b.bus_type) + " × " + esc(b.buses) + " คัน · " + esc(b.passengers || "-") + " คน</p></article>";
    }).join("");
  }
  renderMyList();

  $("#lookupForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var code = this.code.value.trim().toUpperCase(), phone = normPhone(this.phone.value);
    var out = $("#lookupResult");
    out.textContent = "กำลังตรวจสอบ...";

    if (HAS_DB) {
      try {
        var res = await fetch(CFG.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/tayai_get_booking_status", {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_ANON_KEY, Authorization: "Bearer " + CFG.SUPABASE_ANON_KEY },
          body: JSON.stringify({ p_code: code, p_phone: phone })
        });
        if (!res.ok) throw new Error("HTTP " + res.status);
        var rows = await res.json();
        if (rows && rows.length) {
          var r = rows[0];
          out.textContent = "รหัส " + code + " · สถานะ: " + (STATUS_LABEL[r.status] || r.status) + " · เดินทาง " + thDate(r.start_date) + " → " + r.destination;
          // sync status back to local list
          var list = loadLocal();
          list.forEach(function (b) { if (b.code === code) b.status = r.status; });
          saveLocal(list); renderMyList();
          return;
        }
      } catch (err) { console.error(err); }
    }
    var local = loadLocal().filter(function (b) { return b.code === code && normPhone(b.phone) === phone; })[0];
    out.textContent = local
      ? "พบการจอง " + code + " · สถานะ: " + (STATUS_LABEL[local.status] || "รอยืนยัน") + " · โทร " + CFG.PHONE_PRIMARY + " เพื่อสอบถามเพิ่มเติม"
      : "ไม่พบการจองนี้ กรุณาตรวจสอบรหัสและเบอร์โทร หรือโทร " + (CFG.PHONE_PRIMARY || "061-292-2444");
  });
})();
