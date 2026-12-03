/*
  PHÚC NGUYÊN WORK — TAB VIỆC (việc thi do Tổ phân công, tự đồng bộ từ webapp "Phân công thi")
  -----------------------------------------------------------------------------------------
  Luồng thông tin (03/12/2026):
    Tệp phân công của Tổ (Excel/Word, bản mới nhất mỗi kỳ)
      → webapp Phân công thi (PND/phan-cong-thi/data.json) + đánh dấu công khai (Firestore pct_note:
        đã xong, người coi hộ)
      → PNW tự đồng bộ khi quản trị mở trang (và nút "Đồng bộ ngay"): lấy các việc mà người thực làm
        là chủ hồ sơ (Hồ sơ kê khai → Họ tên), đã tính người coi hộ
      → Coi thi, hỏi thi vấn đáp: buổi trên Lịch tổng; ra đề, chấm thi, phúc khảo: hạn ở cột KHÁC
        (chấm thi hiện cả ngày bắt đầu và ngày hết hạn) + danh sách tab VIỆC
      → Mọi việc là ĐẦU VIỆC ở tab KÊ KHAI (pnw/meta/tasks): coi thi gom một đầu việc cho mỗi kỳ thi
    Không lấy "hạn nhập điểm" (03/12/2026: bỏ, vì nhiều lớp trong kế hoạch thi không phải lớp mình dạy).
    Việc không còn của mình ở bản mới (bị gỡ, có người coi thay): đầu việc ghi "đã thay thế" (giữ lịch sử);
    buổi coi thi chưa diễn ra thì xóa khỏi lịch.
  Trường thêm trên đầu việc: viec, key ("pct:<mã việc>" hoặc "pct-coi:<kỳ>"), nguon {dotKey, dot, vb, ngay, file},
    tu, han, hp, lop, hinhThuc, cung, ghiChu, huy {ban, ngay}. Trên buổi (event): viecKey.
*/
(function (root) {
  "use strict";
  var PCT_URL = "https://luuhuongnnpl-apag.github.io/PN-degital/phan-cong-thi/";
  var ROLE_TEN = { rade: "Ra đề", cham: "Chấm thi", hoithi: "Hỏi thi vấn đáp", coithi: "Coi thi", phuckhao: "Chấm phúc khảo", nhcht: "Biên soạn NHCHT", decuong: "Đề cương chi tiết", khac: "Việc khác" };
  var KK_MAP = {
    rade: function (t) { var f = low(t.hinhThuc); return { nhom: "gangiang", loai: /vấn đáp/.test(f) ? "rade_vd" : /bài tập lớn|tiểu luận/.test(f) ? "rade_btl" : /trắc nghiệm/.test(f) ? "rade_tn" : "rade_tl", kpi: "tx" }; },
    cham: function (t) { var f = low(t.hinhThuc); return { nhom: "gangiang", loai: /vấn đáp|bài tập lớn|tiểu luận/.test(f) ? "cham_vd" : /trắc nghiệm/.test(f) ? "cham_tn" : "cham_tl", kpi: "tx" }; },
    hoithi: function () { return { nhom: "gangiang", loai: "cham_vd", kpi: "tx" }; },
    coithi: function () { return { nhom: "gangiang", loai: "coithi", kpi: "tx" }; },
    phuckhao: function () { return { nhom: "khac", loai: "khac", kpi: "tx" }; },
    nhcht: function () { return { nhom: "gangiang", loai: "rade_tn", kpi: "tx" }; },
    decuong: function () { return { nhom: "nckh", loai: "soan_ct", kpi: "tx" }; },
    khac: function () { return { nhom: "khac", loai: "khac", kpi: "tx" }; }
  };

  function A() { return root.PNW_APP; }
  function D() { var a = A(); return a ? a.data() : { events: [], tasks: [], profile: {} }; }
  var $ = function (s) { return document.querySelector(s); };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function pad(n) { return String(n).padStart(2, "0"); }
  function str(v) { return v == null ? "" : String(v).trim(); }
  function low(s) { return str(s).toLowerCase(); }
  function fold(s) { return str(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function slug(n) { return n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^A-Za-z0-9]+/g, "-"); } // giống app Phân công thi
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function todayISO() { return iso(new Date()); }
  function parseD(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parseD(s); d.setDate(d.getDate() + n); return iso(d); }
  function mondayOf(s) { var d = parseD(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); }
  function fmt(s) { if (!s) return ""; var p = s.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function fmtS(s) { if (!s) return ""; var p = s.split("-"); return p[2] + "/" + p[1]; }
  function hText(t) { return t ? t.replace(":", "h") : ""; }
  function mins(t) { if (!t) return null; var p = t.split(":"); return +p[0] * 60 + +p[1]; }
  function addMin(t, n) { var m = mins(t) + n; return pad(Math.floor(m / 60) % 24) + ":" + pad(m % 60); }
  var DOW = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  function dow(s) { return DOW[parseD(s).getDay()]; }
  function editor() { return !!(A() && A().isEditor()); }
  function toast(m, k) { if (A()) A().toast(m, k); }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function myName() { return str((D().profile || {}).hoTen) || "Lưu Thị Thu Hương"; }
  function same(a, b) { return fold(a) === fold(b); }

  var PALETTE = ["#1f527d", "#8a4b0f", "#1f7a4d", "#6b3fa0", "#b3261e", "#0f6e7a", "#7a5c0f", "#a0306b"];
  function dotColor(key) { var h = 0; String(key || "").split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return PALETTE[h % PALETTE.length]; }
  function nguonText(n) {
    if (!n) return "Nhập tay";
    return [n.dot, n.vb, n.file ? "tệp “" + n.file + "”" : "", n.ngay ? "ngày " + fmt(n.ngay) : ""].filter(Boolean).join(" · ");
  }

  /* ---------- Dữ liệu dẫn xuất ---------- */
  function viecTasks() { return (D().tasks || []).filter(function (t) { return t.viec; }); }
  function eventsOf(t) { return (D().events || []).filter(function (e) { return e.taskId === t.id; }); }
  function isTimed(t) { return t.viec === "coithi" || t.viec === "hoithi"; }
  function taskDone(t) { return !!(t.ngayHT || t.ketThuc); }
  function evEnd(e) { return e.end || (e.start ? addMin(e.start, 90) : ""); }
  function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function evPast(e) {
    var today = todayISO();
    if (e.date !== today) return e.date < today;
    var m = mins(evEnd(e)); return m != null && m <= nowMin();
  }
  function rows() {
    var out = [];
    viecTasks().forEach(function (t) {
      if (t.huy) { out.push({ t: t, due: t.han || t.tu || "", huy: true }); return; }
      if (isTimed(t)) { eventsOf(t).forEach(function (e) { out.push({ t: t, e: e, due: e.date, done: evPast(e) || !!e.pctDone }); }); return; }
      out.push({ t: t, due: t.han || "", done: taskDone(t) });
    });
    return out;
  }
  function conflicts(e) {
    var s = mins(e.start), en = mins(evEnd(e));
    if (s == null) return [];
    return (D().events || []).filter(function (x) {
      if (x.id === e.id || x.date !== e.date || x.mode === "deadline") return false;
      var xs = x.mode === "time" ? mins(x.start) : x.mode === "session" ? { 1: 480, 2: 840, 3: 1080 }[x.session] : 480;
      var xe = x.mode === "time" ? (x.end ? mins(x.end) : xs + 90) : x.mode === "allday" ? 1050 : xs + 240;
      return xs < en && s < xe;
    });
  }

  /* ---------- Cho Lịch tổng: việc có hạn trong tuần (cột KHÁC) ---------- */
  // Trả về các "buổi giả" để app.js chèn vào bảng ngày: hạn chót, và ngày bắt đầu của việc kéo dài (chấm thi)
  function weekItems(from) {
    var to = addDays(from, 6), out = [];
    viecTasks().forEach(function (t) {
      if (t.huy || isTimed(t)) return;
      var done = taskDone(t), extra = [t.cung ? "Cùng: " + t.cung : "", t.nguon ? t.nguon.dot : ""].filter(Boolean).join("\n");
      if (t.han && t.han >= from && t.han <= to) out.push({ id: "vh-" + t.id, title: (done ? "✓ " : "") + (t.tu ? "Hết hạn: " : "Hạn: ") + t.ten, category: "grading", date: t.han, mode: "deadline", info: extra, _task: t, _done: done });
      if (t.tu && t.tu !== t.han && t.tu >= from && t.tu <= to) out.push({ id: "vt-" + t.id, title: (done ? "✓ " : "") + "Bắt đầu: " + t.ten + (t.han ? " (đến " + fmtS(t.han) + ")" : ""), category: "grading", date: t.tu, mode: "deadline", info: extra, _task: t, _done: done, _start: true });
    });
    return out;
  }

  /* ================= ĐỒNG BỘ TỪ WEBAPP PHÂN CÔNG THI ================= */
  var sync = { busy: false, last: null };
  try { sync.last = JSON.parse(localStorage.getItem("pnw-pct-sync") || "null"); } catch (e) { }

  function loadSource() {
    var dataP = fetch(PCT_URL + "data.json?v=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("Không đọc được dữ liệu Phân công thi (" + r.status + ")."); return r.json(); });
    var notesP = (root.firebase && firebase.firestore ? firebase.firestore().collection("pct_note").get().then(function (q) {
      var m = {}; q.forEach(function (d) { m[d.id] = d.data(); }); return m;
    }) : Promise.resolve({})).catch(function () { return {}; });
    return Promise.all([dataP, notesP]);
  }

  // Các việc của mình trong dữ liệu Phân công thi (đã tính người coi hộ)
  function mine(data, notes) {
    var me = myName(), EX = {}, SRC = {}, out = [];
    (data.exams || []).forEach(function (e) { EX[e.id] = e; });
    (data.sources || []).forEach(function (s) { SRC[s.id] = s; });
    (data.records || []).forEach(function (r) {
      if (!r.who || !ROLE_TEN[r.type]) return;
      var e = r.exam ? EX[r.exam] : null, myDone = false, isMine = false, others = [];
      r.who.forEach(function (w) {
        var n = notes[r.id + "__" + slug(w)] || {}, actual = str(n.thay) || w;
        if (same(actual, me)) { isMine = true; if (n.done) myDone = true; }
        else others.push(actual + (n.thay && !same(n.thay, w) ? " (coi thay " + w + ")" : ""));
      });
      if (!isMine) return;
      var ky = r.ky || (e && e.ky) || "Phân công thi", src = SRC[r.src || (e && e.src)] || {};
      out.push({ r: r, e: e, done: myDone, cung: others.join(", "),
        nguon: { dotKey: "pct-" + fold(ky).replace(/ /g, "-"), dot: ky, vb: src.note || "", ngay: src.ngay || "", file: src.file || "", pct: true } });
    });
    return out;
  }

  function hpOf(x) { return (x.e && x.e.hp) || str(x.r.hp); }
  function taskShape(x) {
    var r = x.r, hp = hpOf(x), hinhThuc = (x.e && x.e.hinhThuc) || "", lop = str(r.lop);
    var t = { viec: r.type, key: "pct:" + r.id, hp: hp, lop: lop, hinhThuc: hinhThuc, cung: x.cung, nguon: x.nguon, ghiChu: str(r.note) };
    t.ten = ROLE_TEN[r.type] + " " + hp + (lop ? " – " + lop : "") + (x.e && x.e.coso && x.e.coso !== "Hà Nội" ? " (" + x.e.coso + ")" : "");
    if (r.type === "cham") { t.tu = str(r.from); t.han = str(r.date); }
    else if (r.type === "hoithi") { t.han = str(r.date); }
    else { t.tu = ""; t.han = str(r.date); }
    return t;
  }

  // Lập kế hoạch thay đổi trên bản sao dữ liệu; trả về danh sách thay đổi (để hiện) — áp bằng commit
  function applyTo(data, list, log) {
    var today = todayISO(), keep = {}, tasks = data.tasks, events = data.events;
    var byKey = {}; tasks.forEach(function (t) { if (t.key) byKey[t.key] = t; });
    var evByKey = {}; events.forEach(function (e) { if (e.viecKey) evByKey[e.viecKey] = e; });
    var evSlot = {}; events.forEach(function (e) { if (e.category === "invigilation" && e.start) evSlot[e.date + "|" + e.start] = e; });
    var coiTask = function (x) {
      var k = "pct-coi:" + x.nguon.dotKey, t = byKey[k];
      if (!t) { t = Object.assign({ id: uid("v"), viec: "coithi", key: k, ten: "Coi thi – " + x.nguon.dot, ngayGiao: today, phut: 90 }, KK_MAP.coithi()); tasks.push(t); byKey[k] = t; }
      t.nguon = x.nguon; delete t.huy; delete t.ketThuc;
      keep[k] = true;
      return t;
    };
    list.forEach(function (x) {
      var r = x.r, key = "pct:" + r.id;
      keep[key] = true;
      var info = [hpOf(x), x.cung ? "Cùng: " + x.cung : "", "Nguồn: Phân công thi · " + x.nguon.dot].filter(Boolean).join("\n");
      if (r.type === "coithi") {
        var ct = coiTask(x), ev = evByKey[key] || (r.time ? evSlot[r.date + "|" + r.time] : null);
        if (!ev) { ev = { id: uid("e"), category: "invigilation" }; events.push(ev); log.push("+ Coi thi " + dow(r.date) + " " + fmtS(r.date) + " " + hText(r.time)); }
        else if (ev.date !== r.date || (ev.start || "") !== (r.time || "")) log.push("~ Coi thi đổi giờ: " + fmtS(ev.date) + " " + hText(ev.start) + " → " + fmtS(r.date) + " " + hText(r.time));
        Object.assign(ev, { title: "COI THI", date: r.date, location: str(r.phong), info: info, taskId: ct.id, viecKey: key, pctDone: x.done });
        if (r.time) { ev.mode = "time"; ev.start = r.time; if (!ev.end || ev.end <= r.time) ev.end = addMin(r.time, 90); delete ev.session; }
        else { ev.mode = "session"; ev.session = 1; delete ev.start; delete ev.end; }
        if (!ct.han || r.date > ct.han) ct.han = r.date;
        return;
      }
      var s = taskShape(x), t = byKey[key];
      if (!t) {
        t = Object.assign({ id: uid("v"), ngayGiao: today }, KK_MAP[r.type](s));
        tasks.push(t); byKey[key] = t;
        log.push("+ " + s.ten + (s.han ? " · hạn " + fmtS(s.han) : ""));
      } else {
        var ch = [];
        if ((t.han || "") !== (s.han || "")) ch.push("hạn " + (fmtS(t.han) || "—") + " → " + (fmtS(s.han) || "—"));
        if ((t.tu || "") !== (s.tu || "")) ch.push("từ " + (fmtS(t.tu) || "—") + " → " + (fmtS(s.tu) || "—"));
        if ((t.cung || "") !== (s.cung || "")) ch.push("cùng làm: " + (s.cung || "—"));
        if (t.huy) ch.push("được giao lại");
        if (ch.length) log.push("~ " + s.ten + ": " + ch.join("; "));
      }
      ["viec", "key", "ten", "hp", "lop", "hinhThuc", "cung", "nguon", "tu", "han"].forEach(function (k) { t[k] = s[k] != null ? s[k] : ""; });
      if (s.ghiChu && !t.ghiChuTay) t.ghiChu = s.ghiChu;
      delete t.huy; if (t.ketThuc && !t.ngayHT) delete t.ketThuc;
      if (x.done && !t.ngayHT) { t.ngayHT = today; log.push("✓ " + s.ten + " (đã đánh dấu xong trên Phân công thi)"); }
      if (r.type === "hoithi") {
        var he = events.filter(function (e) { return e.taskId === t.id; })[0];
        if (!he) { he = { id: uid("e"), taskId: t.id }; events.push(he); }
        Object.assign(he, { title: ("Hỏi thi vấn đáp " + s.hp).toUpperCase(), category: "grading", date: r.date, location: str(r.phong), info: (s.lop ? "Lớp " + s.lop + "\n" : "") + info, viecKey: key, pctDone: x.done });
        if (r.time) { he.mode = "time"; he.start = r.time; if (!he.end || he.end <= r.time) he.end = addMin(r.time, 180); delete he.session; }
        else { he.mode = "session"; he.session = 1; delete he.start; delete he.end; }
      }
    });
    // Việc không còn là của mình
    tasks.forEach(function (t) {
      if (!t.key || t.huy || keep[t.key]) return;
      if (t.key.indexOf("pct:") !== 0 && t.key.indexOf("pct-coi:") !== 0) return;
      if (t.viec === "coithi") return; // đầu việc coi thi xử lý theo từng buổi bên dưới
      t.huy = { ban: "Phân công thi", ngay: today }; t.ketThuc = true;
      data.events = data.events.filter(function (e) { return !(e.taskId === t.id && e.date >= today); });
      log.push("− " + t.ten + " (không còn trong phân công)");
    });
    data.events = data.events.filter(function (e) {
      if (!e.viecKey || e.viecKey.indexOf("pct:") !== 0 || keep[e.viecKey] || e.category !== "invigilation") return true;
      if (e.date < today) return true;
      log.push("− Coi thi " + fmtS(e.date) + " " + hText(e.start) + " (đã gỡ hoặc có người coi thay)");
      return false;
    });
  }

  function syncNow(opts) {
    opts = opts || {};
    if (!editor() || sync.busy) return Promise.resolve();
    sync.busy = true; render();
    return loadSource().then(function (res) {
      var list = mine(res[0], res[1]), log = [];
      // Thử trên bản sao để biết có thay đổi không
      var copy = JSON.parse(JSON.stringify({ tasks: D().tasks, events: D().events }));
      applyTo(copy, list, log);
      var changed = JSON.stringify(copy.tasks) !== JSON.stringify(D().tasks) || JSON.stringify(copy.events) !== JSON.stringify(D().events);
      var done = function () {
        sync.last = { t: new Date().toISOString(), n: list.length, log: log, src: res[0].updated || "" };
        try { localStorage.setItem("pnw-pct-sync", JSON.stringify(sync.last)); } catch (e) { }
        sync.busy = false; A().render();
        if (log.length) toast("Đồng bộ Phân công thi: " + log.length + " thay đổi (xem tab VIỆC).", "ok");
        else if (opts.manual) toast("Đã đồng bộ: không có thay đổi.", "ok");
      };
      if (!changed) { done(); return; }
      return A().commit(function (data) { var l2 = []; applyTo(data, list, l2); }).then(done);
    }).catch(function (x) { sync.busy = false; render(); toast(x.message || "Không đồng bộ được.", "error"); });
  }
  function maybeSync() {
    if (!editor()) return;
    var t = sync.last && Date.parse(sync.last.t);
    if (t && Date.now() - t < 5 * 60 * 1000) return;
    syncNow();
  }

  /* ---------- Tab VIỆC ---------- */
  var ui = { dot: "", showDone: false, showLog: false };

  function render() {
    var box = $("#viecBody");
    if (!box) return;
    box.innerHTML = "";
    var tools = el("div", "kk-tools vc-tools");
    if (editor()) {
      var bs = el("button", "tool-btn primary", sync.busy ? "Đang đồng bộ…" : "Đồng bộ ngay"); bs.type = "button"; bs.disabled = sync.busy;
      bs.addEventListener("click", function () { syncNow({ manual: true }); });
      var bAdd = el("button", "tool-btn", "+ Thêm việc khác"); bAdd.type = "button";
      bAdd.title = "Việc không có trong Phân công thi: NHCHT, đề cương, đề tay chưa vào danh sách…";
      bAdd.addEventListener("click", function () { openForm(null); });
      tools.appendChild(bs); tools.appendChild(bAdd);
    }
    var open = el("a", "tool-btn", "Mở Phân công thi"); open.href = PCT_URL; open.target = "_blank"; open.rel = "noopener";
    tools.appendChild(open);
    var dots = {};
    viecTasks().forEach(function (t) { var k = t.nguon ? t.nguon.dotKey : "_tay"; dots[k] = t.nguon ? t.nguon.dot : "Nhập tay"; });
    var lab = el("label", "field-inline"); lab.appendChild(el("span", "lbl", "Kỳ thi"));
    var sel = el("select"); [["", "Tất cả"]].concat(Object.keys(dots).map(function (k) { return [k, dots[k]]; })).forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; sel.appendChild(op); });
    sel.value = dots[ui.dot] ? ui.dot : ""; sel.addEventListener("change", function () { ui.dot = this.value; render(); });
    lab.appendChild(sel); tools.appendChild(lab);
    var cb = el("label", "kk-check"); var ci = el("input"); ci.type = "checkbox"; ci.checked = ui.showDone;
    ci.addEventListener("change", function () { ui.showDone = this.checked; render(); });
    cb.appendChild(ci); cb.appendChild(document.createTextNode(" Hiện việc đã xong, đã thay thế")); tools.appendChild(cb);
    box.appendChild(tools);

    if (sync.last) {
      var info = el("div", "vc-sync");
      var d = new Date(sync.last.t);
      info.appendChild(el("span", "", "Đồng bộ lần cuối " + pad(d.getHours()) + "h" + pad(d.getMinutes()) + " " + pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + " · " + sync.last.n + " việc của " + myName() + " trên Phân công thi" + (sync.last.src ? " (dữ liệu cập nhật " + sync.last.src.replace("T", " ") + ")" : "") + " · " + (sync.last.log.length ? sync.last.log.length + " thay đổi" : "không có thay đổi")));
      if (sync.last.log.length) {
        var t = el("button", "link-btn", ui.showLog ? "Ẩn" : "Xem"); t.type = "button";
        t.addEventListener("click", function () { ui.showLog = !ui.showLog; render(); });
        info.appendChild(t);
        if (ui.showLog) { var ul = el("ul", "vc-log"); sync.last.log.forEach(function (l) { ul.appendChild(el("li", "", l)); }); info.appendChild(ul); }
      }
      box.appendChild(info);
    }

    var today = todayISO(), mon = mondayOf(today), sun = addDays(mon, 6), nextSun = addDays(mon, 13);
    var groups = [["qua", "QUÁ HẠN"], ["nay", "HÔM NAY"], ["tuan", "TUẦN NÀY"], ["sau", "TUẦN SAU"], ["xa", "SAU ĐÓ"], ["chua", "CHƯA CÓ HẠN (chờ thông báo)"], ["xong", "ĐÃ XONG"], ["huy", "ĐÃ THAY THẾ / GỠ"]];
    var bucket = {}; groups.forEach(function (g) { bucket[g[0]] = []; });
    rows().forEach(function (r) {
      var k = r.t.nguon ? r.t.nguon.dotKey : "_tay";
      if (ui.dot && k !== ui.dot) return;
      var g = r.huy ? "huy" : r.done ? "xong" : !r.due ? "chua" : r.due < today ? "qua" : r.due === today ? "nay" : r.due <= sun ? "tuan" : r.due <= nextSun ? "sau" : "xa";
      bucket[g].push(r);
    });
    var total = 0;
    groups.forEach(function (g) {
      var list = bucket[g[0]];
      if (!list.length || ((g[0] === "xong" || g[0] === "huy") && !ui.showDone)) return;
      list.sort(function (a, b) { return (a.due || "9").localeCompare(b.due || "9") || ((a.e && a.e.start) || "").localeCompare((b.e && b.e.start) || ""); });
      if (g[0] === "xong") list.reverse();
      total += list.length;
      var sec = el("section", "vc-group vc-" + g[0]);
      sec.appendChild(el("h3", "stats-group-title", g[1] + " · " + list.length));
      list.forEach(function (r) { sec.appendChild(rowNode(r, today)); });
      box.appendChild(sec);
    });
    if (!total) box.appendChild(el("p", "empty-note", viecTasks().length ? "Không còn việc nào đang chờ." : editor() ? "Chưa có việc. Bấm “Đồng bộ ngay” để lấy việc từ Phân công thi." : "Chưa có việc."));
    box.appendChild(el("p", "legend", "Luồng: tệp phân công của Tổ → webapp Phân công thi (đánh dấu đã xong, người coi thay) → PNW tự đồng bộ việc của “" + myName() + "” (sửa tên ở KÊ KHAI → Hồ sơ) → coi thi, hỏi thi lên Lịch tổng; hạn ra đề, chấm thi ở cột KHÁC; mọi việc là đầu việc ở KÊ KHAI. Màu nhãn = kỳ thi."));
  }

  function rowNode(r, today) {
    var t = r.t, e = r.e;
    var row = el("div", "vc-row" + (r.done ? " done" : "") + (r.huy ? " huy" : ""));
    row.style.setProperty("--dot", dotColor(t.nguon ? t.nguon.dotKey : "_tay"));
    var d = el("div", "vc-date");
    if (e) { d.appendChild(el("b", "", dow(e.date) + " " + fmtS(e.date))); d.appendChild(el("span", "", e.start ? hText(e.start) + (e.end ? "–" + hText(e.end) : "") : "cả buổi")); }
    else if (t.tu && t.han) { d.appendChild(el("b", "", fmtS(t.han))); d.appendChild(el("span", "", "từ " + fmtS(t.tu))); }
    else if (t.han) { d.appendChild(el("b", "", fmtS(t.han))); d.appendChild(el("span", "", "hạn")); }
    else { d.appendChild(el("b", "", "—")); if (t.tu) d.appendChild(el("span", "", "từ " + fmtS(t.tu))); }
    row.appendChild(d);
    var m = el("div", "vc-main"), top = el("div", "vc-title");
    top.appendChild(el("span", "vc-chip", t.nguon ? t.nguon.dot : "Nhập tay"));
    top.appendChild(el("span", "vc-kind", ROLE_TEN[t.viec] || "Việc"));
    top.appendChild(el("strong", "", e ? (e.info || "").split("\n")[0] || t.ten : t.ten));
    m.appendChild(top);
    var sub = [];
    if (!e && t.hinhThuc) sub.push(t.hinhThuc);
    if (e && e.location) sub.push(e.location);
    if (t.cung) sub.push("Cùng: " + t.cung);
    if (t.ghiChu) sub.push(t.ghiChu);
    if (!e && t.tu && t.han && t.tu <= today && today <= t.han && !r.done) sub.unshift("Đang trong thời gian thực hiện");
    if (sub.length) m.appendChild(el("div", "vc-sub", sub.join(" · ")));
    m.appendChild(el("div", "vc-src", "Nguồn: " + (t.nguon && t.nguon.pct ? "Phân công thi · " : "") + nguonText(t.nguon) + (r.huy ? " · không còn trong phân công từ " + fmt(t.huy.ngay) : "")));
    if (e && !r.done) {
      var cf = conflicts(e);
      if (cf.length) m.appendChild(el("div", "vc-warn", "⚠ Trùng giờ: " + cf.map(function (x) { return x.title + " " + hText(x.start || ""); }).join("; ")));
    }
    row.appendChild(m);
    var act = el("div", "vc-act");
    if (editor() && !r.huy) {
      if (!e) {
        var b = el("button", "tool-btn" + (taskDone(t) ? "" : " primary"), taskDone(t) ? "Hoàn tác" : "Xong"); b.type = "button";
        b.addEventListener("click", function () { toggleDone(t); });
        act.appendChild(b);
      }
      var s = el("button", "tool-btn", "Sửa"); s.type = "button";
      s.addEventListener("click", function () { if (e) A().openEvent(e); else openForm(t); });
      act.appendChild(s);
    } else if (r.done) act.appendChild(el("span", "vc-ok", t.ngayHT ? "✓ " + fmtS(t.ngayHT) : "✓"));
    row.appendChild(act);
    return row;
  }

  function toggleDone(t) {
    var id = t.id, on = !taskDone(t);
    A().commit(function (data) {
      var x = data.tasks.filter(function (y) { return y.id === id; })[0];
      if (!x) return;
      if (on) x.ngayHT = todayISO(); else { delete x.ngayHT; delete x.ketThuc; }
    }).then(function () { A().render(); toast(on ? "Đã đánh dấu xong." : "Đã hoàn tác.", "ok"); })
      .catch(function (x) { toast(x.message || "Không lưu được.", "error"); });
  }

  /* ---------- Biểu mẫu việc (thêm việc khác; sửa ghi chú, ngày xong của việc đồng bộ) ---------- */
  var form = null, editing = null;
  function openForm(t) {
    if (!editor()) return;
    editing = t || null;
    form = $("#viecForm"); form.reset();
    $("#viecError").textContent = "";
    $("#viecDialogTitle").textContent = t ? "SỬA VIỆC" : "THÊM VIỆC KHÁC";
    var f = form.elements, s = t || { viec: "nhcht" }, synced = !!(t && t.nguon && t.nguon.pct);
    f.viec.value = s.viec && !isTimed(s) ? s.viec : "khac";
    f.ten.value = s.ten || ""; f.hp.value = s.hp || ""; f.lop.value = s.lop || "";
    f.hinhThuc.value = s.hinhThuc || ""; f.tu.value = s.tu || ""; f.han.value = s.han || "";
    f.cung.value = s.cung || ""; f.vb.value = s.nguon ? nguonText(s.nguon) : (s.vbTay || "");
    f.ghiChu.value = s.ghiChu || ""; f.ngayHT.value = s.ngayHT || "";
    // Việc đồng bộ: nội dung do Phân công thi quyết, chỉ sửa ghi chú và ngày xong
    ["viec", "ten", "hp", "lop", "hinhThuc", "tu", "han", "cung", "vb"].forEach(function (k) { f[k].disabled = synced; });
    f.vb.readOnly = !!s.nguon;
    $("#viecSyncNote").hidden = !synced;
    $("#deleteViec").hidden = !t || synced;
    $("#viecDialog").showModal();
  }
  function saveForm(e) {
    e.preventDefault();
    var f = form.elements, isNew = !editing, synced = !!(editing && editing.nguon && editing.nguon.pct);
    var x = isNew ? { id: uid("v"), ngayGiao: todayISO() } : JSON.parse(JSON.stringify(editing));
    if (!synced) {
      x.viec = f.viec.value; x.hp = f.hp.value.trim(); x.lop = f.lop.value.trim(); x.hinhThuc = f.hinhThuc.value.trim();
      x.ten = f.ten.value.trim() || ((ROLE_TEN[x.viec] || "") + (x.hp ? " " + x.hp : "") + (x.lop ? " – " + x.lop : "")).trim();
      x.tu = f.tu.value; x.han = f.han.value; x.cung = f.cung.value.trim();
      if (!x.nguon) x.vbTay = f.vb.value.trim();
      if (!x.ten) { $("#viecError").textContent = "Chưa nhập tên việc hoặc học phần."; return; }
      if (x.tu && x.han && x.tu > x.han) { $("#viecError").textContent = "“Từ ngày” phải trước hạn."; return; }
    }
    x.ghiChu = f.ghiChu.value.trim(); if (synced) x.ghiChuTay = true;
    if (f.ngayHT.value) x.ngayHT = f.ngayHT.value; else { delete x.ngayHT; if (!x.huy) delete x.ketThuc; }
    if (isNew) Object.assign(x, KK_MAP[x.viec](x));
    A().commit(function (data) {
      var i = data.tasks.findIndex(function (y) { return y.id === x.id; });
      if (i >= 0) data.tasks[i] = x; else data.tasks.push(x);
    }).then(function () { $("#viecDialog").close(); A().render(); toast(isNew ? "Đã thêm việc." : "Đã lưu.", "ok"); })
      .catch(function (er) { $("#viecError").textContent = er.message || "Không lưu được."; });
  }
  function deleteForm() {
    if (!editing) return;
    var id = editing.id;
    if (!confirm("Xóa việc “" + editing.ten + "”? (xóa cả đầu việc ở KÊ KHAI)")) return;
    A().commit(function (data) {
      data.tasks = data.tasks.filter(function (y) { return y.id !== id; });
      data.events.forEach(function (ev) { if (ev.taskId === id) delete ev.taskId; });
    }).then(function () { $("#viecDialog").close(); A().render(); toast("Đã xóa việc.", "ok"); })
      .catch(function (er) { $("#viecError").textContent = er.message || "Không xóa được."; });
  }

  function init() {
    var vf = $("#viecForm");
    if (!vf) return;
    vf.addEventListener("submit", saveForm);
    $("#deleteViec").addEventListener("click", deleteForm);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  root.PNW_VIEC = {
    render: render,
    maybeSync: maybeSync,
    syncNow: syncNow,
    weekItems: weekItems,
    openTask: function (t) { openForm(t); },
    roleName: function (v) { return ROLE_TEN[v] || "Việc"; },
    dotColor: dotColor,
    nguonText: nguonText,
    _test: { mine: mine, applyTo: applyTo, slug: slug }
  };
})(window);
