/*
  PHÚC NGUYÊN WORK — PHÂN HỆ VIỆC (việc được giao từ Tổ bộ môn)
  ---------------------------------------------------------------
  Luồng thông tin:
    Tệp phân công của Tổ trưởng (Excel, có phiên bản v2, v4, v7…)
      → Nhập ở tab VIỆC: lọc các dòng có tên mình (Hồ sơ kê khai → Họ tên)
      → Mỗi việc gắn NHÃN NGUỒN: đợt (khóa · học kỳ · cơ sở), văn bản, phiên bản, ngày tệp
      → Việc có giờ (coi thi, hỏi thi vấn đáp): thành buổi trên Lịch tổng (ô sáng/chiều/tối)
      → Việc có hạn (ra đề, chấm thi, phúc khảo, NHCHT, đề cương): hàng "Hạn & việc kéo dài"
        trên Lịch tổng + danh sách tab VIỆC
      → Mọi việc là ĐẦU VIỆC của tab KÊ KHAI (pnw/meta/tasks), nên tự vào quy đổi giờ chuẩn
    Nhập bản điều chỉnh của cùng đợt: so với bản cũ, chỉ báo việc của mình bị thêm, đổi, gỡ;
    việc bị gỡ được đánh dấu "đã thay thế" (giữ lịch sử, không xóa đầu việc).
  Trường bổ sung trên đầu việc: viec, key, nguon {dotKey, dot, vb, ban, ngay, file}, tu, han,
    hanUocTinh, hp, lop, hinhThuc, cung, ghiChu, huy {ban, ngay}.
  Trường bổ sung trên buổi (event): viecKey.
*/
(function (root) {
  "use strict";

  /* =================== BỘ ĐỌC TỆP PHÂN CÔNG (không phụ thuộc giao diện) =================== */
  var P = {};
  function pad(n) { return String(n).padStart(2, "0"); }
  function str(v) { return v == null ? "" : String(v).replace(/ /g, " ").trim(); }
  function low(s) { return str(s).normalize("NFC").toLowerCase().replace(/\s+/g, " "); }
  function fold(s) {
    return low(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ").trim();
  }
  P.fold = fold;

  // Mọi ngày trong chuỗi, kể cả "30/11" thiếu năm (lấy năm của ngày đầy đủ gần nhất)
  function datesIn(s, yearHint) {
    var out = [], re = /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/g, m, full = null;
    var tmp = [];
    while ((m = re.exec(str(s)))) tmp.push(m);
    tmp.forEach(function (x) { if (x[3]) full = full || +x[3]; });
    tmp.forEach(function (x) {
      var y = x[3] ? +x[3] : (full || yearHint || new Date().getFullYear());
      var d = +x[1], mo = +x[2];
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) out.push(y + "-" + pad(mo) + "-" + pad(d));
    });
    return out;
  }
  P.datesIn = datesIn;
  function excelDate(v) {
    if (v instanceof Date && !isNaN(v)) return v.getFullYear() + "-" + pad(v.getMonth() + 1) + "-" + pad(v.getDate());
    return "";
  }
  function cellDates(v, yearHint) { var e = excelDate(v); return e ? [e] : datesIn(v, yearHint); }

  // Các buổi trong chuỗi giờ: "09h00 và 10h30" → 2 buổi; "07h30 – 10h00" → 1 buổi có giờ kết thúc
  function timesIn(s) {
    var out = [];
    str(s).split(/,|;|\bvà\b|\n/).forEach(function (part) {
      var ts = [], re = /(\d{1,2})\s*h\s*(\d{2})?/gi, m;
      while ((m = re.exec(part))) { var h = +m[1]; if (h < 24) ts.push(pad(h) + ":" + (m[2] || "00")); }
      if (ts.length === 2 && /[–\-]/.test(part)) out.push({ start: ts[0], end: ts[1] });
      else ts.forEach(function (t) { out.push({ start: t }); });
    });
    return out;
  }
  P.timesIn = timesIn;

  function cleanName(n) {
    return str(n).replace(/^[-–•\d.\s]+/, "").replace(/^(PGS\.?\s*TS\.?|GS\.?\s*TS\.?|TS\.?|ThS\.?|CN\.?|NCS\.?)\s*/i, "").replace(/[.;,]+$/, "").trim();
  }
  function namesIn(s) {
    return str(s).split(/\n|\/|;|,|\s-\s|^-|\s+-(?=\s*(?:ThS|TS|PGS))/).map(cleanName).filter(function (x) { return x && /[A-Za-zÀ-ỹ]/.test(x) && x.split(" ").length >= 2; });
  }
  function hasName(s, me) { return !!me && fold(s).indexOf(fold(me)) >= 0; }

  /* Quy ước của sếp (01/12/2026):
     - Tệp không ghi hạn nộp đề → hạn = ngày thi − 10 ngày.
     - Nhắc nhập điểm (quá trình) các học phần mình dạy: hạn = ngày thi − 7 ngày, chỉ khi lớp mình dạy có trong kế hoạch thi. */
  var QU = { radeTruocThi: 10, diemTruocThi: 7,
    mon: ["Kỹ năng tư vấn pháp luật dân sự", "Công chứng, chứng thực", "Pháp luật đại cương", "Luật Đất đai", "Luật Dân sự"] };
  P.QU = QU;
  function shiftDate(s, n) { var p = s.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2] + n); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  P.shiftDate = shiftDate;
  function monKey(s) { return " " + fold(s).replace(/ trong linh vuc /g, " ") + " "; }
  // Các học phần mình dạy xuất hiện trong ô (ô lịch coi thi gộp nhiều học phần); khớp tên dài trước
  function monIn(cell) {
    var f = monKey(cell), out = [];
    QU.mon.slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (m) {
      var k = monKey(m);
      if (f.indexOf(k) >= 0) { out.push(m); f = f.split(k).join(" | "); }
    });
    return out;
  }
  P.monIn = monIn;

  var ROLE_TEN = { nhapdiem: "Nhập điểm", rade: "Ra đề", cham: "Chấm thi", hoithi: "Hỏi thi vấn đáp", coithi: "Coi thi", phuckhao: "Chấm phúc khảo", nhcht: "Biên soạn NHCHT", decuong: "Đề cương chi tiết", khac: "Việc khác" };
  P.ROLE_TEN = ROLE_TEN;

  function classify(h) {
    var t = low(h);
    if (!t) return null;
    if (/phúc khảo/.test(t)) return "phuckhao";
    if (/hạn nộp đề/.test(t)) return "deadline";
    if (/thời gian chấm|nhận đề, chấm|chấm thi \(dự kiến\)/.test(t)) return "chamTime";
    if (/ra đề/.test(t)) return "rade";
    if (/hỏi thi/.test(t)) return "hoithi";
    if (/coi thi/.test(t)) return "coithi";
    if (/chấm/.test(t)) return "cham";
    if (/^ngày thi/.test(t)) return "date";
    if (/^giờ thi/.test(t)) return "time";
    if (/^mã học phần/.test(t)) return "mahp";
    if (/^(tên học phần|môn thi|học phần thi)/.test(t)) return "hp";
    if (/^mã lớp/.test(t)) return "lop";
    if (/^hình thức/.test(t)) return "form";
    if (/phòng thi/.test(t)) return "phong";
    return null;
  }

  function metaOf(texts, fileName) {
    var all = texts.join(" \n ");
    var m, meta = { vb: "", hk: "", khoa: "", coSo: "", ban: "", ngay: "", file: fileName || "" };
    m = all.match(/((?:Công văn|Kế hoạch|Quyết định|Thông báo)\s+số\s+[^\s,()]*\d[^\s,()]*(?:\s+ngày\s+\d{1,2}\/\d{1,2}\/\d{4})?)/i);
    if (m) meta.vb = m[1].replace(/\s+/g, " ");
    m = all.match(/học kỳ\s+([IVX]+|\d)\b/i); if (m) meta.hk = m[1].toUpperCase();
    m = all.match(/khóa(?:\s+học)?\s+(\d{4})\s*[–-]\s*\d{4}/i) || all.match(/trúng tuyển năm\s+(\d{4})/i) || all.match(/khóa\s+(\d{4})/i);
    if (m) meta.khoa = "K" + m[1].slice(2);
    else { m = (all + " " + fileName).match(/\bK(\d{2})\b/); if (m) meta.khoa = "K" + m[1]; }
    var f = fold(all + " " + fileName);
    if (/da nang/.test(f)) meta.coSo = "Phân hiệu Đà Nẵng";
    else if (/tp ?hcm|ho chi minh|phhcm/.test(f)) meta.coSo = "Phân hiệu TP HCM";
    else meta.coSo = "Hà Nội";
    m = String(fileName || "").match(/[_\s.-]v(\d+)\b/i); if (m) meta.ban = "v" + m[1];
    else if (/final/i.test(fileName || "")) meta.ban = "final";
    if (/dieu.?chinh|điều chỉnh/i.test(fileName || "")) meta.ban = (meta.ban ? meta.ban + " " : "") + "điều chỉnh";
    m = String(fileName || "").match(/(20\d{2})[._-](\d{2})[._-](\d{2})/); if (m) meta.ngay = m[1] + "-" + m[2] + "-" + m[3];
    return meta;
  }
  P.dotLabel = function (n) { return [n.khoa, n.hk ? "HK " + n.hk : "", n.coSo].filter(Boolean).join(" · ") || "Đợt chưa đặt tên"; };
  P.dotKeyOf = function (n) { return fold(P.dotLabel(n)).replace(/ /g, "-"); };

  /*
    sheets: [{ name, rows: [[cell…]…] }] — rows lấy bằng XLSX.utils.sheet_to_json(ws, {header:1, raw:true, defval:""})
    Trả về mảng đợt: [{ meta, items, sheets: [tên trang đã đọc], skipped: [tên trang bỏ qua] }]
  */
  P.parse = function (sheets, fileName, me) {
    var groups = {}, order = [], first = null, skipped = [];
    var yHint = (String(fileName || "").match(/(20\d{2})/) || [])[1];
    yHint = yHint ? +yHint : null;
    sheets.forEach(function (sh) {
      var rows = sh.rows || [], hi = -1, cols = {}, exams = [], metaTexts = [sh.name.replace(/kh[oó]a\s*(\d{4})/i, "khóa $1")], items = [], seen = {};
      for (var i = 0; i < Math.min(rows.length, 15); i++) {
        var c = {}, n = 0;
        (rows[i] || []).forEach(function (v, j) { var k = classify(v); if (k && c[k] === undefined) { c[k] = j; n++; } });
        if (c.hp !== undefined && n >= 3) { hi = i; cols = c; break; }
      }
      if (hi < 0) { skipped.push(sh.name); return; }
      for (var t = 0; t < hi; t++) (rows[t] || []).forEach(function (v) { if (str(v)) metaTexts.push(str(v)); });
      var carry = {};
      for (var r = hi + 1; r < rows.length; r++) {
        var row = rows[r] || [];
        var get = function (k) { return cols[k] === undefined ? "" : row[cols[k]]; };
        var hpRaw = str(get("hp"));
        if (!row.some(function (v) { return str(v); })) continue;
        if (/^(ghi chú|tổng)/i.test(str(row[0])) || /^(ghi chú|tổng)/i.test(hpRaw)) continue;
        var sameSubject = !hpRaw;
        var v = {};
        Object.keys(cols).forEach(function (k) {
          var x = get(k);
          var group = ["date", "time"].indexOf(k) >= 0;                       // nhóm theo ngày thi
          var subj = ["hp", "mahp", "form", "deadline", "rade", "phuckhao", "chamTime", "cham", "lop"].indexOf(k) >= 0; // gộp ô theo học phần
          if (!str(x) && !(x instanceof Date) && (group || (subj && sameSubject))) x = carry[k];
          v[k] = x;
          if (str(x) || x instanceof Date) carry[k] = x;
        });
        var hp = str(v.hp).replace(/\s*\((viết|vấn đáp|thực hành)\)\s*$/i, "");
        if (!hp) continue;
        var form = str(v.form), lop = str(v.lop).replace(/\s+/g, " ");
        var dateCell = v.date, dDates = cellDates(dateCell, yHint);
        var dTimes = timesIn(str(dateCell)).concat(cols.time !== undefined ? timesIn(str(v.time)) : []);
        var lopIn = (str(dateCell).match(/\(lớp\s*([^)]+)\)/i) || [])[1];
        if (lopIn) lop = lopIn.trim();
        var vanDap = /vấn đáp/i.test(form + " " + str(v.time) + " " + str(v.hp));
        if (dDates.length) monIn(str(v.hp)).forEach(function (m) { exams.push({ mon: m, lop: lop, date: dDates[0], sheet: sh.name }); });
        var push = function (it) {
          if (seen[it.key]) return;
          seen[it.key] = true;
          it.sheet = sh.name; it.hp = it.hp || hp; it.hinhThuc = form; it.ten = it.ten || (ROLE_TEN[it.viec] + " " + hp + (it.lop ? " – " + it.lop : ""));
          items.push(it);
        };
        var others = function (cell) { return namesIn(cell).filter(function (x) { return !hasName(x, me); }).filter(function (x) { return !/giảng viên học viện/i.test(x); }).join(", "); };

        if (cols.rade !== undefined && hasName(v.rade, me)) {
          var dl = cellDates(v.deadline, yHint), han = dl[dl.length - 1] || "", uoc = false;
          if (!han && dDates.length) { han = shiftDate(dDates[0], -QU.radeTruocThi); uoc = true; }
          push({ viec: "rade", key: "rade|" + fold(hp), han: han, hanUocTinh: uoc, cung: others(v.rade), lop: "" });
        }
        if (cols.cham !== undefined && hasName(v.cham, me)) {
          if (vanDap && dDates.length && dTimes.length) {
            push({ viec: "hoithi", key: "hoithi|" + fold(hp) + "|" + fold(lop) + "|" + dDates[0], date: dDates[0], start: dTimes[0].start, lop: lop, cung: others(v.cham), phong: str(v.phong) });
          } else {
            var ct = cellDates(v.chamTime, yHint), tu = "", hc = "";
            if (ct.length >= 2) { tu = ct[0]; hc = ct[ct.length - 1]; }
            else if (ct.length === 1) { if (/từ|nhận/i.test(str(v.chamTime))) tu = ct[0]; else hc = ct[0]; }
            if (!tu && !hc && dDates.length) tu = dDates[dDates.length - 1];
            push({ viec: "cham", key: "cham|" + fold(hp) + "|" + fold(lop), tu: tu, han: hc, lop: lop, cung: others(v.cham) });
          }
        }
        if (cols.hoithi !== undefined && hasName(v.hoithi, me) && dDates.length) {
          var tm = dTimes[0] || {};
          push({ viec: vanDap ? "hoithi" : "coithi", key: (vanDap ? "hoithi|" : "coithi|") + fold(hp) + "|" + fold(lop) + "|" + dDates[0], date: dDates[0], start: tm.start || "", lop: lop, cung: others(v.hoithi), phong: str(v.phong) });
        }
        if (cols.coithi !== undefined && hasName(v.coithi, me) && dDates.length) {
          var ts = cols.time !== undefined ? timesIn(str(v.time)) : dTimes;
          if (!ts.length) ts = [{ start: "" }];
          ts.forEach(function (x) {
            push({ viec: "coithi", key: "coithi|" + dDates[0] + "|" + x.start, date: dDates[0], start: x.start, end: x.end || "", ten: "Coi thi" + (/vấn đáp/i.test(str(v.time)) ? " (vấn đáp)" : ""),
              hp: hp, lop: "", cung: others(v.coithi), phong: str(v.phong) });
          });
        }
        if (cols.phuckhao !== undefined && hasName(v.phuckhao, me)) {
          var ct2 = cellDates(v.chamTime, yHint);
          push({ viec: "phuckhao", key: "phuckhao|" + fold(hp), tu: ct2[ct2.length - 1] || "", han: "", lop: "", cung: others(v.phuckhao) });
        }
      }
      // Mỗi trang tính một đợt riêng (tệp Phân hiệu có nhiều khóa); trang thiếu thông tin kế thừa trang đầu
      var meta = metaOf(metaTexts, fileName);
      if (first) ["vb", "hk", "khoa"].forEach(function (k) { if (!meta[k]) meta[k] = first.meta[k]; });
      meta.dot = P.dotLabel(meta); meta.dotKey = P.dotKeyOf(meta);
      var g = groups[meta.dotKey];
      if (!g) { g = groups[meta.dotKey] = { meta: meta, items: [], exams: [], sheets: [], skipped: skipped }; order.push(g); }
      if (!first) first = g;
      g.sheets.push(sh.name);
      items.forEach(function (it) { if (!g.items.some(function (x) { return x.key === it.key; })) g.items.push(it); });
      g.exams = g.exams.concat(exams);
    });
    order.forEach(function (g) {
      g.items.sort(function (a, b) { return (a.date || a.han || a.tu || "9").localeCompare(b.date || b.han || b.tu || "9") || (a.start || "").localeCompare(b.start || ""); });
    });
    return order;
  };

  if (typeof module !== "undefined" && module.exports) { module.exports = P; return; }
  root.PNW_VIEC_PARSE = P;

  /* =================== GIAO DIỆN TAB VIỆC =================== */
  function A() { return root.PNW_APP; }
  function D() { var a = A(); return a ? a.data() : { events: [], tasks: [], profile: {} }; }
  var $ = function (s) { return document.querySelector(s); };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function todayISO() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseD(s) { var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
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

  var PALETTE = ["#1f527d", "#8a4b0f", "#1f7a4d", "#6b3fa0", "#b3261e", "#0f6e7a", "#7a5c0f", "#a0306b"];
  function dotColor(key) { var h = 0; String(key || "").split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return PALETTE[h % PALETTE.length]; }
  function nguonText(n) {
    if (!n) return "Nhập tay";
    return [n.dot, n.vb, n.ban ? "bản " + n.ban : "", n.ngay ? "tệp ngày " + fmt(n.ngay) : ""].filter(Boolean).join(" · ");
  }

  var KK_MAP = {
    nhapdiem: function () { return { nhom: "khac", loai: "khac", kpi: "" }; },
    rade: function (t) { var f = low(t.hinhThuc); return { nhom: "gangiang", loai: /vấn đáp/.test(f) ? "rade_vd" : /bài tập lớn|tiểu luận/.test(f) ? "rade_btl" : /trắc nghiệm/.test(f) ? "rade_tn" : "rade_tl", kpi: "tx" }; },
    cham: function (t) { var f = low(t.hinhThuc); return { nhom: "gangiang", loai: /vấn đáp|bài tập lớn|tiểu luận/.test(f) ? "cham_vd" : /trắc nghiệm/.test(f) ? "cham_tn" : "cham_tl", kpi: "tx" }; },
    hoithi: function () { return { nhom: "gangiang", loai: "cham_vd", kpi: "tx" }; },
    coithi: function () { return { nhom: "gangiang", loai: "coithi", kpi: "tx" }; },
    phuckhao: function () { return { nhom: "khac", loai: "khac", kpi: "tx" }; },
    nhcht: function () { return { nhom: "gangiang", loai: "rade_tn", kpi: "tx" }; },
    decuong: function () { return { nhom: "nckh", loai: "soan_ct", kpi: "tx" }; },
    khac: function () { return { nhom: "khac", loai: "khac", kpi: "tx" }; }
  };

  /* ---------- Dữ liệu dẫn xuất ---------- */
  function viecTasks() { return (D().tasks || []).filter(function (t) { return t.viec; }); }
  function eventsOf(t) { return (D().events || []).filter(function (e) { return e.taskId === t.id; }); }
  function isTimed(t) { return t.viec === "coithi" || t.viec === "hoithi"; }
  function taskDone(t) { return !!(t.ngayHT || t.ketThuc); }
  function evEnd(e) { return e.end || (e.start ? addMin(e.start, 90) : ""); }
  function evPast(e, now) {
    var today = todayISO();
    if (e.date !== today) return e.date < today;
    var m = mins(evEnd(e)); return m != null && m <= now;
  }
  function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }

  // Danh sách mục hiển thị: việc có hạn = một mục; việc có giờ = mỗi buổi một mục
  function rows() {
    var out = [], now = nowMin();
    viecTasks().forEach(function (t) {
      if (t.huy) { out.push({ t: t, due: t.han || t.tu || "", huy: true }); return; }
      if (isTimed(t)) {
        eventsOf(t).forEach(function (e) { out.push({ t: t, e: e, due: e.date, done: evPast(e, now) }); });
        return;
      }
      out.push({ t: t, due: t.han || "", done: taskDone(t) });
    });
    return out;
  }
  function conflicts(e) {
    var s = mins(e.start), en = mins(evEnd(e));
    if (s == null) return [];
    return (D().events || []).filter(function (x) {
      if (x.id === e.id || x.date !== e.date) return false;
      if (x.mode === "deadline") return false;
      var xs = x.mode === "time" ? mins(x.start) : x.mode === "session" ? { 1: 480, 2: 840, 3: 1080 }[x.session] : 480;
      var xe = x.mode === "time" ? (x.end ? mins(x.end) : xs + 90) : x.mode === "allday" ? 1050 : xs + 240;
      return xs < en && s < xe;
    });
  }

  /* ---------- Cho Lịch tổng: hạn chót và việc kéo dài trong tuần ---------- */
  function weekItems(from) {
    var to = addDays(from, 6), dl = [], ranges = [];
    viecTasks().forEach(function (t) {
      if (t.huy || isTimed(t)) return;
      if (t.tu && t.han && t.tu < t.han) {
        if (t.tu <= to && t.han >= from) ranges.push({ t: t, a: t.tu < from ? from : t.tu, b: t.han > to ? to : t.han, cutL: t.tu < from, cutR: t.han > to, done: taskDone(t) });
      } else if (t.han && t.han >= from && t.han <= to) dl.push({ t: t, date: t.han, done: taskDone(t) });
    });
    return { deadlines: dl, ranges: ranges };
  }

  /* ---------- Tab VIỆC ---------- */
  var ui = { dot: "", showDone: false };

  function render() {
    var box = $("#viecBody");
    if (!box) return;
    box.innerHTML = "";
    var tools = el("div", "kk-tools vc-tools");
    if (editor()) {
      var bAdd = el("button", "tool-btn primary", "+ Thêm việc"); bAdd.type = "button";
      bAdd.addEventListener("click", function () { openForm(null); });
      var bImp = el("button", "tool-btn primary", "Nhập tệp phân công"); bImp.type = "button";
      bImp.addEventListener("click", openImport);
      tools.appendChild(bAdd); tools.appendChild(bImp);
    }
    var dots = {};
    viecTasks().forEach(function (t) { var k = t.nguon ? t.nguon.dotKey : "_tay"; dots[k] = t.nguon ? t.nguon.dot : "Nhập tay"; });
    var lab = el("label", "field-inline"); lab.appendChild(el("span", "lbl", "Đợt"));
    var sel = el("select"); [["", "Tất cả"]].concat(Object.keys(dots).map(function (k) { return [k, dots[k]]; })).forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; sel.appendChild(op); });
    sel.value = dots[ui.dot] ? ui.dot : ""; sel.addEventListener("change", function () { ui.dot = this.value; render(); });
    lab.appendChild(sel); tools.appendChild(lab);
    var cb = el("label", "kk-check"); var ci = el("input"); ci.type = "checkbox"; ci.checked = ui.showDone;
    ci.addEventListener("change", function () { ui.showDone = this.checked; render(); });
    cb.appendChild(ci); cb.appendChild(document.createTextNode(" Hiện việc đã xong, đã thay thế")); tools.appendChild(cb);
    box.appendChild(tools);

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
      if (!list.length) return;
      if ((g[0] === "xong" || g[0] === "huy") && !ui.showDone) return;
      list.sort(function (a, b) { return (a.due || "9").localeCompare(b.due || "9") || ((a.e && a.e.start) || "").localeCompare((b.e && b.e.start) || ""); });
      if (g[0] === "xong") list.reverse();
      total += list.length;
      var sec = el("section", "vc-group vc-" + g[0]);
      sec.appendChild(el("h3", "stats-group-title", g[1] + " · " + list.length));
      list.forEach(function (r) { sec.appendChild(rowNode(r, today)); });
      box.appendChild(sec);
    });
    if (!total) box.appendChild(el("p", "empty-note", viecTasks().length ? "Không còn việc nào đang chờ. Tích “Hiện việc đã xong” để xem lại." : "Chưa có việc nào. Bấm BIÊN TẬP → “Nhập tệp phân công” để đưa tệp của Tổ trưởng vào."));
    box.appendChild(el("p", "legend", "Luồng: tệp phân công → lọc dòng có tên “" + myName() + "” (sửa ở KÊ KHAI → Hồ sơ) → việc có giờ lên ô sáng/chiều/tối của Lịch tổng; việc có hạn lên hàng “Hạn” và thanh việc kéo dài; mọi việc là đầu việc ở KÊ KHAI. Màu nhãn = đợt; dòng nguồn ghi văn bản, phiên bản, ngày tệp."));
  }

  function rowNode(r, today) {
    var t = r.t, e = r.e;
    var row = el("div", "vc-row" + (r.done ? " done" : "") + (r.huy ? " huy" : ""));
    var color = dotColor(t.nguon ? t.nguon.dotKey : "_tay");
    row.style.setProperty("--dot", color);
    var d = el("div", "vc-date");
    if (e) { d.appendChild(el("b", "", dow(e.date) + " " + fmtS(e.date))); d.appendChild(el("span", "", hText(e.start) + (e.end ? "–" + hText(e.end) : ""))); }
    else if (t.tu && t.han) { d.appendChild(el("b", "", fmtS(t.han))); d.appendChild(el("span", "", "từ " + fmtS(t.tu))); }
    else if (t.han) { d.appendChild(el("b", "", fmtS(t.han))); d.appendChild(el("span", "", t.hanUocTinh ? "hạn quy ước" : "hạn")); }
    else { d.appendChild(el("b", "", "—")); if (t.tu) d.appendChild(el("span", "", "sau " + fmtS(t.tu))); }
    row.appendChild(d);
    var m = el("div", "vc-main");
    var top = el("div", "vc-title");
    top.appendChild(el("span", "vc-chip", t.nguon ? t.nguon.dot : "Nhập tay"));
    top.appendChild(el("span", "vc-kind", ROLE_TEN[t.viec] || "Việc"));
    top.appendChild(el("strong", "", e ? (e.title || t.ten) : t.ten));
    m.appendChild(top);
    var sub = [];
    if (e && e.info) sub.push(e.info.split("\n")[0]);
    if (!e && t.lop) sub.push("Lớp " + t.lop);
    if (t.hinhThuc && !e) sub.push(t.hinhThuc);
    if (e && e.location) sub.push(e.location);
    if (t.cung) sub.push("Cùng: " + t.cung);
    if (t.ghiChu) sub.push(t.ghiChu);
    if (!e && t.tu && t.han && t.tu <= today && today <= t.han && !r.done) sub.unshift("Đang trong thời gian thực hiện");
    if (sub.length) m.appendChild(el("div", "vc-sub", sub.join(" · ")));
    m.appendChild(el("div", "vc-src", "Nguồn: " + nguonText(t.nguon) + (r.huy ? " · bị gỡ ở bản " + (t.huy.ban || "") + (t.huy.ngay ? " (" + fmt(t.huy.ngay) + ")" : "") : "")));
    if (e && !r.done) {
      var cf = conflicts(e);
      if (cf.length) m.appendChild(el("div", "vc-warn", "⚠ Trùng giờ: " + cf.map(function (x) { return x.title + " " + (x.start ? hText(x.start) : ""); }).join("; ")));
    }
    row.appendChild(m);
    var act = el("div", "vc-act");
    if (editor() && !r.huy) {
      if (!e) {
        var b = el("button", "tool-btn" + (taskDone(t) ? "" : " primary"), taskDone(t) ? "Hoàn tác" : "Xong"); b.type = "button";
        b.addEventListener("click", function (ev) { ev.stopPropagation(); toggleDone(t); });
        act.appendChild(b);
      }
      var s = el("button", "tool-btn", "Sửa"); s.type = "button";
      s.addEventListener("click", function (ev) { ev.stopPropagation(); if (e) A().openEvent(e); else openForm(t); });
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

  /* ---------- Biểu mẫu thêm, sửa việc có hạn ---------- */
  var form = null, editing = null;
  function openForm(t) {
    if (!editor()) return;
    editing = t || null;
    var dlg = $("#viecDialog"); form = $("#viecForm");
    form.reset();
    $("#viecError").textContent = "";
    $("#viecDialogTitle").textContent = t ? "SỬA VIỆC" : "THÊM VIỆC";
    var f = form.elements, s = t || { viec: "rade" };
    f.viec.value = s.viec && !isTimed(s) ? s.viec : "rade";
    f.ten.value = s.ten || ""; f.hp.value = s.hp || ""; f.lop.value = s.lop || "";
    f.hinhThuc.value = s.hinhThuc || ""; f.tu.value = s.tu || ""; f.han.value = s.han || "";
    f.cung.value = s.cung || ""; f.vb.value = s.nguon ? nguonText(s.nguon) : (s.vbTay || "");
    f.vb.readOnly = !!s.nguon; f.ghiChu.value = s.ghiChu || ""; f.ngayHT.value = s.ngayHT || "";
    $("#deleteViec").hidden = !t;
    dlg.showModal();
  }
  function saveForm(e) {
    e.preventDefault();
    var f = form.elements, isNew = !editing;
    var x = isNew ? { id: uid("v"), ngayGiao: todayISO() } : JSON.parse(JSON.stringify(editing));
    x.viec = f.viec.value; x.hp = f.hp.value.trim(); x.lop = f.lop.value.trim(); x.hinhThuc = f.hinhThuc.value.trim();
    x.ten = f.ten.value.trim() || ((ROLE_TEN[x.viec] || "") + (x.hp ? " " + x.hp : "") + (x.lop ? " – " + x.lop : "")).trim();
    x.tu = f.tu.value; x.han = f.han.value; x.cung = f.cung.value.trim(); x.ghiChu = f.ghiChu.value.trim();
    if (!x.nguon) x.vbTay = f.vb.value.trim();
    if (f.ngayHT.value) x.ngayHT = f.ngayHT.value; else delete x.ngayHT;
    delete x.hanUocTinh;
    if (!x.ten) { $("#viecError").textContent = "Chưa nhập tên việc hoặc học phần."; return; }
    if (x.tu && x.han && x.tu > x.han) { $("#viecError").textContent = "“Từ ngày” phải trước hạn."; return; }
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

  /* ---------- Nhắc nhập điểm: lớp mình dạy có trong kế hoạch thi ---------- */
  function codesIn(s) { return str(s).toUpperCase().match(/\b\d{4}[A-Z]{2,}\b/g) || []; }
  function nhapDiemItems(g) {
    var classes = (D().tasks || []).filter(function (t) { return t.nhom === "giang" && !t.viec; })
      .map(function (t) { return { mon: monKey(t.hp || t.ten || ""), codes: codesIn(t.lop) }; });
    var withLop = {};
    (g.exams || []).forEach(function (x) { if (x.lop) withLop[x.mon + "|" + x.date] = true; });
    var seenK = {}, out = [];
    (g.exams || []).forEach(function (x) {
      if (!x.lop && withLop[x.mon + "|" + x.date]) return;
      var key = "nhapdiem|" + fold(x.mon) + "|" + (x.lop ? fold(x.lop) : x.date);
      if (seenK[key]) return; seenK[key] = true;
      var why = "", on = true, codes = codesIn(x.lop);
      if (!classes.length) why = "chưa đối chiếu được lớp: KÊ KHAI chưa có lớp học phần nào";
      else if (codes.length) {
        on = classes.some(function (c) { return c.codes.some(function (k) { return codes.indexOf(k) >= 0; }); });
        if (!on) why = "không thấy lớp " + x.lop + " trong các lớp học phần ở KÊ KHAI";
      } else {
        on = classes.some(function (c) { return c.mon.indexOf(monKey(x.mon)) >= 0; });
        why = on ? "khớp theo tên học phần (tệp không ghi mã lớp)" : "chưa có lớp " + x.mon + " ở KÊ KHAI";
      }
      out.push({ viec: "nhapdiem", key: key, hp: x.mon, lop: x.lop || "", hinhThuc: "", han: P.shiftDate(x.date, -QU.diemTruocThi), thi: x.date,
        ten: "Nhập điểm " + x.mon + (x.lop ? " – " + x.lop : "") + " (thi " + fmtS(x.date) + ")", cung: "", _match: on, _matchWhy: why });
    });
    return out;
  }
  function prepare(g) {
    g.items = g.items.filter(function (it) { return it.viec !== "nhapdiem"; }).concat(nhapDiemItems(g));
    return g;
  }

  /* ---------- Nhập tệp phân công ---------- */
  var imp = { files: [], seed: false };
  function openImport() {
    if (!editor()) return;
    imp.files = []; imp.seed = false;
    $("#impIntro").hidden = false; $("#impSeedNote").hidden = true; $("#impFileWrap").hidden = false;
    $("#impFile").value = "";
    $("#impList").innerHTML = "";
    $("#impError").textContent = "";
    $("#impMe").textContent = myName();
    $("#impGo").disabled = true;
    $("#importDialog").showModal();
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      if (/\.docx?$/i.test(file.name)) { reject(new Error(file.name + ": tệp Word chưa đọc tự động được — thêm tay bằng nút “+ Thêm việc”.")); return; }
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var wb = XLSX.read(new Uint8Array(fr.result), { type: "array", cellDates: true });
          var sheets = wb.SheetNames.map(function (n) { return { name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" }) }; });
          resolve(P.parse(sheets, file.name, myName()));
        } catch (x) { reject(new Error(file.name + ": không đọc được (" + x.message + ")")); }
      };
      fr.onerror = function () { reject(new Error(file.name + ": không đọc được tệp.")); };
      fr.readAsArrayBuffer(file);
    });
  }

  function evKey(e) { return e.date + "|" + (e.start || ""); }
  // So sánh với dữ liệu hiện có của cùng đợt
  function diffOf(res) {
    var dk = res.meta.dotKey, data = D();
    var oldTasks = data.tasks.filter(function (t) { return t.viec && t.nguon && t.nguon.dotKey === dk && !t.huy; });
    var oldByKey = {};
    oldTasks.forEach(function (t) {
      if (t.viec === "coithi") eventsOf(t).forEach(function (e) { if (e.viecKey) oldByKey[e.viecKey] = { t: t, e: e }; });
      else oldByKey[t.key] = { t: t };
    });
    var allEvByKey = {};
    data.events.forEach(function (e) { if (e.category === "invigilation" && e.start) allEvByKey[evKey(e)] = e; });
    var newKeys = {};
    res.items.forEach(function (it) {
      newKeys[it.key] = true;
      var o = oldByKey[it.key];
      it._state = "moi"; it._why = it._matchWhy || ""; it._on = it._match !== false;
      if (o) {
        var ch = [];
        if (!o.e) {
          if ((o.t.han || "") !== (it.han || "")) ch.push("hạn " + (fmt(o.t.han) || "—") + " → " + (fmt(it.han) || "—"));
          if ((o.t.tu || "") !== (it.tu || "")) ch.push("từ " + (fmt(o.t.tu) || "—") + " → " + (fmt(it.tu) || "—"));
          if ((o.t.cung || "") !== (it.cung || "")) ch.push("người cùng làm: " + (o.t.cung || "—") + " → " + (it.cung || "—"));
          if (it.viec === "hoithi") { var oe = eventsOf(o.t)[0]; if (oe && (oe.start || "") !== (it.start || "")) ch.push("giờ " + hText(oe.start) + " → " + hText(it.start)); }
        }
        it._state = ch.length ? "doi" : "giu"; it._why = ch.join("; "); it._old = o; it._on = !!ch.length;
        if (it._state === "giu" && it.viec === "nhapdiem") it._why = "";
      } else if (it.viec === "coithi" && allEvByKey[evKey(it)]) {
        it._state = "co"; it._why = "đã có trên lịch: " + allEvByKey[evKey(it)].title; it._link = allEvByKey[evKey(it)]; it._on = true;
      }
    });
    var removed = Object.keys(oldByKey).filter(function (k) { return !newKeys[k]; }).map(function (k) { var o = oldByKey[k]; return { key: k, t: o.t, e: o.e, _on: true }; });
    return { removed: removed };
  }

  var STATE_TEN = { moi: "Mới", doi: "Thay đổi", giu: "Giữ nguyên", co: "Gắn vào buổi đã có" };
  function itemWhen(it) {
    if (it.date) return dow(it.date) + " " + fmt(it.date) + (it.start ? " " + hText(it.start) + (it.end ? "–" + hText(it.end) : "") : "");
    if (it.tu && it.han) return fmt(it.tu) + " → " + fmt(it.han);
    if (it.han) return "Hạn " + fmt(it.han) + (it.hanUocTinh ? " (quy ước: trước thi " + QU.radeTruocThi + " ngày)" : "");
    if (it.tu) return "Sau " + fmt(it.tu) + " (chờ thông báo)";
    return "Chưa có ngày";
  }

  function renderImport() {
    var list = $("#impList"); list.innerHTML = "";
    var any = false;
    imp.files.forEach(function (f, fi) {
      var sec = el("section", "imp-file");
      if (f.error) { sec.appendChild(el("p", "form-error", f.error)); list.appendChild(sec); return; }
      var res = f.res, m = res.meta;
      sec.style.setProperty("--dot", dotColor(m.dotKey));
      sec.appendChild(el("h4", "", f.name));
      var grid = el("div", "imp-meta");
      [["khoa", "Khóa"], ["hk", "Học kỳ"], ["coSo", "Cơ sở"], ["vb", "Văn bản giao"], ["ban", "Phiên bản"], ["ngay", "Ngày tệp"]].forEach(function (p) {
        var lab = el("label", "field"); lab.appendChild(el("span", "lbl", p[1]));
        var inp = el("input"); inp.type = p[0] === "ngay" ? "date" : "text"; inp.value = m[p[0]] || "";
        inp.addEventListener("change", function () {
          m[p[0]] = this.value.trim();
          if (["khoa", "hk", "coSo"].indexOf(p[0]) >= 0) { m.dot = P.dotLabel(m); m.dotKey = P.dotKeyOf(m); f.diff = diffOf(res); renderImport(); }
        });
        lab.appendChild(inp); grid.appendChild(lab);
      });
      sec.appendChild(grid);
      var sk = res.skipped || [];
      sec.appendChild(el("p", "vc-src", "Đợt: " + m.dot + (res.sheets && res.sheets.length ? " · đọc trang " + res.sheets.map(function (s) { return "“" + s + "”"; }).join(", ") : " · nhập tay theo tệp Word") +
        (sk.length ? " · bỏ qua " + sk.map(function (s) { return "“" + s + "”"; }).join(", ") + " (không phải bảng phân công)" : "")));
      if (!res.items.length && !f.diff.removed.length) { sec.appendChild(el("p", "form-error", "Không thấy tên “" + myName() + "” trong tệp.")); list.appendChild(sec); return; }
      var tb = el("table", "stats-table imp-table"), body = el("tbody");
      res.items.forEach(function (it) {
        var tr = el("tr", "st-" + it._state);
        var c0 = el("td"), ck = el("input"); ck.type = "checkbox"; ck.checked = it._on; ck.disabled = it._state === "giu";
        ck.addEventListener("change", function () { it._on = this.checked; });
        c0.appendChild(ck); tr.appendChild(c0);
        tr.appendChild(el("td", "nowrap", STATE_TEN[it._state]));
        tr.appendChild(el("td", "nowrap", itemWhen(it)));
        var c3 = el("td"); c3.appendChild(el("b", "", ROLE_TEN[it.viec] + ": ")); c3.appendChild(document.createTextNode(it.viec === "coithi" ? it.hp : it.hp + (it.lop ? " – " + it.lop : "")));
        if (it.cung) c3.appendChild(el("div", "vc-sub", "Cùng: " + it.cung));
        if (it._why) c3.appendChild(el("div", "vc-warn", it._why));
        tr.appendChild(c3);
        body.appendChild(tr);
        if (it._on) any = true;
      });
      f.diff.removed.forEach(function (r) {
        var tr = el("tr", "st-go");
        var c0 = el("td"), ck = el("input"); ck.type = "checkbox"; ck.checked = r._on;
        ck.addEventListener("change", function () { r._on = this.checked; });
        c0.appendChild(ck); tr.appendChild(c0);
        tr.appendChild(el("td", "nowrap", "Bị gỡ"));
        tr.appendChild(el("td", "nowrap", r.e ? dow(r.e.date) + " " + fmt(r.e.date) + " " + hText(r.e.start) : (r.t.han ? "Hạn " + fmt(r.t.han) : "")));
        tr.appendChild(el("td", "", (r.e ? r.e.title + " · " + (r.e.info || "").split("\n")[0] : r.t.ten) + " — có ở bản trước, không còn ở bản này"));
        body.appendChild(tr);
        if (r._on) any = true;
      });
      tb.appendChild(body); sec.appendChild(tb);
      list.appendChild(sec);
    });
    $("#impGo").disabled = !any;
  }

  function onFiles() {
    var files = Array.prototype.slice.call($("#impFile").files || []);
    if (!files.length) return;
    $("#impError").textContent = "Đang đọc tệp…";
    var go = function () {
      Promise.all(files.map(function (file) {
        return readFile(file).then(function (groups) {
          if (!groups.length) return [{ name: file.name, error: file.name + ": không thấy bảng phân công (cần cột tên học phần/môn thi và cột phân công)." }];
          return groups.map(function (res) { prepare(res); return { name: file.name + (groups.length > 1 ? " — trang " + res.sheets.join(", ") : ""), res: res, diff: diffOf(res) }; });
        }, function (x) { return [{ name: file.name, error: x.message }]; });
      })).then(function (nested) {
        var out = [].concat.apply([], nested);
        // Ngày tệp cũ trước, để bản mới nhất ghi sau cùng
        out.sort(function (a, b) { return ((a.res && a.res.meta.ngay) || "").localeCompare((b.res && b.res.meta.ngay) || ""); });
        imp.files = out; $("#impError").textContent = ""; renderImport();
      });
    };
    if (root.XLSX) go();
    else A().loadScript("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js").then(go).catch(function () { $("#impError").textContent = "Không tải được thư viện đọc Excel. Kiểm tra mạng rồi thử lại."; });
  }

  function nguonOf(m) { return { dotKey: m.dotKey, dot: m.dot, vb: m.vb || "", ban: m.ban || "", ngay: m.ngay || "", file: m.file || "" }; }

  function applyImport() {
    var n = { add: 0, upd: 0, rm: 0, dup: 0 };
    $("#impGo").disabled = true;
    var seedRun = imp.seed;
    A().commit(function (data) {
      if (seedRun) data.profile.viecSeed = SEED_VER;
      var byId = function (id) { return data.tasks.filter(function (t) { return t.id === id; })[0]; };
      // Buổi coi thi đã có (kể cả vừa thêm từ tệp khác trong cùng lần nhập): không tạo trùng
      var evHas = {};
      data.events.forEach(function (e) { if (e.category === "invigilation" && e.start) evHas[evKey(e)] = e; });
      imp.files.forEach(function (f) {
        if (f.error) return;
        var m = f.res.meta, ng = nguonOf(m);
        var label = ng.dot + (ng.ban ? " · bản " + ng.ban : "");
        // Đầu việc coi thi của đợt (một đầu việc cho cả đợt, mỗi buổi là một buổi trên lịch)
        var coiThi = function () {
          var t = data.tasks.filter(function (x) { return x.viec === "coithi" && x.nguon && x.nguon.dotKey === m.dotKey && !x.huy; })[0];
          if (!t) { t = Object.assign({ id: uid("v"), viec: "coithi", key: "coithi|" + m.dotKey, ten: "Coi thi – " + m.dot, nguon: ng, ngayGiao: m.ngay || todayISO(), phut: 90 }, KK_MAP.coithi()); data.tasks.push(t); }
          t.nguon = ng;
          return t;
        };
        f.res.items.forEach(function (it) {
          if (!it._on) return;
          if (it.viec === "coithi") {
            var ct = coiThi();
            if (it._state === "co") { var le = data.events.filter(function (e) { return e.id === it._link.id; })[0]; if (le) { le.taskId = le.taskId || ct.id; le.viecKey = it.key; n.upd++; } return; }
            if (evHas[evKey(it)]) { var de = evHas[evKey(it)]; if (!de.taskId) de.taskId = ct.id; if (!de.viecKey) de.viecKey = it.key; n.dup++; return; }
            var ne = { id: uid("e"), title: (it.ten || "Coi thi").toUpperCase(), category: "invigilation", date: it.date, mode: it.start ? "time" : "session", start: it.start || undefined, end: it.start ? (it.end || addMin(it.start, 90)) : undefined, session: it.start ? undefined : 1,
              location: it.phong || "", info: it.hp + "\nNguồn: " + label, taskId: ct.id, viecKey: it.key };
            data.events.push(ne); evHas[evKey(ne)] = ne;
            if (!ct.han || it.date > ct.han) ct.han = it.date;
            n.add++;
            return;
          }
          var t;
          if (it._state === "doi" || it._state === "giu") t = byId(it._old.t.id);
          if (!t) { t = Object.assign({ id: uid("v"), ngayGiao: m.ngay || todayISO() }, KK_MAP[it.viec](it)); data.tasks.push(t); n.add++; } else n.upd++;
          if (it.ngayHT && !t.ngayHT) t.ngayHT = it.ngayHT;
          if (it.ghiChu) t.ghiChu = it.ghiChu;
          if (it.thi) t.thi = it.thi;
          t.viec = it.viec; t.key = it.key; t.ten = it.ten; t.hp = it.hp; t.lop = it.lop || ""; t.hinhThuc = it.hinhThuc || ""; t.cung = it.cung || ""; t.nguon = ng;
          t.tu = it.tu || ""; t.han = it.han || it.date || ""; if (it.hanUocTinh) t.hanUocTinh = true; else delete t.hanUocTinh;
          if (it.viec === "hoithi") {
            var ev = data.events.filter(function (e) { return e.taskId === t.id; })[0];
            if (!ev) { ev = { id: uid("e"), taskId: t.id }; data.events.push(ev); }
            Object.assign(ev, { title: ("Hỏi thi vấn đáp " + it.hp).toUpperCase(), category: "grading", date: it.date, mode: it.start ? "time" : "session", location: it.phong || "",
              info: (it.lop ? "Lớp " + it.lop + "\n" : "") + (it.cung ? "Cùng: " + it.cung + "\n" : "") + "Nguồn: " + label, viecKey: it.key });
            if (it.start) { ev.start = it.start; ev.end = ev.end && ev.end > it.start ? ev.end : addMin(it.start, 180); delete ev.session; } else { ev.session = 1; delete ev.start; delete ev.end; }
          }
        });
        f.diff.removed.forEach(function (r) {
          if (!r._on) return;
          if (r.e) { data.events = data.events.filter(function (e) { return e.id !== r.e.id; }); n.rm++; return; }
          var t = byId(r.t.id); if (!t) return;
          t.huy = { ban: m.ban || "", ngay: m.ngay || todayISO() }; t.ketThuc = true;
          data.events = data.events.filter(function (e) { return e.taskId !== t.id; });
          n.rm++;
        });
      });
    }).then(function () {
      $("#importDialog").close(); A().render();
      toast("Đã nhập: " + n.add + " việc mới, " + n.upd + " cập nhật, " + n.rm + " gỡ" + (n.dup ? ", " + n.dup + " buổi trùng đã gộp" : "") + ".", "ok");
    }).catch(function (x) { $("#impError").textContent = x.message || "Không lưu được."; $("#impGo").disabled = false; });
  }

  /* ---------- Dữ liệu có sẵn (các tệp sếp gửi ngày 01/12/2026): tự mở bảng nhập ở lần đăng nhập đầu ---------- */
  var SEED_VER = "20261201";
  function maybeSeed() {
    if (!editor() || (D().profile || {}).viecSeed === SEED_VER) return;
    try { if (sessionStorage.getItem("pnw-viec-seed-skip") === SEED_VER) return; } catch (e) { }
    if (document.querySelector("dialog[open]")) return;
    fetch("./data/viec-seed.json?v=" + SEED_VER, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("seed"); return r.json(); }).then(function (seed) {
      if (!editor() || (D().profile || {}).viecSeed === SEED_VER) return;
      imp.seed = true;
      imp.files = seed.groups.map(function (g) { prepare(g); return { name: g.nguonTep || g.meta.file, res: g, diff: diffOf(g) }; });
      $("#impError").textContent = ""; $("#impMe").textContent = myName();
      $("#impIntro").hidden = true; $("#impSeedNote").hidden = false; $("#impFileWrap").hidden = true;
      $("#impSeedNote").textContent = seed.note || "";
      $("#importDialog").showModal();
      renderImport();
    }).catch(function (x) { console.warn("viec seed", x); });
  }

  /* ---------- Khởi tạo ---------- */
  function init() {
    var vf = $("#viecForm");
    if (vf) {
      vf.addEventListener("submit", saveForm);
      $("#deleteViec").addEventListener("click", deleteForm);
      $("#impFile").addEventListener("change", onFiles);
      $("#impGo").addEventListener("click", applyImport);
      $("#importDialog").addEventListener("close", function () {
        if (imp.seed) { try { sessionStorage.setItem("pnw-viec-seed-skip", SEED_VER); } catch (e) { } imp.seed = false; }
      });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  root.PNW_VIEC = {
    render: render,
    maybeSeed: maybeSeed,
    weekItems: weekItems,
    openTask: function (t) { openForm(t); },
    roleName: function (v) { return ROLE_TEN[v] || "Việc"; },
    dotColor: dotColor,
    nguonText: nguonText
  };
})(typeof window !== "undefined" ? window : this);
