// 仕切書の計算・表示・QR用の変換。入力画面(index.html)とお客さん用画面(v.html)で共用する。
(function (g) {
  "use strict";
  var TAX_RATE = 10; // %

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(v) {
    var n = parseFloat(String(v == null ? "" : v).replace(/[,，]/g, ""));
    return isFinite(n) ? n : 0;
  }
  function yen(n) { return (n < 0 ? "▲" : "") + "¥" + Math.abs(n).toLocaleString("ja-JP") + "-"; }

  // 1行の金額。キロ買いで小数が出たら1円未満は切り捨て（要確認事項）
  function lineAmount(l) {
    if (l.kind === "deduct") return -Math.floor(Math.abs(num(l.price)));
    var v = Math.round(num(l.qty) * num(l.price) * 100) / 100;
    return Math.floor(v);
  }

  // 合計の計算。税抜: 10%を足して切り捨て。税込: 内税として10/110を表示
  function totals(rec) {
    var sum = 0;
    (rec.lines || []).forEach(function (l) { sum += lineAmount(l); });
    var taxAmount, subtotal, total;
    if (rec.tax === "抜") {
      subtotal = sum;
      taxAmount = Math.floor(sum * TAX_RATE / 100);
      total = subtotal + taxAmount;
    } else {
      total = sum;
      taxAmount = Math.floor(sum * TAX_RATE / (100 + TAX_RATE));
      subtotal = total - taxAmount;
    }
    return { subtotal: subtotal, taxAmount: taxAmount, total: total };
  }

  function fmtDate(ymd) { // "2026-12-02" -> "2026年12月2日"。数字の形でなければ、そのまま無害化して出す
    var t = String(ymd == null ? "" : ymd);
    if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(t)) return esc(t);
    var p = t.split("-");
    return Number(p[0]) + "年" + Number(p[1]) + "月" + Number(p[2]) + "日";
  }
  function md(ymd) {
    var p = String(ymd || "").split("-");
    return p.length === 3 ? Number(p[1]) + "/" + Number(p[2]) : "";
  }

  // 受領サインをいただいた日時（会社のスマホの時刻）
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }
  function ts12(iso) { var d = iso ? new Date(iso) : null; if (!d || isNaN(d)) return ""; return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + pad2(d.getHours()) + pad2(d.getMinutes()); }
  function signedLabel(rec) {
    var t = rec.signedTs || ts12(rec.signedAt);
    if (!/^\d{12}$/.test(t)) return "";
    return Number(t.slice(0, 4)) + "年" + Number(t.slice(4, 6)) + "月" + Number(t.slice(6, 8)) + "日" + Number(t.slice(8, 10)) + "時" + Number(t.slice(10, 12)) + "分";
  }
  function sigBlock(rec) {
    if (!rec.sig && !rec.signed) return "";
    var lab = signedLabel(rec), who = rec.staff && rec.staff.name;
    var txt = lab ? lab + "に、" + (who ? "担当の" + who + "が" : "") + "受領サインをいただきました。" : "済み";
    return '<div class="slip-sig"><div class="sg-h">受領サイン</div>' + (rec.sig ? '<img alt="受領サイン" src="' + esc(rec.sig) + '">' : "") + '<div class="sg-t">' + esc(txt) + "</div></div>";
  }

  // ---- 紙の仕切書と同じ様式で表示する（青い罫線・12行・金額の桁の枠）。幅は560pxで作り、画面に合わせて縮める ----
  function reiwa(ymd) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(ymd == null ? "" : ymd)); if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var chk = new Date(y, mo - 1, d); if (chk.getMonth() !== mo - 1 || chk.getDate() !== d) return null; // 2月30日などは無効
    if (y > 2019 || (y === 2019 && (mo > 5 || (mo === 5 && d >= 1)))) return { era: "令和", n: y - 2018, m: mo, d: d };
    if (y > 1989 || (y === 1989 && (mo > 1 || d >= 8))) return { era: "平成", n: y - 1988, m: mo, d: d };
    if (y >= 1927) return { era: "昭和", n: y - 1925, m: mo, d: d };
    return { era: "西暦", n: y, m: mo, d: d };
  }
  // 金額の枠：紙と同じく9つ。左から8つが桁（千万〜一の位）、いちばん右の広い枠は空。太い線は、左から2・5・8番目の枠の右
  function digitCells(n) {
    var i, tk = function (k) { return k === 1 || k === 4 || k === 7 ? " tk" : ""; };
    var t = String(Math.abs(Math.floor(n))), neg = n < 0;
    if (!n || n !== n) { var blank = ""; for (i = 0; i < 8; i++) blank += '<td class="g' + tk(i) + '"></td>'; return blank + '<td class="g gl"></td>'; }
    if (t.length >= 8) // 枠に入らない大きさ・¥の入る余りがない大きさ：枠を使わず、数字をそのまま出す
      return '<td class="g gx' + (neg ? " neg" : "") + '" colspan="9">' + (neg ? "▲" : "¥") + esc(Math.abs(n).toLocaleString("ja-JP")) + "</td>";
    var cells = []; for (i = 0; i < 8 - t.length; i++) cells.push("");
    t.split("").forEach(function (c) { cells.push(c); });
    if (neg) cells[8 - t.length - 1] = "▲"; else cells[8 - t.length - 1] = "¥"; // 紙の手書きと同じく、数字の直前の枠に記号を入れる
    return cells.map(function (c, k) { return '<td class="g' + tk(k) + (c === "▲" ? " neg" : "") + '">' + c + ((k === 1 || k === 4) && /^\d$/.test(c) ? "," : "") + "</td>"; }).join("") + '<td class="g gl"></td>';
  }
  function renderSlip(rec) {
    var t = totals(rec), iss = rec.issuer || {}, lines = rec.lines || [], unit = rec.unit === "kg" ? "kg" : "個";
    var dt = reiwa(rec.date), n = Math.max(12, lines.length), rows = "";
    var lineSum = rec.tax === "抜" ? t.subtotal : t.total;
    for (var i = 0; i < n; i++) {
      var l = lines[i];
      if (!l) { rows += '<tr><td class="mo"></td><td class="da"></td><td class="nm"><i>' + (i + 1) + '</i></td><td class="q"></td><td class="pr"></td>' + digitCells(0) + '<td class="slip-note"></td></tr>'; continue; }
      var ded = l.kind === "deduct";
      rows += '<tr><td class="mo">' + (dt ? dt.m : "") + '</td><td class="da">' + (dt ? dt.d : "") + '</td><td class="nm' + (ded ? " ded" : "") + '"><i>' + (i + 1) + '</i><div class="tx">' + esc(l.name) + "</div></td>" +
        '<td class="q"><div class="tx">' + (ded ? "" : esc(num(l.qty).toLocaleString("ja-JP")) + unit) + '</div></td><td class="pr"><div class="tx">' + (ded ? "" : esc(num(l.price).toLocaleString("ja-JP"))) + "</div></td>" +
        digitCells(lineAmount(l)) + '<td class="slip-note"><div class="tx">' + esc(l.note) + "</div></td></tr>";
    }
    var circ = function (label, on) { return on ? '<span class="circ">' + label + "</span>" : label; };
    var l1 = (iss.postal ? "〒" + esc(iss.postal) + "　" : "") + esc(iss.addr || "");
    var l3 = "TEL " + esc(iss.tel || "") + (iss.mobile ? "　携帯 " + esc(iss.mobile) : "");
    var l4 = (iss.fax ? "FAX " + esc(iss.fax) + "　" : "") + esc(iss.reg || "");
    var dateHtml = dt ? esc(dt.era === "西暦" ? "" : dt.era) + " <b>" + dt.n + "</b> 年 <b>" + dt.m + "</b> 月 <b>" + dt.d + "</b> 日" : esc(rec.date || "");
    var cols = '<col class="c-mo"><col class="c-da"><col class="c-nm"><col class="c-q"><col class="c-pr">';
    for (var g = 0; g < 9; g++) cols += '<col class="c-g' + g + '">';
    var pay = (rec.payment === "振込" || rec.payment === "現金") ? '<span style="border:1.5px solid #1c3f94;color:#1c3f94;border-radius:3px;padding:0 6px;font-size:12px;line-height:1.6">' + rec.payment + "</span>" : "";
    return '<div class="slipwrap"><div class="paper">' +
      '<div class="pp-head"><div class="pp-tl"><span class="t1">仕 切 書</span><span class="t2">（古物商特例）</span></div>' +
      '<div class="pp-date">' + dateHtml + '</div>' +
      '<div class="pp-no"' + (pay ? ' style="height:auto;overflow:visible;flex-direction:column;align-items:flex-end;gap:3px"' : "") + '><span>No. <span class="slip-no">' + esc(rec.no) + "</span></span>" + pay + "</div></div>" +
      '<div class="pp-mid"><div class="pp-to"><span class="slip-client">' + esc(rec.clientShown || rec.client || "") + '</span><span class="sama">様</span></div>' +
      '<div class="pp-iss"><div class="i1">' + l1 + '</div><div class="i2">' + esc(iss.name || "") + '</div><div class="i3">' + l3 + '</div><div class="i4">' + l4 + "</div></div></div>" +
      '<div class="pp-lead"><span>下記のとおり</span><span>申し上げます</span></div>' +
      '<div class="pp-sum"><div class="pp-total"><span class="lb">税込合計金額</span><b class="slip-total-amt">' + yen(t.total) + "</b></div>" +
      '<div class="pp-rate"><span class="lb">税率</span><b>' + TAX_RATE + '</b><span class="pc">%</span></div>' +
      '<div class="pp-tax"><span class="lb">消費税額等</span><b>' + yen(t.taxAmount) + "</b></div></div>" +
      '<table class="pp-t"><colgroup>' + cols + '<col class="c-note"></colgroup>' +
      '<thead><tr><th>月</th><th>日</th><th>品　　名</th><th>数 量</th><th>単 価</th><th colspan="9">金 額（' + circ("税抜", rec.tax === "抜") + "・" + circ("税込", rec.tax !== "抜") + '）</th><th>摘 要</th></tr></thead>' +
      "<tbody>" + rows + "</tbody>" +
      '<tfoot><tr><td colspan="3" class="sumlb">合　計</td><td class="q"></td><td class="pr"></td>' + digitCells(lineSum) + '<td class="slip-note"></td></tr></tfoot></table>' +
      "</div></div>";
  }
  // 仕切書の枠の外に出す情報（紙には無い：受領サイン、訂正の表示、会社側だけの担当・区分・支払）
  function renderMeta(rec, company) {
    var h = "";
    if (rec.corrects) h += '<div class="meta-corr">この仕切書は、No. ' + esc(rec.corrects) + " の訂正版です。</div>";
    h += sigBlock(rec);
    if (company) h += '<div class="meta-co">会社の控え：担当 ' + esc(rec.staff && rec.staff.name || "") + "　区分 " + esc(rec.kubun || "区分なし") + "　支払 " + esc(rec.payment || "不明") + "</div>";
    return h;
  }
  // 枠に収まらない文字は、収まるまで字を小さくする（数量・品名・摘要・取引先名・発行者）
  function shrink(el) {
    el.style.fontSize = "";
    var fs = parseFloat(getComputedStyle(el).fontSize), tx = el.classList.contains("tx"), cl = el.classList.contains("slip-client");
    function over() { return el.scrollWidth > el.clientWidth + 0.5 || (tx && el.scrollHeight > 29.5) || (cl && el.scrollHeight > fs * 1.15 * 2 + 3); }
    var min = cl ? 12 : 8;
    while (over() && fs > min) { fs -= 0.5; el.style.fontSize = fs + "px"; }
    if (tx) el.style.maxHeight = el.scrollHeight > 29.5 ? "none" : ""; // それでも入らない時は、切らずに、その行の高さを増やす
  }
  // 画面の幅に合わせて、仕切書全体を縮める（紙と同じ形のまま）。data-zoom="1" の時は縮めず、横にずらして見る
  function fit(root) {
    (root || document).querySelectorAll(".slipwrap").forEach(function (w) {
      var p = w.querySelector(".paper"); if (!p) return;
      p.style.transform = "none"; w.style.height = "auto";
      p.querySelectorAll(".tx,.slip-client,.pp-iss div,.pp-total b,.pp-tax b").forEach(shrink);
      var zoom = w.getAttribute("data-zoom") === "1";
      var k = zoom ? 1 : Math.min(1, (w.clientWidth || 560) / 560);
      w.style.overflowX = zoom ? "auto" : "hidden";
      p.style.transformOrigin = "0 0"; p.style.transform = k < 1 ? "scale(" + k + ")" : "none"; w.style.height = Math.ceil(p.offsetHeight * k) + "px";
    });
  }

  // QR用：明細を短い文字列にする（URLの # 以降に入れる。サーバーには送られない）
  function b64urlFromStr(s) {
    var bytes = new TextEncoder().encode(s), bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function strFromB64url(b) {
    b = b.replace(/-/g, "+").replace(/_/g, "/");
    while (b.length % 4) b += "=";
    var bin = atob(b), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function encode(rec) {
    var iss = rec.issuer || {};
    var a = [1, rec.no, rec.date, rec.clientShown || rec.client, rec.staff ? rec.staff.name : "", rec.payment,
      rec.unit, rec.tax, [iss.name, iss.addr, iss.tel, iss.reg, iss.postal || "", iss.fax || "", iss.mobile || ""],
      (rec.lines || []).map(function (l) {
        return [l.kind === "deduct" ? 1 : 0, l.name, l.qty, l.price, l.note || ""];
      }), rec.sig || rec.signed ? 1 : 0, rec.corrects || "", ts12(rec.signedAt) || rec.signedTs || ""];
    return b64urlFromStr(JSON.stringify(a));
  }
  function decode(s) { // QRの中身。型を検査して、想定外のものは安全な値にする
    var a = JSON.parse(strFromB64url(s));
    if (!Array.isArray(a) || a[0] !== 1) throw new Error("形式が違います");
    function str(x, max) { return typeof x === "string" ? x.slice(0, max || 200) : (typeof x === "number" && isFinite(x) ? String(x) : ""); }
    function nm(x) { var n = Number(x); return isFinite(n) ? n : 0; }
    var iss = Array.isArray(a[8]) ? a[8] : [], ls = Array.isArray(a[9]) ? a[9].slice(0, 100) : [];
    var date = str(a[2], 20);
    return {
      no: str(a[1], 40), date: /^\d{4}-\d{1,2}-\d{1,2}$/.test(date) ? date : "", client: str(a[3], 120), staff: { name: str(a[4], 40) }, payment: str(a[5], 10),
      unit: a[6] === "kg" ? "kg" : "個", tax: a[7] === "抜" ? "抜" : "込",
      issuer: { name: str(iss[0], 120), addr: str(iss[1], 200), tel: str(iss[2], 40), reg: str(iss[3], 40), postal: str(iss[4], 20), fax: str(iss[5], 40), mobile: str(iss[6], 40) },
      lines: ls.map(function (l) {
        l = Array.isArray(l) ? l : [];
        return { kind: l[0] ? "deduct" : "item", name: str(l[1], 80), qty: nm(l[2]), price: nm(l[3]), note: str(l[4], 120) };
      }),
      signed: !!a[10], corrects: str(a[11], 60), signedTs: /^\d{12}$/.test(str(a[12], 20)) ? str(a[12], 20) : ""
    };
  }

  g.Slip = { esc: esc, num: num, yen: yen, lineAmount: lineAmount, totals: totals,
    renderSlip: renderSlip, renderMeta: renderMeta, fit: fit, encode: encode, decode: decode, TAX_RATE: TAX_RATE };
})(this);
