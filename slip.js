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
  function yen(n) { return (n < 0 ? "▲" : "") + "¥" + Math.abs(n).toLocaleString("ja-JP"); }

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

  // 紙の仕切書に近い書式で表示する
  function renderSlip(rec) {
    var t = totals(rec), iss = rec.issuer || {};
    var unit = rec.unit === "kg" ? "kg" : "個";
    var rows = (rec.lines || []).map(function (l) {
      var a = lineAmount(l);
      if (l.kind === "deduct") {
        return '<tr class="ded"><td>' + md(rec.date) + "</td><td class=\"w\">" + esc(l.name || "控除") +
          '</td><td></td><td></td><td class="r">' + yen(a) + '</td><td class="w">' + esc(l.note) + "</td></tr>";
      }
      return "<tr><td>" + md(rec.date) + '</td><td class="w">' + esc(l.name) + '</td><td class="r">' +
        esc(num(l.qty).toLocaleString("ja-JP")) + unit + '</td><td class="r">' +
        esc(num(l.price).toLocaleString("ja-JP")) + '</td><td class="r">' + yen(a) +
        '</td><td class="w">' + esc(l.note) + "</td></tr>";
    }).join("");
    return (
      '<div class="slip">' +
      '<div class="slip-h"><div><div class="slip-title">仕 切 書</div><div class="slip-sub">（古物商特例）</div></div>' +
      '<div class="slip-no">No. ' + esc(rec.no) + "<br>" + fmtDate(rec.date) + "</div></div>" +
      (rec.corrects ? '<div class="slip-corr">No. ' + esc(rec.corrects) + " の訂正版です</div>" : "") +
      '<div class="slip-to"><span class="slip-client">' + esc(rec.clientShown || rec.client || "（取引先未入力）") + "</span> 様</div>" +
      '<div class="slip-lead">下記のとおり申し上げます</div>' +
      '<div class="slip-total"><span>税込合計金額</span><b>' + yen(t.total) + "</b></div>" +
      '<div class="slip-iss">' + esc(iss.name) + "<br>" + esc(iss.addr) + "<br>TEL " + esc(iss.tel) +
      "<br>登録番号 " + esc(iss.reg) + "<br>担当 " + esc(rec.staff && rec.staff.name) + "</div>" +
      '<table class="slip-t"><thead><tr><th>月日</th><th>品名</th><th>数量</th><th>単価</th><th>金額（税' +
      (rec.tax === "抜" ? "抜" : "込") + "）</th><th>摘要</th></tr></thead><tbody>" + rows + "</tbody></table>" +
      '<table class="slip-sum">' +
      (rec.tax === "抜" ? "<tr><th>小計（税抜）</th><td>" + yen(t.subtotal) + "</td></tr>" : "") +
      "<tr><th>税率</th><td>" + TAX_RATE + "%</td></tr>" +
      "<tr><th>消費税額等" + (rec.tax === "抜" ? "" : "（内税）") + "</th><td>" + yen(t.taxAmount) + "</td></tr>" +
      '<tr class="big"><th>合計（税込）</th><td>' + yen(t.total) + "</td></tr>" +
      "<tr><th>お支払い</th><td>" + esc(rec.payment) + "</td></tr>" +
      "</table>" +
      sigBlock(rec) +
      "</div>"
    );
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
      rec.unit, rec.tax, [iss.name, iss.addr, iss.tel, iss.reg],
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
      issuer: { name: str(iss[0], 120), addr: str(iss[1], 200), tel: str(iss[2], 40), reg: str(iss[3], 40) },
      lines: ls.map(function (l) {
        l = Array.isArray(l) ? l : [];
        return { kind: l[0] ? "deduct" : "item", name: str(l[1], 80), qty: nm(l[2]), price: nm(l[3]), note: str(l[4], 120) };
      }),
      signed: !!a[10], corrects: str(a[11], 60), signedTs: /^\d{12}$/.test(str(a[12], 20)) ? str(a[12], 20) : ""
    };
  }

  g.Slip = { esc: esc, num: num, yen: yen, lineAmount: lineAmount, totals: totals,
    renderSlip: renderSlip, encode: encode, decode: decode, TAX_RATE: TAX_RATE };
})(this);
