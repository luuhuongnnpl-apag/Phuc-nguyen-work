/*
  PHÚC NGUYÊN WORK — PHÂN HỆ KÊ KHAI
  ---------------------------------------------------------------
  Căn cứ:
  - QĐ 3613-QĐ/HVHC&QTC ngày 11/11/2025 (chế độ làm việc của giảng viên): định mức Điều 16,
    giảm trừ Điều 17, quy đổi Phụ lục I (giảng dạy), II (NCKH – ĐVSP), III (phục vụ cộng đồng).
  - CV 1680-CV/HVHCQTC năm 2026 và tệp "Bảng tính hiệu suất công việc (KPI)" của Học viện:
    công thức KPI quý được chép đúng theo các công thức trong tệp Excel (TinhDiemKPI).
  Dữ liệu:
  - Đầu việc (task) ở pnw/meta/tasks/{id}; buổi trên lịch gắn đầu việc qua event.taskId.
  - Hồ sơ (họ tên, chức danh, giảm trừ) ở trường profile của pnw/meta.
*/
(function () {
  "use strict";

  function A() { return window.PNW_APP; }
  function D() { var a = A(); return a ? a.data() : { events: [], tasks: [], profile: {} }; }
  var $ = function (s) { return document.querySelector(s); };

  /* ---------- Tiện ích ---------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function todayISO() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function fmt(s) { if (!s) return ""; var p = String(s).split("-"); return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : s; }
  function isNum(x) { return x !== undefined && x !== null && x !== "" && !isNaN(Number(x)); }
  function num(x, d) { return isNum(x) ? Number(x) : (d === undefined ? 0 : d); }
  function r2(x) { return Math.round(x * 100) / 100; }
  function nf(x) { return r2(x).toLocaleString("vi-VN"); }
  function inRange(d, from, to) { return !!d && d >= from && d <= to; }
  function editor() { return !!(A() && A().isEditor()); }
  function toast(m, k) { if (A()) A().toast(m, k); }

  /* ---------- Quy chế: định mức (Điều 16) ---------- */
  var CHUC_DANH = {
    ts: { ten: "Giảng viên tập sự", giang: 90, nckh: 0, pvcd: 1490 },
    gv: { ten: "Giảng viên (hạng III)", giang: 230, nckh: 2.0, pvcd: 470 },
    gvc: { ten: "Giảng viên chính (hạng II)", giang: 250, nckh: 2.5, pvcd: 260 },
    gvcc: { ten: "Giảng viên cao cấp (hạng I)", giang: 270, nckh: 3.0, pvcd: 50 }
  };

  var NHOM = {
    giang: { ten: "Giảng dạy trực tiếp", dv: "giờ chuẩn", cat: "teaching" },
    gangiang: { ten: "Hoạt động gắn với giảng dạy", dv: "giờ chuẩn", cat: "grading" },
    nckh: { ten: "Nghiên cứu khoa học", dv: "ĐVSP", cat: "research" },
    pvcd: { ten: "Phục vụ cộng đồng, nhiệm vụ khác", dv: "giờ", cat: "meetings" },
    khac: { ten: "Nhiệm vụ khác (không quy đổi)", dv: "", cat: "other" }
  };
  var NHOM_ORDER = ["giang", "gangiang", "nckh", "pvcd", "khac"];

  /* ---------- Quy chế: danh mục quy đổi (Phụ lục I.B, II, III) ---------- */
  var LOAI = [];
  function L(nhom, id, ten, dv, dm, nguoi) { LOAI.push({ nhom: nhom, id: id, ten: ten, dv: dv, dm: dm, nguoi: nguoi || 1 }); }
  L("giang", "giang", "Lớp học phần (giảng trực tiếp, trực tuyến)", "tiết", 1);
  // Phụ lục I.B – I. Ra đề (đề làm lần đầu)
  L("gangiang", "rade_tl", "Ra đề tự luận (câu kèm đáp án)", "câu", 0.4);
  L("gangiang", "rade_tn", "Ra đề trắc nghiệm (câu kèm đáp án)", "câu", 0.1);
  L("gangiang", "rade_tltn", "Ra đề tự luận kết hợp trắc nghiệm (câu)", "câu", 0.3);
  L("gangiang", "rade_th", "Ra đề thực hành (câu)", "câu", 0.5);
  L("gangiang", "rade_tlth", "Ra đề tự luận kết hợp thực hành (câu)", "câu", 0.45);
  L("gangiang", "rade_vd", "Ra đề vấn đáp (câu)", "câu", 0.2);
  L("gangiang", "rade_btl", "Ra đề bài tập lớn, tiểu luận (câu)", "câu", 0.7);
  L("gangiang", "bode_hp", "Ra bộ đề thi kết thúc học phần (ngoài ngân hàng)", "bộ", 4);
  L("gangiang", "bode_thvd", "Ra bộ đề thực hành kết hợp vấn đáp", "bộ", 6);
  L("gangiang", "bode_ch", "Ra bộ đề thi tuyển sinh cao học", "bộ", 4);
  L("gangiang", "duyet_de", "Duyệt 01 đề viết/trắc nghiệm hoặc 05 đề vấn đáp", "lượt", 0.5);
  // II. Coi thi, chấm bài, duyệt giáo án, chấm giảng
  L("gangiang", "coithi", "Coi thi (đại học, thạc sĩ, tiến sĩ)", "buổi", 0, 2);
  L("gangiang", "cham_tl", "Chấm thi KTHP – tự luận", "bài", 0.1);
  L("gangiang", "cham_tltn", "Chấm thi KTHP – tự luận kết hợp trắc nghiệm", "bài", 0.08);
  L("gangiang", "cham_tn", "Chấm thi KTHP – trắc nghiệm trên giấy", "bài", 0.05);
  L("gangiang", "cham_vd", "Chấm vấn đáp, tiểu luận, bài tập lớn, bài thu hoạch", "bài", 0.2);
  L("gangiang", "cham_ths", "Chấm tiểu luận, bài tập lớn thạc sĩ", "bài", 0.3);
  L("gangiang", "cham_ncs", "Chấm tiểu luận chuyên đề nghiên cứu sinh", "bài", 0.5);
  L("gangiang", "cham_dk", "Chấm điểm kiểm tra đánh giá định kỳ", "sinh viên", 0.05);
  L("gangiang", "cham_ts_tl", "Chấm thi tuyển sinh, tốt nghiệp – tự luận", "bài", 0.3);
  L("gangiang", "cham_ts_tn", "Chấm thi tuyển sinh, tốt nghiệp – trắc nghiệm", "bài", 0.15);
  L("gangiang", "cham_ts_tltn", "Chấm thi tuyển sinh, tốt nghiệp – tự luận kết hợp trắc nghiệm", "bài", 0.2);
  L("gangiang", "cham_kt", "Chấm báo cáo kiến tập", "báo cáo", 0.3);
  L("gangiang", "cham_tt", "Chấm báo cáo thực tập", "báo cáo", 0.5);
  L("gangiang", "cham_da", "Chấm đề án", "đề án", 0.5);
  L("gangiang", "cham_tt_ths", "Chấm báo cáo thực tập tốt nghiệp thạc sĩ", "báo cáo", 7);
  L("gangiang", "cham_kl", "Chấm khóa luận, đồ án (không thành lập hội đồng)", "khóa luận", 9);
  L("gangiang", "covan", "Cố vấn học tập, trợ lý đào tạo", "SV/năm học", 1);
  L("gangiang", "duyet_ga", "Duyệt giáo án học phần (giảng viên chuyên môn)", "học phần", 2);
  L("gangiang", "duyet_ga_tk", "Duyệt giáo án học phần (Trưởng/Phó khoa)", "học phần", 3);
  L("gangiang", "cham_giang", "Chấm giảng (mỗi thành viên)", "lượt", 2);
  // III. Hướng dẫn
  L("gangiang", "hd_kt", "Hướng dẫn viết báo cáo kiến tập", "báo cáo", 2);
  L("gangiang", "hd_tt", "Hướng dẫn báo cáo thực tập tốt nghiệp đại học", "báo cáo", 4);
  L("gangiang", "hd_tt_ths", "Hướng dẫn báo cáo thực tập tốt nghiệp thạc sĩ", "báo cáo", 6);
  L("gangiang", "hd_kl", "Hướng dẫn khóa luận, đồ án, đề án tốt nghiệp đại học", "khóa luận", 25);
  L("gangiang", "hd_ngay", "Hướng dẫn sinh viên kiến tập, thực tập (theo ngày)", "ngày", 2.5);
  L("gangiang", "hd_onthi", "Hướng dẫn ôn thi tuyển sinh", "lớp/môn", 5);
  L("gangiang", "hd_lv", "Hướng dẫn luận văn, đề án thạc sĩ", "học viên", 42);
  L("gangiang", "hd_la", "Hướng dẫn luận án tiến sĩ (mỗi năm học = 55 giờ / số năm đào tạo)", "NCS/năm", 18.33);
  L("gangiang", "gg_khac", "Hoạt động khác gắn với giảng dạy (tự nhập định mức)", "lần", 0);
  // Phụ lục II – NCKH (ĐVSP)
  L("nckh", "dt_nn", "Đề tài, đề án cấp nhà nước", "đề tài", 10);
  L("nckh", "dt_nhanh", "Đề tài nhánh thuộc đề tài cấp quốc gia", "đề tài", 8);
  L("nckh", "dt_bo", "Đề tài, đề án cấp bộ, ngành, tỉnh", "đề tài", 6);
  L("nckh", "dt_cs", "Đề tài, đề án cấp cơ sở (kể cả cấp Học viện giao đơn vị)", "đề tài", 4);
  L("nckh", "bb_isi", "Bài báo tạp chí ISI/Scopus", "bài", 3);
  L("nckh", "bb_qt", "Bài báo tạp chí quốc tế khác", "bài", 2);
  L("nckh", "bb_10", "Bài tạp chí trong nước tính điểm đến 1,0 (HĐGSNN)", "bài", 2);
  L("nckh", "bb_075", "Bài tạp chí trong nước tính điểm đến 0,75", "bài", 1.5);
  L("nckh", "bb_05", "Bài tạp chí trong nước tính điểm 0,25–0,5", "bài", 1);
  L("nckh", "bb_issn", "Bài tạp chí khoa học khác có ISSN", "bài", 0.5);
  L("nckh", "bb_dich", "Bài biên dịch chuyên môn đăng báo, tạp chí chuyên ngành", "bài", 0.5);
  L("nckh", "ht_isi", "Báo cáo toàn văn hội thảo quốc tế ISI/Scopus", "bài", 3);
  L("nckh", "ht_qt_nn", "Báo cáo toàn văn hội thảo quốc tế bằng tiếng nước ngoài (có phản biện)", "bài", 2.5);
  L("nckh", "ht_qt_vn", "Báo cáo toàn văn hội thảo quốc tế bằng tiếng Việt (có phản biện)", "bài", 2);
  L("nckh", "ht_qt_nn_ko", "Báo cáo hội thảo quốc tế bằng tiếng nước ngoài (không kỷ yếu toàn văn)", "bài", 2);
  L("nckh", "ht_qt_vn_ko", "Báo cáo hội thảo quốc tế bằng tiếng Việt (không kỷ yếu toàn văn)", "bài", 1);
  L("nckh", "ht_qg", "Báo cáo toàn văn hội thảo quốc gia (có phản biện)", "bài", 1.5);
  L("nckh", "ht_qg_ko", "Báo cáo hội thảo quốc gia (không kỷ yếu toàn văn)", "bài", 1);
  L("nckh", "ht_bo", "Báo cáo toàn văn hội thảo cấp bộ và tương đương", "bài", 1);
  L("nckh", "ht_bo_ko", "Báo cáo hội thảo cấp bộ (không kỷ yếu toàn văn)", "bài", 0.8);
  L("nckh", "ht_hv", "Báo cáo hội thảo, tọa đàm cấp Học viện – có xuất bản", "bài", 0.8);
  L("nckh", "ht_hv_ko", "Báo cáo hội thảo, tọa đàm cấp Học viện – không xuất bản", "bài", 0.6);
  L("nckh", "ht_khoa", "Báo cáo hội thảo, tọa đàm cấp khoa – có xuất bản", "bài", 0.5);
  L("nckh", "ht_khoa_ko", "Báo cáo hội thảo, tọa đàm cấp khoa – không xuất bản", "bài", 0.4);
  L("nckh", "sach_ck", "Sách chuyên khảo (NXB uy tín theo danh mục HĐGSNN)", "cuốn", 8);
  L("nckh", "sach_ck2", "Sách chuyên khảo (NXB khác)", "cuốn", 5);
  L("nckh", "sach_tk", "Sách tham khảo xuất bản lần đầu", "cuốn", 3);
  L("nckh", "soan_ct", "Biên soạn chương trình, đề cương học phần – lần đầu", "tiết", 0.1);
  L("nckh", "soan_ct_sua", "Chỉnh sửa, bổ sung chương trình, đề cương học phần", "tiết", 0.05);
  L("nckh", "soan_gt", "Biên soạn giáo trình, tài liệu bồi dưỡng – lần đầu", "tiết", 0.2);
  L("nckh", "soan_gt_sua", "Chỉnh sửa, biên soạn lại giáo trình, tài liệu bồi dưỡng", "tiết", 0.15);
  L("nckh", "soan_bg", "Biên soạn tập bài giảng – lần đầu", "tiết", 0.1);
  L("nckh", "soan_bg_sua", "Chỉnh sửa, biên soạn lại tập bài giảng", "tiết", 0.05);
  L("nckh", "dich", "Dịch tài liệu chuyên môn theo kế hoạch", "trang chuẩn", 0.1);
  L("nckh", "hd_dc_ct", "HĐ thẩm định đề cương, giáo trình học phần đại học – Chủ tịch", "hội đồng", 1);
  L("nckh", "hd_dc_tk", "HĐ thẩm định đề cương, giáo trình học phần đại học – Thư ký", "hội đồng", 0.5);
  L("nckh", "hd_dc_tv", "HĐ thẩm định đề cương, giáo trình học phần đại học – Thành viên", "hội đồng", 0.7);
  L("nckh", "hd_dc_pb", "HĐ thẩm định đề cương, giáo trình học phần đại học – Phản biện", "hội đồng", 0.8);
  L("nckh", "hd_dcts_ct", "HĐ thẩm định đề cương, giáo trình tiến sĩ – Chủ tịch", "hội đồng", 2);
  L("nckh", "hd_dcts_tk", "HĐ thẩm định đề cương, giáo trình tiến sĩ – Thư ký", "hội đồng", 1);
  L("nckh", "hd_dcts_tv", "HĐ thẩm định đề cương, giáo trình tiến sĩ – Thành viên", "hội đồng", 1);
  L("nckh", "hd_dcts_pb", "HĐ thẩm định đề cương, giáo trình tiến sĩ – Phản biện", "hội đồng", 1.5);
  L("nckh", "nt_nn_ct", "HĐ nghiệm thu cấp nhà nước / đánh giá luận án cấp Học viện – Chủ tịch", "hội đồng", 1);
  L("nckh", "nt_nn_tk", "HĐ nghiệm thu cấp nhà nước / đánh giá luận án cấp Học viện – Thư ký, Thành viên", "hội đồng", 0.5);
  L("nckh", "nt_nn_pb", "HĐ nghiệm thu cấp nhà nước / đánh giá luận án cấp Học viện – Phản biện", "hội đồng", 0.8);
  L("nckh", "nt_bo_ct", "HĐ nghiệm thu cấp bộ / luận án cấp cơ sở – Chủ tịch", "hội đồng", 0.5);
  L("nckh", "nt_bo_tk", "HĐ nghiệm thu cấp bộ / luận án cấp cơ sở – Thư ký, Thành viên", "hội đồng", 0.25);
  L("nckh", "nt_bo_pb", "HĐ nghiệm thu cấp bộ / luận án cấp cơ sở – Phản biện", "hội đồng", 0.4);
  L("nckh", "nt_cs_ct", "HĐ nghiệm thu cấp cơ sở / luận văn thạc sĩ – Chủ tịch", "hội đồng", 0.3);
  L("nckh", "nt_cs_tk", "HĐ nghiệm thu cấp cơ sở / luận văn thạc sĩ – Thư ký, Thành viên", "hội đồng", 0.15);
  L("nckh", "nt_cs_pb", "HĐ nghiệm thu cấp cơ sở / luận văn thạc sĩ – Phản biện", "hội đồng", 0.2);
  L("nckh", "nt_kh_ct", "HĐ KH-ĐT cấp khoa / khóa luận / NCKH sinh viên – Chủ tịch", "hội đồng", 0.2);
  L("nckh", "nt_kh_tk", "HĐ KH-ĐT cấp khoa / khóa luận / NCKH sinh viên – Thư ký, Thành viên", "hội đồng", 0.1);
  L("nckh", "nt_kh_pb", "HĐ KH-ĐT cấp khoa / khóa luận / NCKH sinh viên – Phản biện", "hội đồng", 0.15);
  L("nckh", "pb_bao_qt", "Phản biện bài báo tạp chí, kỷ yếu quốc tế", "bài", 2);
  L("nckh", "pb_bao_qg", "Phản biện bài báo tạp chí, kỷ yếu quốc gia", "bài", 1.5);
  L("nckh", "pb_qlnn", "Phản biện kín bài Tạp chí Quản lý nhà nước", "bài", 0.5);
  L("nckh", "ct_ht_qt", "Chủ trì hội thảo cấp quốc tế", "hội thảo", 2);
  L("nckh", "ct_ht_qg", "Chủ trì hội thảo cấp quốc gia", "hội thảo", 1.5);
  L("nckh", "ct_ht_hv", "Chủ trì hội thảo cấp Học viện", "hội thảo", 0.7);
  L("nckh", "ct_ht_khoa", "Chủ trì hội thảo cấp khoa chuyên môn", "hội thảo", 0.5);
  L("nckh", "bt_ky_qg", "Biên tập kỷ yếu hội thảo cấp quốc gia", "kỷ yếu", 4);
  L("nckh", "bt_ky_hv", "Biên tập kỷ yếu hội thảo cấp Học viện", "kỷ yếu", 2);
  L("nckh", "bt_ky_khoa", "Biên tập kỷ yếu hội thảo cấp khoa", "kỷ yếu", 1);
  L("nckh", "bt_tl_hv", "Biên tập tài liệu hội thảo cấp Học viện (không xuất bản kỷ yếu)", "tài liệu", 0.8);
  L("nckh", "bt_tl_khoa", "Biên tập tài liệu hội thảo cấp khoa (không xuất bản kỷ yếu)", "tài liệu", 0.6);
  L("nckh", "hd_sv_nckh", "Hướng dẫn sinh viên, học viên thực hiện đề tài NCKH", "đề tài", 1.5);
  L("nckh", "nckh_khac", "Sản phẩm khoa học khác (tự nhập ĐVSP)", "sản phẩm", 0);
  // Phụ lục III – phục vụ cộng đồng và nhiệm vụ chuyên môn khác (giờ)
  L("pvcd", "cd_congdong", "Hoạt động phục vụ cộng đồng (tập huấn, nói chuyện chuyên đề, góp ý chính sách…)", "hoạt động", 50);
  L("pvcd", "cd_tapthe", "Hoạt động tập thể của đơn vị, Học viện (văn nghệ, thể thao, truyền thông tuyển sinh…)", "hoạt động", 50);
  L("pvcd", "cd_ngoai", "Hoạt động của cơ quan, tổ chức ngoài Học viện (cần minh chứng)", "hoạt động", 50);
  L("pvcd", "hop_hc", "Họp hành chính và chuyên môn tại đơn vị (cả năm)", "năm", 150);
  L("pvcd", "hop_dang", "Họp Đảng, đoàn thể và các cuộc họp khác (cả năm)", "năm", 100);
  L("pvcd", "hoinghi", "Dự hội nghị do Học viện tổ chức hoặc cử", "buổi", 4);
  L("pvcd", "boiduong", "Tham gia lớp bồi dưỡng, tập huấn chuyên môn, nghiệp vụ", "ngày", 8);
  L("pvcd", "thucte", "Nghiên cứu thực tế dài hạn (có quyết định)", "ngày", 8);
  L("pvcd", "pvcd_khac", "Nhiệm vụ khác (tự nhập số giờ quy đổi)", "lần", 0);
  L("khac", "khac", "Nhiệm vụ khác (không quy đổi giờ)", "lần", 0);

  var LOAI_BY = {};
  LOAI.forEach(function (l) { LOAI_BY[l.id] = l; });
  function loaiOf(t) { return LOAI_BY[t.loai] || LOAI_BY[(t.nhom === "giang" ? "giang" : t.nhom + "_khac")] || LOAI_BY.khac; }

  // Coi thi (giờ chuẩn/buổi cho 02 người): [trong giờ hành chính, T7–CN–ngoài giờ]
  var COITHI = { 150: [3.5, 4], 120: [3, 3.5], 90: [2.5, 3], 60: [2, 2.5] };

  // Phụ lục I.A – hệ số giảng dạy
  var HE = [
    { id: "dh", ten: "Đại học", k: 1.0, m13: "dh" },
    { id: "bs_ch", ten: "Bổ sung kiến thức dự tuyển cao học", k: 1.0, m13: "dh" },
    { id: "ths", ten: "Thạc sĩ", k: 1.5, m13: "ths" },
    { id: "bs_ncs", ten: "Bổ sung kiến thức NCS (dự tuyển, trong đào tạo)", k: 1.5, m13: "ths" },
    { id: "ts", ten: "Tiến sĩ", k: 1.6, m13: "ts" }
  ];
  var HE_BY = {}; HE.forEach(function (h) { HE_BY[h.id] = h; });
  var LOAI_GIO = { lt: "Lý thuyết", th: "Thực hành", ktgk: "Kiểm tra giữa kỳ" };
  function quyMo(n) { n = num(n); return n <= 40 ? 1 : n <= 60 ? 1.1 : n <= 80 ? 1.2 : n <= 100 ? 1.3 : n <= 120 ? 1.4 : 1.5; }
  // Cộng dồn chênh lệch hệ số: 1 + (CTĐT − 1) + (quy mô − 1) + (ngoại ngữ) + (nghỉ hè)
  function heSo(t) {
    var ct = (HE_BY[t.he] || HE[0]).k;
    return r2(1 + (ct - 1) + (quyMo(t.siSo) - 1) + (t.nn ? 1 : 0) + (t.nghiHe ? 1 : 0));
  }

  /* ---------- Hồ sơ người kê khai ---------- */
  var DEFAULT_PROFILE = {
    hoTen: "Lưu Thị Thu Hương",
    donVi: "Khoa Luật",
    viTri: "Giảng dạy",
    chucDanh: "gv",
    dm: {},
    giamTru: [{ ten: "Đào tạo tiến sĩ không tập trung (QĐ 3389-QĐ/HVHCQTC ngày 25/8/2026)", tu: "2026-08", den: "2029-07", giang: 30, nckh: 0 }]
  };
  function profile() {
    var p = D().profile || {};
    var out = JSON.parse(JSON.stringify(DEFAULT_PROFILE));
    Object.keys(p).forEach(function (k) { out[k] = p[k]; });
    if (!out.dm) out.dm = {};
    if (!Array.isArray(out.giamTru)) out.giamTru = [];
    return out;
  }

  /* ---------- Năm học (01/8 – 31/7, Điều 15) ---------- */
  function namHocOf(iso) { var y = +iso.slice(0, 4); return iso.slice(5) >= "08-01" ? y : y - 1; }
  function namHocRange(y) { return { from: y + "-08-01", to: (y + 1) + "-07-31", label: "Năm học " + y + "–" + (y + 1) }; }
  // Số tháng của khoảng [tu, den] (YYYY-MM) nằm trong năm học y
  function monthsIn(y, tu, den) {
    var c = 0;
    for (var i = 0; i < 12; i++) {
      var m = (7 + i) % 12 + 1, yy = m >= 8 ? y : y + 1;
      var key = yy + "-" + pad(m);
      if ((!tu || key >= tu) && (!den || key <= den)) c++;
    }
    return c;
  }
  function dinhMuc(y) {
    var p = profile();
    var base = CHUC_DANH[p.chucDanh] || CHUC_DANH.gv;
    var dm = {
      giang: isNum(p.dm.giang) ? +p.dm.giang : base.giang,
      nckh: isNum(p.dm.nckh) ? +p.dm.nckh : base.nckh,
      pvcd: isNum(p.dm.pvcd) ? +p.dm.pvcd : base.pvcd
    };
    var gG = 0, gN = 0, why = [];
    p.giamTru.forEach(function (g) {
      var m = monthsIn(y, g.tu, g.den);
      if (!m) return;
      var a = num(g.giang) * m / 12, b = num(g.nckh) * m / 12;
      gG += a; gN += b;
      why.push((g.ten || "Giảm trừ") + ": " + m + " tháng" + (a ? " → giảm " + nf(a) + "% giờ giảng" : "") + (b ? ", " + nf(b) + "% NCKH" : ""));
    });
    gG = Math.min(100, gG); gN = Math.min(100, gN);
    return {
      base: dm, chucDanh: base.ten, giamGiangPct: gG, giamNckhPct: gN, why: why,
      giang: r2(dm.giang * (1 - gG / 100)), nckh: r2(dm.nckh * (1 - gN / 100)), pvcd: dm.pvcd
    };
  }

  /* ---------- Đầu việc: buổi, tiết, quy đổi ---------- */
  function tasks() { return D().tasks || []; }
  function taskById(id) { return tasks().filter(function (t) { return t.id === id; })[0]; }
  function sessionsOf(t) {
    return (D().events || []).filter(function (e) { return e.taskId === t.id; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }
  // Tiết giảng của một buổi: theo số tiết đã nhập, nếu không thì tiết 50 phút (Điều 16.1.b)
  function tietOfEvent(ev) {
    if (isNum(ev.lessons)) return { v: +ev.lessons, missing: false };
    var d = A() ? A().durationMin(ev) : null;
    return d ? { v: Math.max(1, Math.round(d / 50)), missing: false } : { v: 0, missing: true };
  }
  function lastSession(t) { var s = sessionsOf(t); return s.length ? s[s.length - 1].date : ""; }
  function firstSession(t) { var s = sessionsOf(t); return s.length ? s[0].date : ""; }
  // Ngày để xếp đầu việc vào kỳ: ngày hoàn thành thực tế → hạn → buổi cuối → ngày giao
  function attrDate(t) { return t.ngayHT || t.han || lastSession(t) || t.ngayGiao || ""; }

  function tietRange(t, from, to) {
    if (isNum(t.tietTay)) return inRange(attrDate(t), from, to) ? +t.tietTay : 0;
    return sessionsOf(t).reduce(function (s, e) { return inRange(e.date, from, to) ? s + tietOfEvent(e).v : s; }, 0);
  }
  function tietAll(t) { return tietRange(t, "0000-00-00", "9999-12-31"); }
  function rateOf(t) {
    if (isNum(t.dm)) return +t.dm;
    var l = loaiOf(t);
    if (l.id === "coithi") { var r = COITHI[t.phut] || COITHI[90]; return r[t.ngoaiGio ? 1 : 0]; }
    return l.dm;
  }
  function shareOf(t) {
    if (t.nhom === "nckh" && isNum(t.tyle)) return +t.tyle / 100;
    var n = isNum(t.nguoi) ? +t.nguoi : loaiOf(t).nguoi;
    return n > 0 ? 1 / n : 1;
  }
  function qtyRange(t, from, to) {
    if (isNum(t.sl)) return inRange(attrDate(t), from, to) ? +t.sl : 0;
    var s = sessionsOf(t);
    if (s.length) return s.filter(function (e) { return inRange(e.date, from, to); }).length;
    return inRange(attrDate(t), from, to) ? 1 : 0;
  }
  // Giá trị quy đổi của đầu việc trong kỳ [from, to]
  function valueOf(t, from, to) {
    if (t.nhom === "khac") return { qty: qtyRange(t, from, to), rate: 0, v: 0, text: "không quy đổi" };
    if (t.nhom === "giang") {
      var ti = tietRange(t, from, to), k = heSo(t);
      return { qty: ti, rate: k, v: r2(ti * k), text: nf(ti) + " tiết × hệ số " + nf(k) };
    }
    var q = qtyRange(t, from, to), r = rateOf(t), sh = shareOf(t);
    return { qty: q, rate: r, v: r2(q * r * sh), text: nf(q) + " " + loaiOf(t).dv + " × " + nf(r) + (sh !== 1 ? " × " + nf(sh * 100) + "%" : "") };
  }
  function isDone(t) {
    if (t.ngayHT || t.ketThuc) return true;
    return t.nhom === "giang" && num(t.tietKH) > 0 && tietAll(t) >= num(t.tietKH);
  }
  function statusText(t) {
    if (t.ketThuc) return "Đã kết thúc";
    if (t.ngayHT) return "Hoàn thành " + fmt(t.ngayHT);
    if (t.nhom === "giang" && num(t.tietKH) > 0 && tietAll(t) >= num(t.tietKH)) return "Đủ giờ";
    return "Đang thực hiện";
  }
  function taskLabel(t) {
    if (t.nhom === "giang") {
      var s = (t.hp || t.ten || "") + (t.lop ? " – " + t.lop : "");
      return s + (num(t.tietKH) ? " (" + nf(tietAll(t)) + "/" + nf(t.tietKH) + " tiết)" : "");
    }
    return t.ten || loaiOf(t).ten;
  }
  /* ---------- Minh chứng: nhiều tệp/đường dẫn cho mỗi đầu việc ---------- */
  var MC_LOAI = [["qd", "Quyết định, văn bản giao nhiệm vụ"], ["lich", "Lịch giảng, thời khóa biểu"], ["nt", "Biên bản, quyết định nghiệm thu"],
    ["bia", "Trang bìa, mục lục, toàn văn"], ["diem", "Bảng điểm, danh sách"], ["xn", "Xác nhận, giấy mời, ảnh hoạt động"], ["khac", "Khác"]];
  var MC_BY = {}; MC_LOAI.forEach(function (x) { MC_BY[x[0]] = x[1]; });
  function mcList(t) {
    var l = Array.isArray(t.mcList) ? t.mcList.slice() : [];
    if (t.mc && !l.some(function (x) { return x.url === t.mc; })) l.unshift({ loai: "khac", ten: "", url: t.mc });
    return l.filter(function (x) { return x && x.url; });
  }
  // Minh chứng nên có, theo QĐ 3613 (Phụ lục II, III) và CV 1680 (mục X)
  function mcGoiY(t) {
    var l = t.loai || "";
    if (t.nhom === "giang") return "Lịch giảng, thời khóa biểu (kèm quyết định phân công nếu có)";
    if (t.nhom === "gangiang") return /^cham|^rade|^bode|^duyet_de/.test(l) ? "Quyết định phân công; bảng điểm hoặc biên bản giao nhận đề" : "Quyết định phân công, danh sách sinh viên/học viên";
    if (t.nhom === "nckh") {
      if (/^dt_/.test(l)) return "Quyết định giao đề tài, quyết định và biên bản nghiệm thu";
      if (/^(bb_|ht_|sach|bt_)/.test(l)) return "Trang bìa, mục lục (có tên tác giả), toàn văn";
      if (/^(hd_dc|nt_)/.test(l)) return "Quyết định thành lập hội đồng";
      return "Quyết định giao nhiệm vụ hoặc xác nhận của đơn vị, kèm sản phẩm";
    }
    if (l === "cd_ngoai") return "Xác nhận của cơ quan, tổ chức ngoài Học viện (bắt buộc)";
    if (t.nhom === "pvcd") return "Giấy mời, quyết định cử, ảnh hoạt động";
    return "";
  }
  function mcNodes(t) {
    var box = el("span", "kk-mc-links"), l = mcList(t);
    if (!l.length) { box.appendChild(el("span", "kk-mc-none", "Chưa có")); return box; }
    l.forEach(function (x, i) {
      var a = el("a", "", (x.ten || MC_BY[x.loai] || "Tệp " + (i + 1)));
      a.href = x.url; a.target = "_blank"; a.rel = "noopener"; a.title = (MC_BY[x.loai] || "") + " · " + x.url;
      a.addEventListener("click", function (e) { e.stopPropagation(); });
      box.appendChild(a);
    });
    return box;
  }
  // Đầu việc thuộc năm học y: khoảng thời gian thực hiện giao với 01/8 – 31/7
  function inNamHoc(t, y) {
    var r = namHocRange(y);
    if (sessionsOf(t).some(function (e) { return inRange(e.date, r.from, r.to); })) return true;
    var a = t.ngayGiao || firstSession(t) || attrDate(t), b = attrDate(t) || a;
    if (!a) return true;
    return a <= r.to && b >= r.from;
  }

  function sortTasks(list) {
    return list.slice().sort(function (a, b) {
      var na = NHOM_ORDER.indexOf(a.nhom), nb = NHOM_ORDER.indexOf(b.nhom);
      if (na !== nb) return na - nb;
      return taskLabel(a).localeCompare(taskLabel(b), "vi");
    });
  }

  /* ---------- KPI quý — chép đúng công thức tệp Excel của Học viện ---------- */
  // Nhiệm vụ thuộc kỳ: hạn trong kỳ, hoặc hạn sau kỳ nhưng đã hoàn thành trong kỳ (cột R)
  function inKy(t, from, to) {
    var h = t.han;
    if (!h) return false;
    return inRange(h, from, to) || (h > to && inRange(t.ngayHT, from, to));
  }
  function doneInKy(t, to) { return !!t.ngayHT && t.ngayHT <= to && !!t.td; }
  function kpi(from, to) {
    var all = tasks();
    var tx = all.filter(function (t) { return t.kpi === "tx" && inKy(t, from, to); });
    var dx = all.filter(function (t) { return t.kpi === "dx" && inKy(t, from, to); });
    var sk = all.filter(function (t) { return t.kpi === "sk" && inRange(t.ngayHT || t.han || t.ngayGiao, from, to); });
    var noHan = all.filter(function (t) { return (t.kpi === "tx" || t.kpi === "dx") && !t.han; });
    var ht = tx.filter(function (t) { return doneInKy(t, to); });
    var NV = tx.length, HT = ht.length;
    var cnt = function (list, f) { return list.filter(f).length; };
    var KL = NV ? HT / NV * 25 : 0;
    var n2 = cnt(ht, function (t) { return num(t.muc, 2) === 2; }), n3 = HT - n2;
    var t3 = cnt(ht, function (t) { return t.td === "T3"; });
    var denom = n2 > 0 ? n3 : HT;
    var t3r = denom ? t3 / denom : 0;
    var hasT1 = cnt(ht, function (t) { return t.td === "T1"; }) > 0;
    var KTD = hasT1 || t3r === 0 ? 1 : t3r < 0.1 ? 1.01 : t3r < 0.2 ? 1.03 : t3r < 0.3 ? 1.05 : 1.0588;
    var TD = HT ? r2(Math.min(9, cnt(ht, function (t) { return t.td === "T2" || t.td === "T3"; }) / HT * 8.5 * KTD)) : 0;
    var c3r = HT ? cnt(ht, function (t) { return t.cl === "C3"; }) / HT : 0;
    var hasC1 = cnt(ht, function (t) { return t.cl === "C1"; }) > 0;
    var KCL = hasC1 || c3r === 0 ? 1 : c3r < 0.5 ? 1.03 : c3r < 0.7 ? 1.05 : c3r < 0.85 ? 1.08 : 1.1;
    var CL = HT ? Math.min(11, cnt(ht, function (t) { return t.cl === "C2" || t.cl === "C3"; }) / HT * 10 * KCL) : 0;
    var TX = KL + TD + CL;
    // Nhiệm vụ đột xuất: không có nhiệm vụ nào thì Excel trả 0 (IFERROR)
    var dn = dx.length, dh = cnt(dx, function (t) { return doneInKy(t, to); });
    var dr = dn ? dh / dn : -1;
    var DHT = dr < 0 ? 0 : dr < 0.5 ? 0 : dr < 0.7 ? 2 : dr < 0.9 ? 3 : dr < 1 ? 4 : 5;
    var lv = function (r) { return r < 0 ? 0 : r < 0.5 ? 0 : r < 0.7 ? 1.5 : r < 0.9 ? 2 : 2.5; };
    var dxd = dx.filter(function (t) { return doneInKy(t, to); });
    var DTD = lv(dh ? cnt(dxd, function (t) { return t.td === "T2" || t.td === "T3"; }) / dh : -1);
    var DCL = lv(dh ? cnt(dxd, function (t) { return t.cl === "C2" || t.cl === "C3"; }) / dh : -1);
    var DX = DHT + DTD + DCL;
    var SK = sk.reduce(function (m, t) { return Math.max(m, Math.min(5, num(t.skDiem))); }, 0);
    return {
      tx: tx, dx: dx, sk: sk, noHan: noHan, NV: NV, HT: HT, KL: KL, t3r: t3r, KTD: KTD, TD: TD, c3r: c3r, KCL: KCL, CL: CL, TX: TX,
      dn: dn, dh: dh, DHT: DHT, DTD: DTD, DCL: DCL, DX: DX, SK: SK, total: TX + DX + SK
    };
  }
  function quarterRange(q, y) {
    var R = { 1: [(y - 1) + "-12-16", y + "-03-15"], 2: [y + "-03-16", y + "-06-15"], 3: [y + "-06-16", y + "-09-15"], 4: [y + "-09-16", y + "-12-15"] };
    return { from: R[q][0], to: R[q][1] };
  }
  function currentQuarter() {
    var t = todayISO(), y = +t.slice(0, 4);
    if (t > y + "-12-15") return { q: 1, y: y + 1 };
    for (var q = 1; q <= 4; q++) { var r = quarterRange(q, y); if (t >= r.from && t <= r.to) return { q: q, y: y }; }
    return { q: 4, y: y };
  }

  /* ---------- Xuất Excel ---------- */
  function excel(name, sheets) {
    var go = function () {
      var wb = XLSX.utils.book_new();
      sheets.forEach(function (sh) {
        var ws = XLSX.utils.aoa_to_sheet(sh.rows);
        if (sh.cols) ws["!cols"] = sh.cols.map(function (w) { return { wch: w }; });
        if (sh.merges) ws["!merges"] = sh.merges;
        (sh.links || []).forEach(function (k) { var ref = XLSX.utils.encode_cell({ r: k[0], c: k[1] }); if (ws[ref]) ws[ref].l = { Target: k[2] }; });
        XLSX.utils.book_append_sheet(wb, ws, sh.name.slice(0, 31));
      });
      XLSX.writeFile(wb, name + ".xlsx");
    };
    if (window.XLSX) { go(); return; }
    toast("Đang chuẩn bị tệp Excel…");
    A().loadScript("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js").then(go)
      .catch(function () { toast("Không tải được thư viện Excel. Kiểm tra mạng rồi thử lại.", "error"); });
  }
  function mg(r1, c1, r2_, c2) { return { s: { r: r1, c: c1 }, e: { r: r2_, c: c2 } }; }

  /* ---------- Bảng hiển thị ---------- */
  function table(heads, rows, cls) {
    var wrap = el("div", "table-wrap");
    var t = el("table", "stats-table " + (cls || ""));
    var th = el("thead"), hr = el("tr");
    heads.forEach(function (h) { hr.appendChild(el("th", "", h)); });
    th.appendChild(hr); t.appendChild(th);
    var tb = el("tbody");
    rows.forEach(function (r) {
      var tr = el("tr", r.cls || "");
      r.cells.forEach(function (c, i) {
        var td = el(i === 0 && r.head ? "th" : "td", (r.num && r.num.indexOf(i) >= 0 ? "num" : "") + (r.warnAt === i ? " warn" : ""));
        if (c instanceof Node) td.appendChild(c); else td.textContent = c == null ? "" : String(c);
        tr.appendChild(td);
      });
      if (r.onClick) { tr.classList.add("editable"); tr.title = "Bấm để sửa"; tr.addEventListener("click", r.onClick); }
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    wrap.appendChild(t);
    return wrap;
  }
  function tools() { return el("div", "stats-tools kk-tools"); }
  function inlineField(label, input) { var l = el("label", "field-inline"); l.appendChild(el("span", "lbl", label)); l.appendChild(input); return l; }
  function input(type, value, attrs) {
    var i = el("input"); i.type = type; if (value != null) i.value = value;
    Object.keys(attrs || {}).forEach(function (k) { i.setAttribute(k, attrs[k]); });
    return i;
  }
  function select(opts, value) {
    var s = el("select");
    opts.forEach(function (o) { var op = el("option", "", o[1]); op.value = o[0]; s.appendChild(op); });
    if (value != null) s.value = value;
    return s;
  }
  function btn(text, cls, fn) { var b = el("button", "tool-btn " + (cls || ""), text); b.type = "button"; b.addEventListener("click", fn); return b; }
  function card(label, value, sub, warn) {
    var c = el("div", "kk-card" + (warn ? " warn" : ""));
    c.appendChild(el("div", "kk-card-label", label));
    c.appendChild(el("div", "kk-card-value", value));
    if (sub) c.appendChild(el("div", "kk-card-sub", sub));
    return c;
  }
  function note(text, cls) { return el("p", "legend " + (cls || ""), text); }

  /* ---------- Trạng thái giao diện ---------- */
  var ui = {
    tab: "tasks", fNhom: "", fTT: "open", fQ: "", fNam: String(namHocOf(todayISO())), mcNhom: "", mcTT: "",
    nam: namHocOf(todayISO()),
    kyFrom: null, kyTo: null,
    m13From: null, m13To: null
  };
  (function initKy() {
    var c = currentQuarter(), r = quarterRange(c.q, c.y);
    ui.kyFrom = r.from; ui.kyTo = r.to;
    var t = todayISO(), y = +t.slice(0, 4);
    // Mẫu 13 tính theo kỳ 16/11 – 15/11; đến hết tháng 12 vẫn mặc định kỳ vừa kết thúc (mùa thống kê)
    var start = t >= y + "-11-16" ? y : y - 1;
    if (t >= y + "-11-16" && t <= y + "-12-31") start = y - 1;
    ui.m13From = start + "-11-16"; ui.m13To = (start + 1) + "-11-15";
  })();
  var TABS = [["tasks", "ĐẦU VIỆC"], ["mc", "MINH CHỨNG"], ["nam", "ĐỊNH MỨC NĂM HỌC"], ["kpi", "KPI QUÝ"], ["m13", "MẪU 13"], ["hoso", "HỒ SƠ"]];

  function render() {
    var tabs = $("#kkTabs"), body = $("#kkBody");
    if (!tabs || !body) return;
    tabs.innerHTML = "";
    TABS.forEach(function (x) {
      var b = el("button", "class-btn" + (ui.tab === x[0] ? " active" : ""), x[1]);
      b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", ui.tab === x[0] ? "true" : "false");
      b.addEventListener("click", function () { if (ui.tab !== x[0]) { ui.tab = x[0]; render(); } });
      tabs.appendChild(b);
    });
    body.innerHTML = "";
    if (ui.tab === "tasks") renderTasks(body);
    else if (ui.tab === "nam") renderNam(body);
    else if (ui.tab === "mc") renderMc(body);
    else if (ui.tab === "kpi") renderKpi(body);
    else if (ui.tab === "m13") renderM13(body);
    else renderHoSo(body);
  }

  /* ---------- Tab ĐẦU VIỆC ---------- */
  function namOptions(withAll) {
    var y0 = namHocOf(todayISO()), ys = withAll ? [["", "Tất cả các năm"]] : [];
    for (var y = y0 + 1; y >= 2024; y--) ys.push([String(y), y + "–" + (y + 1)]);
    return ys;
  }
  function renderTasks(body) {
    var tl = tools();
    var sY = select(namOptions(true), ui.fNam);
    sY.addEventListener("change", function () { ui.fNam = this.value; render(); });
    tl.appendChild(inlineField("Năm học", sY));
    var sN = select([["", "Tất cả nhóm"]].concat(NHOM_ORDER.map(function (k) { return [k, NHOM[k].ten]; })), ui.fNhom);
    sN.addEventListener("change", function () { ui.fNhom = this.value; render(); });
    var sT = select([["open", "Đang thực hiện"], ["done", "Đã xong"], ["all", "Tất cả"]], ui.fTT);
    sT.addEventListener("change", function () { ui.fTT = this.value; render(); });
    var q = input("search", ui.fQ, { placeholder: "Tên, học phần, mã lớp…" });
    q.addEventListener("change", function () { ui.fQ = this.value.trim(); render(); });
    tl.appendChild(inlineField("Nhóm", sN));
    tl.appendChild(inlineField("Trạng thái", sT));
    tl.appendChild(inlineField("Tìm", q));
    if (editor()) tl.appendChild(btn("+ Thêm đầu việc", "primary", function () { openTaskForm(null, { nhom: ui.fNhom || "giang" }); }));
    body.appendChild(tl);

    var list = sortTasks(tasks()).filter(function (t) {
      if (ui.fNhom && t.nhom !== ui.fNhom) return false;
      if (ui.fNam && !inNamHoc(t, +ui.fNam)) return false;
      if (ui.fTT === "open" && isDone(t)) return false;
      if (ui.fTT === "done" && !isDone(t)) return false;
      if (ui.fQ) {
        var hay = (taskLabel(t) + " " + (t.ten || "") + " " + (t.sp || "")).toLowerCase();
        if (hay.indexOf(ui.fQ.toLowerCase()) < 0) return false;
      }
      return true;
    });
    var KPI_TXT = { tx: "Thường xuyên", dx: "Đột xuất", sk: "Sáng kiến" };
    var rows = list.map(function (t) {
      var v = valueOf(t, "0000-00-00", "9999-12-31");
      var tien = t.nhom === "giang"
        ? nf(tietAll(t)) + (num(t.tietKH) ? "/" + nf(t.tietKH) : "") + " tiết · " + sessionsOf(t).length + " buổi"
        : nf(v.qty) + " " + loaiOf(t).dv;
      var kp = KPI_TXT[t.kpi] ? KPI_TXT[t.kpi] + (t.td ? " · " + t.td : "") + (t.cl ? " · " + t.cl : "") : "—";
      return {
        cells: [taskLabel(t), loaiOf(t).ten, (t.ngayGiao ? fmt(t.ngayGiao) : "…") + " → " + (t.han ? fmt(t.han) : "chưa có hạn"),
          tien, NHOM[t.nhom].dv ? nf(v.v) + " " + NHOM[t.nhom].dv + (t.daTT ? " (đã TT)" : "") : "—", kp, mcNodes(t), statusText(t)],
        num: [4], warnAt: !t.han && (t.kpi === "tx" || t.kpi === "dx") ? 2 : -1,
        onClick: editor() ? function () { openTaskForm(t); } : null
      };
    });
    body.appendChild(table(["Đầu việc", "Loại", "Giao → Hạn", "Đã thực hiện", "Quy đổi", "KPI", "Minh chứng", "Trạng thái"], rows, "detail"));
    if (!rows.length) body.appendChild(el("p", "empty-note", "Chưa có đầu việc nào phù hợp bộ lọc."));
    body.appendChild(note("Đầu việc là đơn vị kiểm đếm: mỗi lớp học phần, đợt coi thi, đợt chấm thi, đề tài, bài báo… là một đầu việc. Ở Lịch tổng, khi thêm buổi, chọn “Thuộc đầu việc” để buổi được cộng vào đúng đầu việc; đầu việc kết thúc (có ngày hoàn thành hoặc đã đủ số tiết kế hoạch) tự rời khỏi danh sách thả. Hạn hoàn thành tô đỏ: thiếu hạn nên chưa tính được KPI."));
    renderUnlinked(body);
  }

  // Gợi ý tạo đầu việc từ các buổi giảng đã có trên lịch nhưng chưa gắn
  function renderUnlinked(body) {
    var evs = (D().events || []).filter(function (e) { return e.category === "teaching" && !e.taskId; });
    if (!evs.length) return;
    var groups = {};
    evs.forEach(function (e) {
      var lop = String(e.info || "").split("\n")[0].trim();
      var key = e.title.trim().toUpperCase() + "|" + lop;
      (groups[key] = groups[key] || { hp: e.title.trim(), lop: lop, evs: [] }).evs.push(e);
    });
    var sec = el("section", "stats-group");
    sec.appendChild(el("h3", "stats-group-title", "BUỔI GIẢNG CHƯA GẮN ĐẦU VIỆC · " + evs.length + " buổi"));
    var rows = Object.keys(groups).sort().map(function (k) {
      var g = groups[k];
      var dates = g.evs.map(function (e) { return e.date; }).sort();
      var action = editor() ? btn("Tạo đầu việc và gắn " + g.evs.length + " buổi", "primary", function (ev) { ev.stopPropagation(); createFromGroup(g); }) : "";
      return { cells: [g.hp, g.lop || "—", fmt(dates[0]) + (dates.length > 1 ? " → " + fmt(dates[dates.length - 1]) : ""), String(g.evs.length), action], num: [3] };
    });
    sec.appendChild(table(["Học phần", "Mã lớp", "Thời gian", "Số buổi", ""], rows));
    sec.appendChild(note("Sau khi tạo, mở đầu việc để bổ sung hệ đào tạo, sĩ số, số tiết kế hoạch, hạn hoàn thành; hệ số quy đổi và KPI tính theo các trường này."));
    body.appendChild(sec);
  }
  function newId() { return "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function createFromGroup(g) {
    var dates = g.evs.map(function (e) { return e.date; }).sort();
    var t = { id: newId(), nhom: "giang", loai: "giang", hp: g.hp, lop: g.lop, ten: g.hp + (g.lop ? " – " + g.lop : ""), he: "dh", loaiGio: "lt", ngayGiao: dates[0], kpi: "tx", muc: 2 };
    var ids = {}; g.evs.forEach(function (e) { ids[e.id] = true; });
    A().commit(function (data) {
      data.tasks.push(t);
      data.events.forEach(function (e) { if (ids[e.id]) e.taskId = t.id; });
    }).then(function () { toast("Đã tạo đầu việc “" + t.ten + "” và gắn " + g.evs.length + " buổi.", "ok"); render(); openTaskForm(taskById(t.id)); })
      .catch(function (x) { toast(x.message || "Không lưu được.", "error"); });
  }

  /* ---------- Biểu mẫu đầu việc ---------- */
  var tf = { t: null, cb: null, fromEvent: false };
  function fld(label, node, opt, cls) {
    var l = el("label", "field " + (cls || ""));
    var s = el("span", "lbl", label);
    if (opt) { s.appendChild(document.createTextNode(" ")); s.appendChild(el("span", "opt", opt)); }
    l.appendChild(s); l.appendChild(node);
    return l;
  }
  function row() { var r = el("div", "field-row"); for (var i = 0; i < arguments.length; i++) r.appendChild(arguments[i]); return r; }
  function named(node, name) { node.name = name; return node; }
  function check(name, label, on) {
    var l = el("label", "kk-check"); var i = input("checkbox", null); i.name = name; i.checked = !!on;
    l.appendChild(i); l.appendChild(document.createTextNode(" " + label)); return l;
  }

  function openTaskForm(t, preset, cb) {
    if (!editor()) return;
    preset = preset || {};
    tf.t = t ? JSON.parse(JSON.stringify(t)) : { nhom: preset.nhom || "giang", kpi: "", muc: "" };
    if (!t) {
      var n = tf.t.nhom;
      tf.t.loai = n === "giang" ? "giang" : "";
      tf.t.kpi = n === "pvcd" ? "" : "tx";
      tf.t.muc = n === "nckh" ? 3 : 2;
      if (n === "giang") { tf.t.he = "dh"; tf.t.loaiGio = "lt"; }
    }
    tf.isNew = !t; tf.cb = cb || null; tf.fromEvent = !!preset.fromEvent;
    $("#taskDialogTitle").textContent = t ? "SỬA ĐẦU VIỆC" : "THÊM ĐẦU VIỆC";
    $("#taskError").textContent = "";
    $("#deleteTask").hidden = !t;
    buildTaskFields();
    $("#taskDialog").showModal();
  }

  function buildTaskFields() {
    var t = tf.t, box = $("#taskFields");
    box.innerHTML = "";
    var sN = named(select(NHOM_ORDER.map(function (k) { return [k, NHOM[k].ten]; }), t.nhom), "nhom");
    sN.addEventListener("change", function () {
      readTaskForm();
      var n = this.value;
      tf.t.nhom = n; tf.t.loai = n === "giang" ? "giang" : ""; delete tf.t.dm;
      if (tf.isNew) { tf.t.kpi = n === "pvcd" ? "" : "tx"; tf.t.muc = n === "nckh" ? 3 : 2; delete tf.t.td; }
      if (n === "giang") { tf.t.he = tf.t.he || "dh"; tf.t.loaiGio = tf.t.loaiGio || "lt"; }
      buildTaskFields();
    });
    var loais = LOAI.filter(function (l) { return l.nhom === t.nhom; });
    var sL = named(select(loais.map(function (l) { return [l.id, l.ten + (l.dm ? " — " + nf(l.dm) + " " + NHOM[l.nhom].dv + "/" + l.dv : "")]; }), t.loai || loais[0].id), "loai");
    sL.addEventListener("change", function () { readTaskForm(); tf.t.loai = this.value; delete tf.t.dm; buildTaskFields(); });
    box.appendChild(row(fld("Nhóm", sN), fld("Loại việc", sL)));

    var g = t.nhom === "giang";
    if (g) {
      box.appendChild(row(fld("Học phần *", named(input("text", t.hp || "", { autocomplete: "off" }), "hp")),
        fld("Mã lớp", named(input("text", t.lop || "", { autocomplete: "off" }), "lop"))));
      box.appendChild(row(fld("Hệ đào tạo", named(select(HE.map(function (h) { return [h.id, h.ten]; }), t.he || "dh"), "he")),
        fld("Sĩ số", named(input("number", t.siSo || "", { min: 0, step: 1 }), "siSo"))));
      box.appendChild(row(fld("Cơ sở / nơi dạy", named(input("text", t.coSo || "", { placeholder: "Hà Nội, Phân hiệu TP HCM…" }), "coSo")),
        fld("Phòng học", named(input("text", t.phong || "", {}), "phong"))));
      box.appendChild(row(fld("Loại giờ", named(select(Object.keys(LOAI_GIO).map(function (k) { return [k, LOAI_GIO[k]]; }), t.loaiGio || "lt"), "loaiGio")),
        fld("Số tiết kế hoạch", named(input("number", t.tietKH || "", { min: 0, step: 0.5 }), "tietKH"), "(đủ tiết thì tự kết thúc)")));
      box.appendChild(row(fld("Số tiết mỗi buổi", named(input("number", t.tietBuoi || "", { min: 0, step: 0.5 }), "tietBuoi"), "(tự điền khi gắn buổi)"),
        fld("Số tiết nhập tay", named(input("number", t.tietTay != null ? t.tietTay : "", { min: 0, step: 0.5 }), "tietTay"), "(để trống: cộng từ lịch)")));
      var cks = el("div", "kk-checks");
      cks.appendChild(check("nn", "Giảng bằng tiếng nước ngoài", t.nn));
      cks.appendChild(check("nghiHe", "Dạy trong thời gian nghỉ hè", t.nghiHe));
      box.appendChild(cks);
    } else {
      box.appendChild(fld("Tên đầu việc *", named(input("text", t.ten || "", { autocomplete: "off", placeholder: "Ví dụ: Chấm thi KTHP Luật Dân sự lớp 2505LHOD" }), "ten")));
      if ((t.loai || "") === "coithi") {
        box.appendChild(row(fld("Thời lượng buổi thi", named(select([["150", "Từ 150 phút"], ["120", "120 phút"], ["90", "90 phút"], ["60", "60 phút"]], String(t.phut || 90)), "phut")),
          fld("Thời điểm", named(select([["0", "Trong giờ hành chính"], ["1", "Thứ 7, Chủ nhật, ngoài giờ"]], t.ngoaiGio ? "1" : "0"), "ngoaiGio"))));
      }
      if (t.nhom !== "khac") {
        var l = LOAI_BY[t.loai] || loais[0];
        box.appendChild(row(fld("Số lượng (" + l.dv + ")", named(input("number", t.sl != null ? t.sl : "", { min: 0, step: "any" }), "sl"), "(trống: đếm số buổi đã gắn, hoặc 1)"),
          fld("Định mức áp dụng", named(input("number", t.dm != null ? t.dm : "", { min: 0, step: "any", placeholder: String(l.id === "coithi" ? "theo bảng" : l.dm) }), "dm"), "(trống: theo quy chế)")));
        box.appendChild(row(fld("Số người cùng làm", named(input("number", t.nguoi != null ? t.nguoi : "", { min: 1, step: 1, placeholder: String(l.nguoi) }), "nguoi"), "(chia đều)"),
          t.nhom === "nckh" ? fld("Tỷ lệ được hưởng (%)", named(input("number", t.tyle != null ? t.tyle : "", { min: 0, max: 100, step: "any" }), "tyle"), "(chủ biên/chủ nhiệm ≥ 50%)") : el("span")));
      }
    }
    box.appendChild(fld("Sản phẩm đầu ra", named(input("text", t.sp || "", { placeholder: g ? "Ví dụ: 45 giờ giảng, bảng điểm" : "Ví dụ: bảng điểm, bài báo, biên bản" }), "sp")));
    box.appendChild(row(fld("Ngày giao", named(input("date", t.ngayGiao || ""), "ngayGiao")), fld("Hạn hoàn thành", named(input("date", t.han || ""), "han"), "(cần cho KPI)")));
    var endRow = row(fld("Ngày hoàn thành thực tế", named(input("date", t.ngayHT || ""), "ngayHT")), el("div", "kk-checks"));
    endRow.lastChild.appendChild(check("ketThuc", "Đã kết thúc (rời danh sách thả)", t.ketThuc));
    endRow.lastChild.appendChild(check("daTT", "Đã thanh toán trực tiếp (không tính định mức)", t.daTT));
    box.appendChild(endRow);

    var fs = el("fieldset", "field mode-set kk-kpi");
    fs.appendChild(el("legend", "", "Kê khai KPI quý"));
    var sK = named(select([["", "Không tính KPI (họp, hội nghị, tập huấn…)"], ["tx", "Nhiệm vụ thường xuyên"], ["dx", "Nhiệm vụ đột xuất"], ["sk", "Sáng kiến, giải pháp"]], t.kpi || ""), "kpi");
    sK.addEventListener("change", function () { readTaskForm(); buildTaskFields(); });
    var grid = el("div", "kk-kpi-grid");
    grid.appendChild(fld("Loại nhiệm vụ", sK));
    if (t.kpi === "tx") {
      var sM = named(select([["3", "3 mức tiến độ (T1, T2, T3)"], ["2", "2 mức tiến độ (T1, T2) – vd giảng dạy"]], String(t.muc || 2)), "muc");
      sM.addEventListener("change", function () { readTaskForm(); buildTaskFields(); });
      grid.appendChild(fld("Mức đánh giá", sM));
      var tdo = [["", "— chưa đánh giá —"], ["T2", "T2 – Đúng hạn"], ["T1", "T1 – Chậm"]];
      if (num(t.muc, 2) === 3) tdo.splice(1, 0, ["T3", "T3 – Vượt tiến độ"]);
      grid.appendChild(fld("Tiến độ (tự đánh giá)", named(select(tdo, t.td || ""), "td")));
      grid.appendChild(fld("Chất lượng (tự đánh giá)", named(select([["", "— chưa đánh giá —"], ["C3", "C3 – Tốt"], ["C2", "C2 – Đạt"], ["C1", "C1 – Chưa đạt"]], t.cl || ""), "cl")));
    } else if (t.kpi === "dx") {
      grid.appendChild(fld("Tiến độ (tự đánh giá)", named(select([["", "— chưa đánh giá —"], ["T2", "Bảo đảm"], ["T1", "Chậm"]], t.td || ""), "td")));
      grid.appendChild(fld("Chất lượng (tự đánh giá)", named(select([["", "— chưa đánh giá —"], ["C2", "Bảo đảm"], ["C1", "Chưa đạt"]], t.cl || ""), "cl")));
    } else if (t.kpi === "sk") {
      grid.appendChild(fld("Điểm sáng kiến (tối đa 5)", named(input("number", t.skDiem != null ? t.skDiem : "", { min: 0, max: 5, step: 0.5 }), "skDiem"), "(thủ trưởng chấm)"));
      grid.appendChild(fld("Phạm vi áp dụng", named(input("text", t.phamVi || ""), "phamVi")));
    }
    fs.appendChild(grid);
    box.appendChild(fs);
    var mfs = el("fieldset", "field mode-set kk-mc");
    mfs.appendChild(el("legend", "", "Minh chứng (đường dẫn Google Drive, PND hoặc trang web)"));
    var gy = mcGoiY(t);
    if (gy) mfs.appendChild(el("p", "legend kk-mc-hint", "Nên có: " + gy));
    var mlist = el("div", "kk-mc-list");
    var addMc = function (x) {
      var r = el("div", "kk-mc-row");
      var sl = select(MC_LOAI, x.loai || "qd"); sl.className = "mc-loai";
      var tn = input("text", x.ten || "", { placeholder: "Tên tài liệu (vd QĐ 123/QĐ-HVHC ngày …)" }); tn.className = "mc-ten";
      var u = input("url", x.url || "", { placeholder: "https://drive.google.com/…" }); u.className = "mc-url";
      r.appendChild(sl); r.appendChild(tn); r.appendChild(u);
      r.appendChild(btn("×", "danger", function () { r.remove(); }));
      mlist.appendChild(r);
    };
    var cur = mcList(t);
    (cur.length ? cur : [{}]).forEach(addMc);
    mfs.appendChild(mlist);
    mfs.appendChild(btn("+ Thêm minh chứng", "", function () { addMc({}); }));
    box.appendChild(mfs);
    box.appendChild(fld("Ghi chú", named(el("textarea"), "ghiChu")));
    box.querySelector("[name=ghiChu]").value = t.ghiChu || "";
    box.querySelector("[name=ghiChu]").rows = 2;

    var pv = el("p", "kk-preview"); pv.id = "taskPreview";
    box.appendChild(pv);
    if (t.id) {
      var ss = sessionsOf(t);
      if (ss.length) {
        var p = el("p", "legend", "Đã gắn " + ss.length + " buổi: " + ss.map(function (e) { var x = tietOfEvent(e); return fmt(e.date).slice(0, 5) + (t.nhom === "giang" ? " (" + (x.missing ? "?" : nf(x.v)) + "t)" : ""); }).join(", "));
        box.appendChild(p);
      }
    }
    box.querySelectorAll("input,select,textarea").forEach(function (n) { n.addEventListener("input", updatePreview); n.addEventListener("change", updatePreview); });
    updatePreview();
  }

  var NUM_FIELDS = ["siSo", "tietKH", "tietBuoi", "tietTay", "sl", "dm", "nguoi", "tyle", "skDiem", "muc", "phut"];
  function readTaskForm() {
    var box = $("#taskFields"), t = tf.t;
    box.querySelectorAll("[name]").forEach(function (n) {
      var k = n.name, v;
      if (n.type === "checkbox") v = n.checked ? true : undefined;
      else if (k === "ngoaiGio") v = n.value === "1" ? true : undefined;
      else v = String(n.value).trim();
      if (v === "") v = undefined;
      if (v !== undefined && NUM_FIELDS.indexOf(k) >= 0) v = Number(v);
      if (v === undefined) delete t[k]; else t[k] = v;
    });
    if (t.nhom === "giang") { t.loai = "giang"; t.ten = (t.hp || "") + (t.lop ? " – " + t.lop : ""); }
    if (box.querySelector(".kk-mc-list")) {
      var ml = [];
      box.querySelectorAll(".kk-mc-row").forEach(function (r) {
        var x = { loai: r.querySelector(".mc-loai").value, ten: r.querySelector(".mc-ten").value.trim(), url: r.querySelector(".mc-url").value.trim() };
        if (x.url || x.ten) ml.push(x);
      });
      delete t.mc;
      if (ml.length) t.mcList = ml; else delete t.mcList;
    }
    return t;
  }
  function updatePreview() {
    var t = readTaskForm(), p = $("#taskPreview");
    if (!p) return;
    if (t.nhom === "khac") { p.textContent = "Nhiệm vụ không quy đổi giờ; chỉ dùng cho kê khai KPI."; return; }
    var v = valueOf(Object.assign({ id: t.id || "__preview" }, t), "0000-00-00", "9999-12-31");
    var extra = t.nhom === "giang" ? " (CTĐT " + nf((HE_BY[t.he] || HE[0]).k) + ", quy mô " + nf(quyMo(t.siSo)) + (t.nn ? ", ngoại ngữ +1" : "") + (t.nghiHe ? ", nghỉ hè +1" : "") + ")" : "";
    p.textContent = "Quy đổi hiện tại: " + v.text + " = " + nf(v.v) + " " + NHOM[t.nhom].dv + extra + (t.daTT ? " · đã thanh toán trực tiếp nên không tính vào định mức" : "");
  }
  function validateTask(t) {
    if (t.nhom === "giang" && !t.hp) return "Chưa nhập học phần.";
    if (t.nhom !== "giang" && !t.ten) return "Chưa nhập tên đầu việc.";
    if (t.han && t.ngayGiao && t.han < t.ngayGiao) return "Hạn hoàn thành phải sau ngày giao.";
    if (isNum(t.skDiem) && (t.skDiem < 0 || t.skDiem > 5)) return "Điểm sáng kiến từ 0 đến 5.";
    if (isNum(t.tyle) && (t.tyle < 0 || t.tyle > 100)) return "Tỷ lệ hưởng từ 0 đến 100%.";
    var badMc = (t.mcList || []).filter(function (x) { return !/^https?:\/\/\S+$/i.test(x.url || ""); })[0];
    if (badMc) return "Minh chứng “" + (badMc.ten || MC_BY[badMc.loai]) + "” chưa có đường dẫn hợp lệ (bắt đầu bằng https://).";
    return "";
  }

  function taskBusy(on) {
    $("#taskForm").querySelectorAll("button").forEach(function (b) { b.disabled = on; });
    $("#saveTask").textContent = on ? "Đang lưu…" : "Lưu";
  }
  $("#taskForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var t = readTaskForm();
    var err = validateTask(t);
    if (err) { $("#taskError").textContent = err; return; }
    if (!t.id) t.id = newId();
    var saved = JSON.parse(JSON.stringify(t));
    taskBusy(true);
    A().commit(function (data) {
      var i = data.tasks.findIndex(function (x) { return x.id === saved.id; });
      if (i >= 0) data.tasks[i] = saved; else data.tasks.push(saved);
    }).then(function () {
      $("#taskDialog").close();
      toast(tf.isNew ? "Đã thêm đầu việc." : "Đã lưu đầu việc.", "ok");
      if (tf.cb) tf.cb(saved);
      if (!tf.fromEvent) A().render();
    }).catch(function (x) { $("#taskError").textContent = x.message || "Không lưu được."; })
      .then(function () { taskBusy(false); });
  });
  $("#deleteTask").addEventListener("click", function () {
    var t = tf.t; if (!t || !t.id) return;
    var n = sessionsOf(t).length;
    if (!window.confirm("Xóa đầu việc “" + taskLabel(t) + "”?" + (n ? " " + n + " buổi trên lịch vẫn giữ nguyên, chỉ bỏ liên kết." : ""))) return;
    taskBusy(true);
    A().commit(function (data) {
      data.tasks = data.tasks.filter(function (x) { return x.id !== t.id; });
      data.events.forEach(function (e) { if (e.taskId === t.id) delete e.taskId; });
    }).then(function () { $("#taskDialog").close(); toast("Đã xóa đầu việc.", "ok"); A().render(); })
      .catch(function (x) { $("#taskError").textContent = x.message || "Không xóa được."; })
      .then(function () { taskBusy(false); });
  });

  /* ---------- Tab MINH CHỨNG ---------- */
  function mcData() {
    var y = ui.fNam === "" ? null : +ui.fNam;
    return sortTasks(tasks()).filter(function (t) {
      if (t.nhom === "khac" && !mcList(t).length) return false;
      if (y !== null && !inNamHoc(t, y)) return false;
      if (ui.mcNhom && t.nhom !== ui.mcNhom) return false;
      var n = mcList(t).length;
      if (ui.mcTT === "thieu" && n) return false;
      if (ui.mcTT === "co" && !n) return false;
      return true;
    });
  }
  function renderMc(body) {
    var tl = tools();
    var sY = select(namOptions(true), ui.fNam);
    sY.addEventListener("change", function () { ui.fNam = this.value; render(); });
    var sN = select([["", "Tất cả nhóm"]].concat(NHOM_ORDER.map(function (k) { return [k, NHOM[k].ten]; })), ui.mcNhom);
    sN.addEventListener("change", function () { ui.mcNhom = this.value; render(); });
    var sT = select([["", "Tất cả"], ["thieu", "Thiếu minh chứng"], ["co", "Đã có minh chứng"]], ui.mcTT);
    sT.addEventListener("change", function () { ui.mcTT = this.value; render(); });
    tl.appendChild(inlineField("Năm học", sY));
    tl.appendChild(inlineField("Nhóm", sN));
    tl.appendChild(inlineField("Trạng thái", sT));
    tl.appendChild(btn("Xuất danh mục minh chứng", "primary", exportMc));
    body.appendChild(tl);
    var list = mcData();
    var co = list.filter(function (t) { return mcList(t).length; }).length;
    var nFile = list.reduce(function (s, t) { return s + mcList(t).length; }, 0);
    var cards = el("div", "kk-cards");
    cards.appendChild(card("Đầu việc", String(list.length), ui.fNam ? "Năm học " + ui.fNam + "–" + (+ui.fNam + 1) : "Tất cả các năm"));
    cards.appendChild(card("Đã có minh chứng", String(co), list.length ? nf(co / list.length * 100) + "%" : ""));
    cards.appendChild(card("Thiếu minh chứng", String(list.length - co), list.length - co ? "Bấm vào dòng để bổ sung" : "Đủ", list.length - co > 0));
    cards.appendChild(card("Tệp, đường dẫn", String(nFile), ""));
    body.appendChild(cards);
    NHOM_ORDER.forEach(function (k) {
      var items = list.filter(function (t) { return t.nhom === k; });
      if (!items.length) return;
      var sec = el("section", "stats-group");
      sec.appendChild(el("h3", "stats-group-title", NHOM[k].ten.toUpperCase() + " · " + items.length + " đầu việc · thiếu " + items.filter(function (t) { return !mcList(t).length; }).length));
      sec.appendChild(table(["Đầu việc", "Thời gian", "Minh chứng đã có", "Nên có"], items.map(function (t) {
        var n = mcList(t).length;
        return { cells: [taskLabel(t), (t.ngayGiao ? fmt(t.ngayGiao) : "…") + " → " + fmt(attrDate(t) || ""), mcNodes(t), mcGoiY(t)], warnAt: n ? -1 : 3,
          onClick: editor() ? function () { openTaskForm(t); } : null };
      }), "detail"));
      body.appendChild(sec);
    });
    if (!list.length) body.appendChild(el("p", "empty-note", "Không có đầu việc nào phù hợp bộ lọc."));
    body.appendChild(note("Tệp minh chứng lưu trên Google Drive (hoặc thư viện Phúc Nguyên Digital), ở đây chỉ lưu đường dẫn. Đặt quyền xem “Bất kỳ ai có đường liên kết” nếu cần nộp cho Khoa, Ban Tổ chức cán bộ."));
  }
  function exportMc() {
    var p = profile(), list = mcData();
    var rows = [["DANH MỤC MINH CHỨNG KÊ KHAI — " + (ui.fNam ? "NĂM HỌC " + ui.fNam + "–" + (+ui.fNam + 1) : "TẤT CẢ CÁC NĂM")], ["Họ và tên: " + p.hoTen + " · " + p.donVi], [],
      ["STT", "Nhóm", "Đầu việc", "Thời gian", "Loại minh chứng", "Tên tài liệu", "Đường dẫn", "Ghi chú"]];
    var links = [], n = 0;
    list.forEach(function (t) {
      var l = mcList(t), time = (t.ngayGiao ? fmt(t.ngayGiao) : "") + " – " + fmt(attrDate(t) || "");
      if (!l.length) { rows.push([++n, NHOM[t.nhom].ten, taskLabel(t), time, "", "", "", "THIẾU – nên có: " + mcGoiY(t)]); return; }
      l.forEach(function (m, i) {
        rows.push([i ? "" : ++n, i ? "" : NHOM[t.nhom].ten, i ? "" : taskLabel(t), i ? "" : time, MC_BY[m.loai] || "", m.ten || "", m.url, ""]);
        links.push([rows.length - 1, 6, m.url]);
      });
    });
    excel("danh-muc-minh-chung-" + (ui.fNam || "tat-ca"), [{ name: "Minh chứng", rows: rows, cols: [6, 26, 44, 24, 30, 36, 48, 40], links: links }]);
  }

  /* ---------- Tab ĐỊNH MỨC NĂM HỌC ---------- */
  function namTong(y) {
    var r = namHocRange(y), dm = dinhMuc(y);
    var by = { giang: [], gangiang: [], nckh: [], pvcd: [] }, tt = [];
    tasks().forEach(function (t) {
      if (!by[t.nhom]) return;
      var v = valueOf(t, r.from, r.to);
      if (!v.qty && !v.v) return;
      (t.daTT ? tt : by[t.nhom]).push({ t: t, v: v });
    });
    var sum = function (k) { return r2(by[k].reduce(function (s, x) { return s + x.v.v; }, 0)); };
    var TT = sum("giang"), GG = sum("gangiang"), NC = sum("nckh"), PV = sum("pvcd");
    var tietTT = by.giang.reduce(function (s, x) { return s + x.v.qty; }, 0);
    var thieu = Math.max(0, dm.giang - TT);
    var ggTinh = r2(Math.min(GG, thieu, dm.giang * 0.5));
    var tong = r2(TT + ggTinh);
    var vuot = r2(tong - dm.giang);
    var bu = 0, buNote = "";
    if (NC < dm.nckh) {
      if (NC < dm.nckh * 0.5) buNote = "NCKH chưa đạt 50% định mức nên không được bù từ giờ giảng (Điều 19.7).";
      else if (vuot > 0) { bu = r2(Math.min(dm.nckh - NC, vuot / 100)); buNote = "Có thể bù " + nf(bu) + " ĐVSP từ " + nf(bu * 100) + " giờ giảng vượt (100 giờ chuẩn = 1 ĐVSP); số giờ này trừ vào giờ vượt khi thanh toán."; }
      else buNote = "Thiếu NCKH và không có giờ giảng vượt để bù.";
    }
    return { r: r, dm: dm, by: by, tt: tt, TT: TT, GG: GG, ggTinh: ggTinh, tong: tong, vuot: vuot, NC: NC, PV: PV, bu: bu, buNote: buNote, tietTT: tietTT };
  }

  function renderNam(body) {
    var tl = tools();
    var y0 = namHocOf(todayISO());
    var ys = []; for (var y = y0 + 1; y >= 2024; y--) ys.push([String(y), y + "–" + (y + 1)]);
    var sY = select(ys, String(ui.nam));
    sY.addEventListener("change", function () { ui.nam = +this.value; render(); });
    tl.appendChild(inlineField("Năm học", sY));
    tl.appendChild(btn("Xuất Excel", "primary", function () { exportNam(namTong(ui.nam)); }));
    body.appendChild(tl);
    var s = namTong(ui.nam), dm = s.dm;
    body.appendChild(el("p", "stats-range", s.r.label + " (" + fmt(s.r.from) + " – " + fmt(s.r.to) + ") · " + dm.chucDanh));
    var cards = el("div", "kk-cards");
    cards.appendChild(card("Giảng dạy (giờ chuẩn)", nf(s.tong) + " / " + nf(dm.giang),
      "Trực tiếp " + nf(s.TT) + " + gắn giảng dạy được tính " + nf(s.ggTinh) + (s.vuot >= 0 ? " · vượt " + nf(s.vuot) : " · thiếu " + nf(-s.vuot)), s.vuot < 0));
    cards.appendChild(card("Giờ trực tiếp so với sàn 50%", nf(s.TT) + " / " + nf(dm.giang * 0.5), s.TT >= dm.giang * 0.5 ? "Đạt yêu cầu tối thiểu" : "Chưa đạt: giờ trực tiếp phải ≥ 50% định mức", s.TT < dm.giang * 0.5));
    cards.appendChild(card("Nghiên cứu khoa học (ĐVSP)", nf(s.NC) + " / " + nf(dm.nckh), s.buNote || (s.NC >= dm.nckh ? "Đạt định mức" : ""), s.NC < dm.nckh));
    cards.appendChild(card("Phục vụ cộng đồng, nhiệm vụ khác (giờ)", nf(s.PV) + " / " + nf(dm.pvcd), s.PV >= dm.pvcd ? "Đạt định mức" : "Còn thiếu " + nf(dm.pvcd - s.PV) + " giờ", s.PV < dm.pvcd));
    body.appendChild(cards);
    var dmNote = "Định mức theo chức danh: " + nf(dm.base.giang) + " giờ chuẩn giảng dạy, " + nf(dm.base.nckh) + " ĐVSP, " + nf(dm.base.pvcd) + " giờ phục vụ cộng đồng (Điều 16 QĐ 3613).";
    if (dm.why.length) dmNote += " Giảm trừ: " + dm.why.join("; ") + " → định mức giảng dạy còn " + nf(dm.giang) + " giờ chuẩn (Điều 17).";
    body.appendChild(note(dmNote));
    body.appendChild(note("Hoạt động gắn với giảng dạy (ra đề, coi thi, chấm thi, hướng dẫn…) chỉ được tính khi giờ trực tiếp chưa đủ định mức và không vượt 50% định mức (Phụ lục I.B). Tổng gắn giảng dạy trong năm: " + nf(s.GG) + " giờ chuẩn."));

    var groups = [["giang", "GIẢNG DẠY TRỰC TIẾP"], ["gangiang", "HOẠT ĐỘNG GẮN VỚI GIẢNG DẠY"], ["nckh", "NGHIÊN CỨU KHOA HỌC"], ["pvcd", "PHỤC VỤ CỘNG ĐỒNG, NHIỆM VỤ KHÁC"]];
    groups.forEach(function (g) {
      var items = s.by[g[0]];
      if (!items.length) return;
      var sec = el("section", "stats-group");
      var tot = items.reduce(function (a, x) { return a + x.v.v; }, 0);
      sec.appendChild(el("h3", "stats-group-title", g[1] + " · " + items.length + " đầu việc · " + nf(tot) + " " + NHOM[g[0]].dv));
      sec.appendChild(table(["Đầu việc", "Loại", "Cách tính", "Quy đổi", "Minh chứng"], items.map(function (x) {
        return { cells: [taskLabel(x.t), loaiOf(x.t).ten, x.v.text, nf(x.v.v), mcNodes(x.t)], num: [3], onClick: editor() ? function () { openTaskForm(x.t); } : null };
      }), "detail"));
      body.appendChild(sec);
    });
    if (s.tt.length) {
      var sec = el("section", "stats-group");
      sec.appendChild(el("h3", "stats-group-title", "ĐÃ THANH TOÁN TRỰC TIẾP (không tính vào định mức – Điều 20.2)"));
      sec.appendChild(table(["Đầu việc", "Nhóm", "Quy đổi"], s.tt.map(function (x) { return { cells: [taskLabel(x.t), NHOM[x.t.nhom].ten, nf(x.v.v) + " " + NHOM[x.t.nhom].dv], num: [2] }; })));
      body.appendChild(sec);
    }
    // Số liệu điền phiếu tự đánh giá (Mẫu 5.8)
    var sec2 = el("section", "stats-group");
    sec2.appendChild(el("h3", "stats-group-title", "SỐ LIỆU ĐIỀN PHIẾU TỰ ĐÁNH GIÁ (MẪU 5.8 – PHẦN ĐỊNH MỨC THEO CHỨC DANH)"));
    var ct = s.by.nckh.map(function (x) { return "– " + x.t.ten + (x.t.sp ? " (" + x.t.sp + ")" : "") + (x.t.ngayHT ? ", " + fmt(x.t.ngayHT) : "") + ": " + nf(x.v.v) + " ĐVSP"; });
    var pre = el("pre", "kk-pre",
      "1. Giảng dạy\n- Tổng số giờ chuẩn: " + nf(s.tong) + " giờ\n- Tổng số giờ trực tiếp lên lớp: " + nf(s.tietTT) + " giờ\n" +
      "2. Nghiên cứu khoa học\n- Tổng số công trình đã thực hiện: " + s.by.nckh.length + "\n" + (ct.length ? ct.join("\n") + "\n" : "") + "- Quy đổi: " + nf(s.NC) + " ĐVSP (" + nf(s.NC * 300) + " giờ)\n" +
      "3. Hoạt động khác: " + nf(s.PV) + " giờ\n" + s.by.pvcd.map(function (x) { return "– " + x.t.ten + ": " + nf(x.v.v) + " giờ"; }).join("\n"));
    sec2.appendChild(pre);
    sec2.appendChild(note("Mẫu 5.8 ghi định mức ngạch Giảng viên là NCKH 150 giờ chuẩn và hoạt động khác 274 giờ hành chính, khác QĐ 3613 (2,0 ĐVSP và 470 giờ). Ứng dụng tính theo QĐ 3613; nếu Khoa hướng dẫn khác, sửa định mức ở tab HỒ SƠ.", "kk-warn"));
    body.appendChild(sec2);
  }

  function exportNam(s) {
    var p = profile(), dm = s.dm;
    var sum = [["TỔNG HỢP THỰC HIỆN ĐỊNH MỨC — " + s.r.label.toUpperCase()], ["Họ và tên: " + p.hoTen + " · " + dm.chucDanh + " · " + p.donVi], [],
      ["Nội dung", "Định mức", "Thực hiện", "Chênh lệch", "Ghi chú"],
      ["Giảng dạy (giờ chuẩn)", dm.giang, s.tong, r2(s.tong - dm.giang), "Trực tiếp " + s.TT + "; gắn giảng dạy được tính " + s.ggTinh + "/" + s.GG],
      ["Giờ trực tiếp (sàn 50%)", r2(dm.giang * 0.5), s.TT, r2(s.TT - dm.giang * 0.5), ""],
      ["NCKH (ĐVSP)", dm.nckh, s.NC, r2(s.NC - dm.nckh), s.buNote],
      ["Phục vụ cộng đồng, nhiệm vụ khác (giờ)", dm.pvcd, s.PV, r2(s.PV - dm.pvcd), ""], [],
      ["Giảm trừ: " + (dm.why.join("; ") || "không")]];
    var detail = [["Nhóm", "Đầu việc", "Loại", "Cách tính", "Quy đổi", "Đơn vị", "Ngày giao", "Hạn", "Hoàn thành", "Minh chứng"]];
    ["giang", "gangiang", "nckh", "pvcd"].forEach(function (k) {
      s.by[k].forEach(function (x) { detail.push([NHOM[k].ten, taskLabel(x.t), loaiOf(x.t).ten, x.v.text, x.v.v, NHOM[k].dv, fmt(x.t.ngayGiao), fmt(x.t.han), fmt(x.t.ngayHT), mcList(x.t).map(function (m) { return m.url; }).join("\n")]); });
    });
    s.tt.forEach(function (x) { detail.push(["Đã thanh toán trực tiếp", taskLabel(x.t), loaiOf(x.t).ten, x.v.text, x.v.v, NHOM[x.t.nhom].dv, fmt(x.t.ngayGiao), fmt(x.t.han), fmt(x.t.ngayHT), mcList(x.t).map(function (m) { return m.url; }).join("\n")]); });
    excel("dinh-muc-nam-hoc-" + s.r.from.slice(0, 4) + "-" + s.r.to.slice(0, 4), [
      { name: "Tổng hợp", rows: sum, cols: [38, 12, 12, 12, 60] },
      { name: "Chi tiết", rows: detail, cols: [26, 40, 40, 30, 10, 10, 12, 12, 12, 30] }
    ]);
  }

  /* ---------- Tab KPI QUÝ ---------- */
  function renderKpi(body) {
    var tl = tools();
    var f = input("date", ui.kyFrom), t = input("date", ui.kyTo);
    f.addEventListener("change", function () { if (this.value) { ui.kyFrom = this.value; render(); } });
    t.addEventListener("change", function () { if (this.value) { ui.kyTo = this.value; render(); } });
    var y = +ui.kyTo.slice(0, 4);
    var qs = [["", "Chọn nhanh…"]];
    [y, y - 1].forEach(function (yy) { for (var q = 4; q >= 1; q--) qs.push([q + "-" + yy, "Quý " + ["", "I", "II", "III", "IV"][q] + "/" + yy]); });
    var sQ = select(qs, "");
    sQ.addEventListener("change", function () { if (!this.value) return; var p = this.value.split("-"); var r = quarterRange(+p[0], +p[1]); ui.kyFrom = r.from; ui.kyTo = r.to; render(); });
    tl.appendChild(inlineField("Kỳ đánh giá", sQ));
    tl.appendChild(inlineField("Từ ngày", f));
    tl.appendChild(inlineField("Đến ngày", t));
    tl.appendChild(btn("Xuất Bảng kê khai (PL 09)", "primary", function () { exportKpi(); }));
    body.appendChild(tl);
    var k = kpi(ui.kyFrom, ui.kyTo);
    body.appendChild(el("p", "stats-range", "Kỳ " + fmt(ui.kyFrom) + " – " + fmt(ui.kyTo) + " · " + k.tx.length + " nhiệm vụ thường xuyên, " + k.dx.length + " đột xuất, " + k.sk.length + " sáng kiến"));
    var cards = el("div", "kk-cards");
    cards.appendChild(card("Điểm KPI quý (dự kiến)", nf(k.total) + " / 60", "Quy đổi vào phiếu năm: " + Math.round(k.total / 4) + " điểm (KPI : 4)"));
    cards.appendChild(card("Thường xuyên (tối đa 45)", nf(k.TX), "Khối lượng " + nf(k.KL) + " · Tiến độ " + nf(k.TD) + " · Chất lượng " + nf(k.CL)));
    cards.appendChild(card("Đột xuất (tối đa 10)", nf(k.DX), k.dn ? "Hoàn thành " + nf(k.DHT) + " · Tiến độ " + nf(k.DTD) + " · Chất lượng " + nf(k.DCL) : "Chưa có nhiệm vụ đột xuất nên phần này bằng 0 (theo công thức Excel)", !k.dn));
    cards.appendChild(card("Sáng kiến, giải pháp (tối đa 5)", nf(k.SK), k.sk.length ? "" : "Chưa có sáng kiến được chấm"));
    body.appendChild(cards);
    body.appendChild(note("Hệ số: tỷ lệ T3 " + nf(k.t3r * 100) + "% → hệ số tiến độ " + k.KTD + "; tỷ lệ C3 " + nf(k.c3r * 100) + "% → hệ số chất lượng " + k.KCL + ". Điểm tính theo đánh giá của cá nhân; cấp quản lý chấm lại trên phần mềm Học viện."));
    if (k.noHan.length) body.appendChild(note(k.noHan.length + " nhiệm vụ chưa có hạn hoàn thành nên chưa được xếp vào kỳ nào: " + k.noHan.map(taskLabel).join("; ") + ".", "kk-warn"));
    var mk = function (list, dx) {
      return list.map(function (x) {
        var ss = sessionsOf(x).filter(function (e) { return inRange(e.date, ui.kyFrom, ui.kyTo); });
        var td = dx ? ({ T2: "Bảo đảm", T1: "Chậm" }[x.td] || "") : (x.td || "");
        var cl = dx ? ({ C2: "Bảo đảm", C1: "Chưa đạt" }[x.cl] || "") : (x.cl || "");
        return {
          cells: [taskLabel(x), x.sp || "", fmt(x.ngayGiao), fmt(x.han), ss.length ? ss.length + " buổi" : "", fmt(x.ngayHT), td || "—", cl || "—", dx ? "" : (num(x.muc, 2) === 3 ? "3 mức" : "2 mức")],
          warnAt: !x.ngayHT || !x.td ? 5 : -1, onClick: editor() ? function () { openTaskForm(x); } : null
        };
      });
    };
    var s1 = el("section", "stats-group");
    s1.appendChild(el("h3", "stats-group-title", "I. NHIỆM VỤ THƯỜNG XUYÊN · đã hoàn thành " + k.HT + "/" + k.NV));
    s1.appendChild(table(["Nhiệm vụ cụ thể", "Sản phẩm đầu ra", "Ngày giao", "Hạn", "Kê khai", "Hoàn thành", "Tiến độ", "Chất lượng", "Loại"], mk(k.tx), "detail"));
    body.appendChild(s1);
    var s2 = el("section", "stats-group");
    s2.appendChild(el("h3", "stats-group-title", "II. NHIỆM VỤ ĐỘT XUẤT · đã hoàn thành " + k.dh + "/" + k.dn));
    s2.appendChild(table(["Nhiệm vụ cụ thể", "Sản phẩm đầu ra", "Ngày giao", "Hạn", "Kê khai", "Hoàn thành", "Tiến độ", "Chất lượng", ""], mk(k.dx, true), "detail"));
    body.appendChild(s2);
    if (k.sk.length) {
      var s3 = el("section", "stats-group");
      s3.appendChild(el("h3", "stats-group-title", "III. SÁNG KIẾN, Ý TƯỞNG, GIẢI PHÁP"));
      s3.appendChild(table(["Tên", "Nội dung", "Ngày", "Phạm vi áp dụng", "Điểm"], k.sk.map(function (x) { return { cells: [x.ten, x.sp || x.ghiChu || "", fmt(x.ngayHT || x.han || x.ngayGiao), x.phamVi || "", nf(num(x.skDiem))], num: [4], onClick: editor() ? function () { openTaskForm(x); } : null }; })));
      body.appendChild(s3);
    }
    body.appendChild(note("Công thức chép theo tệp Excel KPI của Học viện: khối lượng = hoàn thành/phải hoàn thành × 25; tiến độ = (T2+T3)/hoàn thành × 8,5 × hệ số (tối đa 9); chất lượng = (C2+C3)/hoàn thành × 10 × hệ số (tối đa 11); đột xuất tối đa 10; sáng kiến tối đa 5. Một nhiệm vụ thuộc kỳ khi hạn nằm trong kỳ, hoặc hạn sau kỳ nhưng đã hoàn thành trong kỳ."));
  }

  function exportKpi() {
    var p = profile(), k = kpi(ui.kyFrom, ui.kyTo), dm = dinhMuc(namHocOf(ui.kyTo));
    var q = (function () { for (var y = +ui.kyTo.slice(0, 4) + 1; y >= +ui.kyTo.slice(0, 4) - 1; y--) for (var i = 1; i <= 4; i++) { var r = quarterRange(i, y); if (ui.kyTo >= r.from && ui.kyTo <= r.to) return { q: ["", "I", "II", "III", "IV"][i], y: y }; } return { q: "", y: ui.kyTo.slice(0, 4) }; })();
    var head = function (title) {
      return [[], ["CƠ QUAN, ĐƠN VỊ QUẢN LÝ TRỰC TIẾP", "", "", "", "", "", "ĐẢNG CỘNG SẢN VIỆT NAM"], [p.donVi.toUpperCase() + " *"],
        ["BẢNG KÊ KHAI CÔNG VIỆC CÁ NHÂN THEO QUÝ"], ["- Họ và tên: " + p.hoTen], ["- Chức danh, chức vụ: " + dm.chucDanh],
        ["- Vị trí việc làm đang đảm nhiệm: " + p.viTri], ["- Kỳ đánh giá Quý: " + q.q + " (" + fmt(ui.kyFrom) + " – " + fmt(ui.kyTo) + ")"], ["- Năm: " + q.y], [title]];
    };
    var cols = [6, 40, 26, 12, 12, 12, 40, 12, 10, 10, 10, 10, 20, 20, 26];
    var hdr = [["Stt", "Nhiệm vụ cụ thể (*)", "Sản phẩm đầu ra", "Ngày giao", "Hạn hoàn thành (*)", "Kê khai công việc", "", "Ngày hoàn thành thực tế (*)", "Tiến độ", "", "Chất lượng", "", "Ghi chú (Cá nhân)", "Ghi chú (Lãnh đạo)", "Loại nhiệm vụ (*)"],
      ["", "", "", "", "", "Ngày", "Nội dung thực hiện", "", "Cá nhân tự đánh giá", "Cấp phụ trách trực tiếp quản lý đánh giá", "Cá nhân tự đánh giá", "Cấp phụ trách trực tiếp quản lý đánh giá", "", "", ""]];
    var merges = [mg(10, 5, 10, 6), mg(10, 8, 10, 9), mg(10, 10, 10, 11)];
    var line = function (x, i, dx) {
      var ss = sessionsOf(x).filter(function (e) { return inRange(e.date, ui.kyFrom, ui.kyTo); });
      var ngay = ss.length ? ss.map(function (e) { return fmt(e.date); }).join("\n") : fmt(x.ngayHT);
      var nd = ss.length ? ss.map(function (e) { var tt = tietOfEvent(e); return e.title + (x.nhom === "giang" && !tt.missing ? " (" + nf(tt.v) + " tiết)" : ""); }).join("\n") : (x.sp || x.ten || "");
      var td = dx ? ({ T2: "Bảo đảm", T1: "Chậm" }[x.td] || "") : (x.td || "");
      var cl = dx ? ({ C2: "Bảo đảm", C1: "Chưa đạt" }[x.cl] || "") : (x.cl || "");
      return [i + 1, taskLabel(x), x.sp || "", fmt(x.ngayGiao), fmt(x.han), ngay, nd, fmt(x.ngayHT), td, "", cl, "", x.ghiChu || "", "", dx ? "" : (num(x.muc, 2) === 3 ? "Nhiệm vụ có 3 mức đánh giá" : "Nhiệm vụ có 2 mức đánh giá")];
    };
    var sign = [[], ["NGƯỜI KÊ (Ký và ghi rõ họ tên)", "", "", "PHÊ DUYỆT CỦA CẤP PHỤ TRÁCH TRỰC TIẾP (Nếu có)", "", "", "", "", "", "PHÊ DUYỆT CỦA THỦ TRƯỞNG ĐƠN VỊ"], [], [], [p.hoTen]];
    var tx = head("I. NHIỆM VỤ THƯỜNG XUYÊN").concat(hdr, k.tx.map(function (x, i) { return line(x, i); }), sign);
    var dxr = head("II. NHIỆM VỤ ĐỘT XUẤT, ĐỘT PHÁ, ĐỔI MỚI SÁNG TẠO DO CẤP CÓ THẨM QUYỀN GIAO").concat(hdr, k.dx.map(function (x, i) { return line(x, i, true); }), sign);
    var skr = head("III. SÁNG KIẾN, Ý TƯỞNG, GIẢI PHÁP ĐỔI MỚI").concat([["Stt", "Tên sáng kiến, ý tưởng, giải pháp", "", "Nội dung", "", "", "", "", "", "Ngày đề xuất", "Phạm vi áp dụng thực tế", "Thủ trưởng đơn vị chấm điểm (không quá 05 điểm)", "Ghi chú (Cá nhân)", "Ghi chú (Lãnh đạo)"]],
      k.sk.map(function (x, i) { return [i + 1, x.ten, "", x.sp || x.ghiChu || "", "", "", "", "", "", fmt(x.ngayHT || x.han || x.ngayGiao), x.phamVi || "", num(x.skDiem), "", ""]; }), sign);
    var calc = [["BẢNG TÍNH ĐIỂM HIỆU SUẤT CÔNG VIỆC (KPI) — " + fmt(ui.kyFrom) + " – " + fmt(ui.kyTo)], ["Họ và tên: " + p.hoTen], [],
      ["I. NHIỆM VỤ THƯỜNG XUYÊN (tối đa 45 điểm)"], ["Ký hiệu", "Chỉ tiêu", "Giá trị"],
      ["NV", "Tổng số nhiệm vụ phải hoàn thành", k.NV], ["HT", "Tổng số nhiệm vụ đã hoàn thành", k.HT],
      ["KL", "Điểm khối lượng công việc (tối đa 25)", r2(k.KL)], ["", "Tỷ lệ vượt tiến độ (T3)", r2(k.t3r)], ["KTĐ", "Hệ số vượt tiến độ", k.KTD],
      ["TĐ", "Điểm tiến độ thực hiện (tối đa 9)", r2(k.TD)], ["", "Tỷ lệ chất lượng tốt (C3)", r2(k.c3r)], ["KCL", "Hệ số chất lượng tốt", k.KCL],
      ["CL", "Điểm chất lượng công việc (tối đa 11)", r2(k.CL)], ["KPITX", "ĐIỂM NHIỆM VỤ THƯỜNG XUYÊN", r2(k.TX)], [],
      ["II. NHIỆM VỤ ĐỘT XUẤT (tối đa 10 điểm)"], ["", "Tổng số NV đột xuất được giao", k.dn], ["", "Số NV đột xuất đã hoàn thành", k.dh],
      ["ĐHT", "Điểm tỷ lệ hoàn thành (tối đa 5)", k.DHT], ["ĐTĐ", "Điểm tỷ lệ tiến độ (tối đa 2,5)", k.DTD], ["ĐCL", "Điểm tỷ lệ chất lượng (tối đa 2,5)", k.DCL],
      ["KPIĐX", "ĐIỂM NHIỆM VỤ ĐỘT XUẤT", r2(k.DX)], [], ["III. SÁNG KIẾN, GIẢI PHÁP (tối đa 5 điểm)"], ["KPISK", "ĐIỂM SÁNG KIẾN, GIẢI PHÁP", k.SK], [],
      ["TỔNG ĐIỂM KPI QUÝ (KPITX + KPIĐX + KPISK)", "", r2(k.total)], ["Điểm quy đổi vào phiếu tự đánh giá năm (KPI : 4, làm tròn)", "", Math.round(k.total / 4)]];
    excel("bang-ke-khai-kpi-" + ui.kyFrom + "_" + ui.kyTo, [
      { name: "Nhiệm vụ thường xuyên", rows: tx, cols: cols, merges: merges },
      { name: "Nhiệm vụ đột xuất", rows: dxr, cols: cols, merges: merges },
      { name: "Sáng kiến, giải pháp", rows: skr, cols: [6, 36, 4, 40, 4, 4, 4, 4, 4, 12, 24, 16, 20, 20] },
      { name: "Tính điểm KPI", rows: calc, cols: [10, 48, 12] }
    ]);
  }

  /* ---------- Tab MẪU 13 (thống kê giờ giảng) ---------- */
  function m13Rows(from, to) {
    return sortTasks(tasks().filter(function (t) { return t.nhom === "giang"; })).map(function (t) {
      var ti = tietRange(t, from, to);
      if (!ti) return null;
      var ss = sessionsOf(t).filter(function (e) { return inRange(e.date, from, to); });
      var a = ss.length ? ss[0].date : (t.ngayGiao || ""), b = ss.length ? ss[ss.length - 1].date : (t.ngayHT || t.han || "");
      var done = tietRange(t, "0000-00-00", to);
      var con = !isDone(t) && num(t.tietKH) > done ? r2(num(t.tietKH) - done) : 0;
      return { t: t, tiet: ti, a: a, b: b, con: con, gc: r2(ti * heSo(t)), he: (HE_BY[t.he] || HE[0]).m13 };
    }).filter(Boolean);
  }
  function renderM13(body) {
    var tl = tools();
    var f = input("date", ui.m13From), t = input("date", ui.m13To);
    f.addEventListener("change", function () { if (this.value) { ui.m13From = this.value; render(); } });
    t.addEventListener("change", function () { if (this.value) { ui.m13To = this.value; render(); } });
    tl.appendChild(inlineField("Từ ngày", f));
    tl.appendChild(inlineField("Đến ngày", t));
    tl.appendChild(btn("Xuất Mẫu 13", "primary", exportM13));
    body.appendChild(tl);
    var rows = m13Rows(ui.m13From, ui.m13To);
    var tot = rows.reduce(function (s, r) { return s + r.tiet; }, 0);
    var gc = rows.reduce(function (s, r) { return s + r.gc; }, 0);
    body.appendChild(el("p", "stats-range", "Thống kê giờ giảng từ " + fmt(ui.m13From) + " đến " + fmt(ui.m13To) + " · " + rows.length + " lớp · " + nf(tot) + " giờ trực tiếp · " + nf(gc) + " giờ chuẩn quy đổi"));
    body.appendChild(table(["Học phần", "Lớp, thời gian", "Loại giờ", "Giờ thực hiện", "Còn lại năm sau", "Sĩ số", "Nơi dạy, ghi chú", "Giờ chuẩn (QĐ 3613)"], rows.map(function (r) {
      return {
        cells: [r.t.hp, "Lớp: " + (r.t.lop || "") + "\nThời gian: " + fmt(r.a) + " đến " + fmt(r.b), LOAI_GIO[r.t.loaiGio || "lt"], nf(r.tiet), r.con ? nf(r.con) : "0", r.t.siSo || "", [r.t.coSo, r.t.daTT ? "ĐN thanh toán" : ""].filter(Boolean).join(" · "), nf(r.gc) + " (×" + nf(heSo(r.t)) + ")"],
        num: [3, 4, 5, 7], cls: "kk-pre-line", onClick: editor() ? function () { openTaskForm(r.t); } : null
      };
    }), "detail"));
    if (!rows.length) body.appendChild(el("p", "empty-note", "Chưa có lớp học phần nào có giờ giảng trong khoảng này. Gắn các buổi giảng vào đầu việc ở tab ĐẦU VIỆC."));
    body.appendChild(note("Cột “Giờ thực hiện” là số tiết trực tiếp (giống Mẫu 13 của Khoa); cột “Giờ chuẩn” là quy đổi theo hệ số Phụ lục I.A QĐ 3613 để sếp tự đối chiếu."));
  }
  function exportM13() {
    var p = profile(), from = ui.m13From, to = ui.m13To, rows = m13Rows(from, to), dm = dinhMuc(namHocOf(to));
    var out = [["HỌC VIỆN HÀNH CHÍNH VÀ QUẢN TRỊ CÔNG"], ["ĐƠN VỊ: " + p.donVi.toUpperCase()], [], ["THỐNG KÊ GIỜ GIẢNG"], ["(từ ngày " + fmt(from) + " đến ngày " + fmt(to) + ")"], [],
      ["Số TT", "Họ và tên", "Chức vụ", "Chức danh", "Giờ trực tiếp đứng lớp", "", "", "Giờ quy đổi", "", "", "", "", "Tổng giờ thực hiện", "Giờ chuẩn theo chức danh", "Giờ được giảm trừ", "Giờ chuẩn sau khi được giảm trừ", "Ghi chú", "Còn lại năm sau", "Sĩ số", "", "Giờ chuẩn quy đổi (QĐ 3613, tham khảo)"],
      ["", "", "", "", "Lý thuyết", "Thực hành", "Tự học", "KTGK", "Học phần", "Thực tập, kiến tập", "Khóa luận, TPTN", "Thực hành, HDSG…", "", "", "", "", "", "", "", "", ""]];
    var sums = { dh: 0, ths: 0, ts: 0 }, total = 0;
    rows.forEach(function (r, i) {
      var lg = r.t.loaiGio || "lt";
      out.push([i === 0 ? 1 : "", i === 0 ? p.hoTen : "", i === 0 ? "Không" : "", i === 0 ? dm.chucDanh : "",
        lg === "lt" ? r.tiet : "", lg === "th" ? r.tiet : "", "", lg === "ktgk" ? r.tiet : "", r.t.hp, "", "", "", r.tiet,
        i === 0 ? dm.base.giang : "", i === 0 ? r2(dm.base.giang - dm.giang) : "", i === 0 ? dm.giang : "",
        "Lớp: " + (r.t.lop || "") + "\nThời gian từ " + fmt(r.a) + " đến " + fmt(r.b), r.con, r.t.siSo || "",
        [r.t.coSo, r.t.daTT ? "ĐN thanh toán" : ""].filter(Boolean).join(", "), r.gc]);
      sums[r.he] += r.tiet; total += r.tiet;
    });
    out.push(["", "Tổng cộng:", "", "", total + " giờ"]);
    out.push(["", "Ghi chú: - Đại học: " + sums.dh + " giờ", "Thạc sĩ: " + sums.ths + " giờ" + (sums.ts ? "; Tiến sĩ: " + sums.ts + " giờ" : "")]);
    out.push([], ["", "NGƯỜI LẬP BẢNG", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "THỦ TRƯỞNG ĐƠN VỊ"]);
    excel("mau-13-thong-ke-gio-giang-" + from + "_" + to, [{
      name: "Mẫu 13", rows: out, cols: [6, 20, 8, 16, 9, 9, 7, 7, 34, 9, 9, 9, 10, 10, 10, 10, 44, 9, 7, 16, 14],
      merges: [mg(6, 4, 6, 6), mg(6, 7, 6, 11)]
    }]);
  }

  /* ---------- Tab HỒ SƠ ---------- */
  function renderHoSo(body) {
    var p = profile(), ed = editor();
    var box = el("div", "kk-hoso");
    var f = function (label, name, val, opt) { var i = input("text", val || ""); i.name = name; i.disabled = !ed; return fld(label, i, opt); };
    box.appendChild(row(f("Họ và tên", "hoTen", p.hoTen), f("Đơn vị", "donVi", p.donVi)));
    var sC = select(Object.keys(CHUC_DANH).map(function (k) { return [k, CHUC_DANH[k].ten]; }), p.chucDanh); sC.name = "chucDanh"; sC.disabled = !ed;
    box.appendChild(row(f("Vị trí việc làm", "viTri", p.viTri), fld("Chức danh nghề nghiệp", sC)));
    var base = CHUC_DANH[p.chucDanh] || CHUC_DANH.gv;
    var nI = function (name, val, ph) { var i = input("number", isNum(val) ? val : "", { min: 0, step: "any", placeholder: String(ph) }); i.name = name; i.disabled = !ed; return i; };
    var r3 = el("div", "field-row kk-row3");
    r3.appendChild(fld("Định mức giảng dạy", nI("dm_giang", p.dm.giang, base.giang), "(giờ chuẩn)"));
    r3.appendChild(fld("Định mức NCKH", nI("dm_nckh", p.dm.nckh, base.nckh), "(ĐVSP)"));
    r3.appendChild(fld("Phục vụ cộng đồng", nI("dm_pvcd", p.dm.pvcd, base.pvcd), "(giờ)"));
    box.appendChild(r3);
    box.appendChild(note("Để trống định mức để dùng mức của chức danh theo Điều 16 QĐ 3613."));
    var gt = el("fieldset", "field mode-set kk-gt");
    gt.appendChild(el("legend", "", "Giảm trừ định mức (Điều 17)"));
    var list = el("div", "kk-gt-list");
    var addRow = function (g) {
      var r = el("div", "kk-gt-row");
      var mk = function (type, val, ph, cls) { var i = input(type, val == null ? "" : val, { placeholder: ph || "" }); i.className = cls || ""; i.disabled = !ed; return i; };
      r.appendChild(mk("text", g.ten, "Lý do (vd NCS, nuôi con nhỏ…)", "gt-ten"));
      r.appendChild(mk("month", g.tu, "", "gt-tu"));
      r.appendChild(mk("month", g.den, "", "gt-den"));
      r.appendChild(mk("number", g.giang, "% giảng", "gt-giang"));
      r.appendChild(mk("number", g.nckh, "% NCKH", "gt-nckh"));
      if (ed) r.appendChild(btn("×", "danger", function () { r.remove(); }));
      list.appendChild(r);
    };
    var hd = el("div", "kk-gt-row kk-gt-head");
    ["Lý do", "Từ tháng", "Đến tháng", "% giờ giảng", "% NCKH"].forEach(function (h) { hd.appendChild(el("span", "", h)); });
    gt.appendChild(hd);
    p.giamTru.forEach(addRow);
    gt.appendChild(list);
    if (ed) gt.appendChild(btn("+ Thêm giảm trừ", "", function () { addRow({}); }));
    box.appendChild(gt);
    box.appendChild(note("Tỷ lệ tính theo số tháng của khoảng giảm trừ nằm trong năm học. NCS hệ không tập trung có quyết định cử đi học: giảm 30% định mức giờ giảng, không giảm NCKH (Điều 17.1.c, 17.2)."));
    if (ed) {
      var err = el("p", "form-error");
      box.appendChild(err);
      box.appendChild(btn("Lưu hồ sơ", "primary", function () {
        var np = {};
        box.querySelectorAll("[name]").forEach(function (n) { if (n.name.indexOf("dm_") !== 0) np[n.name] = n.value.trim(); });
        np.dm = {};
        ["giang", "nckh", "pvcd"].forEach(function (k) { var v = box.querySelector("[name=dm_" + k + "]").value; if (v !== "") np.dm[k] = Number(v); });
        np.giamTru = [];
        var bad = "";
        list.querySelectorAll(".kk-gt-row").forEach(function (r) {
          var g = { ten: r.querySelector(".gt-ten").value.trim(), tu: r.querySelector(".gt-tu").value, den: r.querySelector(".gt-den").value, giang: num(r.querySelector(".gt-giang").value), nckh: num(r.querySelector(".gt-nckh").value) };
          if (!g.ten && !g.giang && !g.nckh) return;
          if (g.tu && g.den && g.den < g.tu) bad = "Tháng kết thúc giảm trừ phải sau tháng bắt đầu.";
          if (g.giang < 0 || g.giang > 100 || g.nckh < 0 || g.nckh > 100) bad = "Tỷ lệ giảm trừ từ 0 đến 100%.";
          np.giamTru.push(g);
        });
        if (bad) { err.textContent = bad; return; }
        A().commit(function (data) { data.profile = np; })
          .then(function () { toast("Đã lưu hồ sơ kê khai.", "ok"); render(); })
          .catch(function (x) { err.textContent = x.message || "Không lưu được."; });
      }));
    } else {
      box.appendChild(note("Bấm BIÊN TẬP và đăng nhập để sửa hồ sơ."));
    }
    body.appendChild(box);
    var y = namHocOf(todayISO()), dm = dinhMuc(y);
    body.appendChild(note(namHocRange(y).label + ": định mức áp dụng " + nf(dm.giang) + " giờ chuẩn giảng dạy, " + nf(dm.nckh) + " ĐVSP, " + nf(dm.pvcd) + " giờ phục vụ cộng đồng."));
  }

  /* ---------- Giao diện cho app.js ---------- */
  window.PNW_KK = {
    render: render,
    openTaskForm: openTaskForm,
    openTasks: function (selected) { return sortTasks(tasks().filter(function (t) { return !isDone(t) || t.id === selected; })); },
    groupName: function (t) { return (NHOM[t.nhom] || NHOM.khac).ten; },
    taskLabel: taskLabel,
    sessionPreset: function (id) {
      var t = taskById(id);
      if (!t) return null;
      var cat = (NHOM[t.nhom] || NHOM.khac).cat;
      if (t.loai === "coithi") cat = "invigilation";
      if (t.nhom === "giang") return { title: String(t.hp || "").toUpperCase(), category: cat, info: t.lop || "", location: t.phong || "", lessons: t.tietBuoi || "" };
      return { title: t.ten || "", category: cat };
    },
    // Dùng cho kiểm thử
    _test: { valueOf: valueOf, kpi: kpi, dinhMuc: dinhMuc, heSo: heSo, namTong: namTong, m13Rows: m13Rows, inKy: inKy, quarterRange: quarterRange }
  };
})();
