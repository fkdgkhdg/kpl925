/* ===== 断板反包：近几日断板的连板股 + 今日竞价，判断今天能不能接力反包 =====
   口径：断板＝前一天还在连板（≥2板）、当天没封住（收盘涨幅<9.7%）。
        只看主板、去 ST/退。断板后 1~3 个交易日内再次涨停算「已反包」。
   历史（主板 2024-03 起 6226 例）：断板后 3 日内再涨停 24.3%；
        断板前≥3板且断板日跌幅≥-5% 32.4%；≥4板且跌幅≥-5% 35.7%；
        断板日跌超 7% 只有 19.7%；收盘压在最低 21.6%；极度缩量(<0.7倍) 15~18%。
   所以「可接力」＝断板前≥3板 ＋ 断板日跌幅≥-5% ＋ 收盘不在最低 ＋ 筹码不是「险」
        ＋ 无出货嫌疑 ＋ 今日竞价 0~7% ＋ 还没封板。 */
(function(){
  function $(id){ return document.getElementById(id); }
  function pad2(n){ return (n < 10 ? "0" : "") + n; }
  function bj(){
    if (typeof ldrBjNow === "function") return ldrBjNow();
    var d = new Date(Date.now() + 8 * 3600 * 1000);
    return { y:d.getUTCFullYear(), mo:d.getUTCMonth()+1, d:d.getUTCDate(), h:d.getUTCHours(), mi:d.getUTCMinutes(), wd:d.getUTCDay() };
  }
  function todayIso(){ var n = bj(); return n.y + "-" + pad2(n.mo) + "-" + pad2(n.d); }
  function todayKey(){ var n = bj(); return "" + n.y + pad2(n.mo) + pad2(n.d); }
  function hhmmss(){ var n = bj(); return pad2(n.h) + ":" + pad2(n.mi) + ":" + pad2(n.s); }
  function hm(){ var n = bj(); return n.h * 100 + n.mi; }
  function num(v){ v = +v; return (v === v && isFinite(v)) ? v : null; }
  function qNum(q, a, b){ if (!q) return null; var v = num(q[a]); if (v === null && b) v = num(q[b]); return v; }
  function qPrice(q){ return qNum(q, "f2", "price"); }
  function qChg(q){ return qNum(q, "f3", "chg"); }
  function qPre(q){ return qNum(q, "f18", "pre"); }
  function qOpen(q){ return qNum(q, "f17", "open"); }
  function qHigh(q){ return qNum(q, "f15", "high"); }
  function qLow(q){ return qNum(q, "f16", "low"); }
  function qVol(q){ return qNum(q, "f5", "vol"); }
  function aucOf(q){
    var p = qPre(q), o = qOpen(q);
    if (!(p > 0) || !(o > 0)) return null;
    var r = (o / p - 1) * 100;
    return isFinite(r) ? r : null;
  }
  var CSS = ""
    + "#bkTbl{width:100%;border-collapse:collapse;font-size:12.5px}"
    + "#bkTbl th{position:sticky;top:0;z-index:2;background:var(--panel);text-align:left;font-weight:600;color:var(--muted);border-bottom:1px solid var(--border);white-space:nowrap;padding:6px 7px}"
    + "#bkTbl td{border-bottom:1px solid rgba(0,0,0,.06);vertical-align:middle;padding:6px 7px;white-space:nowrap}"
    + "#bkTbl tr:hover td{background:rgba(31,56,100,.045)}"
    + ".bkNm{font-weight:700;color:var(--fg);cursor:pointer;text-decoration:none}"
    + ".bkNm:hover{color:#c02c2c;text-decoration:underline}"
    + ".bkSub{display:block;font-size:10.5px;color:#9aa3b2;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400}"
    + ".bkB{font-weight:700;color:#1f3864}"
    + ".bkSc{font-weight:700;font-variant-numeric:tabular-nums;color:#1f3864}"
    + ".entSt.done{background:#8b1e1e;color:#fff}"
    + ".entSt.prov{background:#7c3aed;color:#fff}"
    + "@media (max-width:760px){"
    + "#bkWrap{align-items:stretch;justify-content:stretch}"
    + "#bkBox{width:100vw!important;max-width:100vw;height:100vh!important;height:100dvh!important;max-height:100dvh;border:0;border-radius:0}"
    + "#bkBar{flex-wrap:wrap;gap:6px;padding:6px 8px 8px}"
    + "#bkBar button{flex:0 0 auto;min-height:32px;padding:6px 9px;font-size:12.5px}"
    + "#bkMeta{flex:1 1 100%;order:9;white-space:normal;font-size:11.5px}"
    + "#bkDateWrap{display:flex;align-items:center;gap:4px;flex:0 0 auto}#bkDate{border:1px solid var(--border);border-radius:5px;background:var(--panel);color:var(--fg);font-size:12px;padding:3px 4px;max-width:130px}#bkAsofBadge{font-size:11.5px;color:#c02c2c;white-space:nowrap}#bkBody{padding:8px}"
    + "}";
  var BOX = '<div id="bkBox" style="width:min(1180px,96vw);height:84vh;background:var(--panel);border:1px solid var(--border);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.32);display:flex;flex-direction:column;overflow:hidden">'
    + '<div id="bkBar" style="padding:8px 10px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:6px;background:var(--chip)">'
    + '<b style="font-size:13px">断板反包 · 断板后 1~3 日</b>'
    + '<span id="bkMeta" style="font-size:12px;color:var(--muted);white-space:nowrap"></span>'
    + '<span style="flex:1"></span>'
    + '<span id=bkDateWrap><button id=bkPrev title=前一交易日>◀</button><input type=date id=bkDate><button id=bkNext title=后一交易日>▶</button><button id=bkLive title=回到最新实时>实时</button><span id=bkAsofBadge></span></span><button id="bkF_ready" class="active" title="断板前≥3板 + 断板日跌幅≥-5% + 收盘不在最低 + 筹码不是险 + 无出货嫌疑 + 今日竞价 0~7%">可接力</button>'
    + '<button id="bkF_done" title="断板后 1~3 个交易日内已经再次涨停">已反包</button>'
    + '<button id="bkF_prov" title="今天正在断板的（昨天还是≥2板，今天没封）——明天才是观察对象">今日断板</button>'
    + '<button id="bkF_weak" title="断板后走弱、没有反包">走弱</button>'
    + '<button id="bkF_all" title="全部断板股">全部</button>'
    + '<button id="bkReload" title="立刻重取行情（面板打开时每 60 秒自动刷一次）">刷新</button>'
    + '<button id="bkBig" title="放大 / 还原">放大</button>'
    + '<button id="bkClose">关闭</button>'
    + '</div>'
    + '<div id="bkBody" style="flex:1;overflow:auto;padding:8px 10px"><div class="empty" style="padding:12px">点「断板反包 ▸」加载…</div></div>'
    + '</div>';
  var ST = {
    ready:{ t:"可接力", c:"ready" },
    done:{ t:"已反包", c:"done" },
    up:{ t:"走强", c:"dip" },
    hold:{ t:"等次日", c:"wait" },
    pend:{ t:"待竞价", c:"watch" },
    wait:{ t:"待行情", c:"wait" },
    weak:{ t:"走弱", c:"watch" },
    dead:{ t:"未反包", c:"miss" },
    prov:{ t:"今日断板", c:"prov" }
  };
  var ROWS = [], DAYS = [], TODAY = "", TODAYIDX = 0, LIVEDAY = false;
  var FILTER = "ready", TIMER = 0, LOADING = false, SRC = "", TS = 0, BIG = false, DATAOK = false, ASOF = "";
  var WIN = 3;

  function aucOn(){
    var n = bj();
    if (n.wd === 0 || n.wd === 6) return false;
    return hm() >= 925;
  }
  function mkRow(e, days){
    var i = days.indexOf(e.d); if (i < 0) return null;
    var age = days.length - 1 - i; if (age < 0) return null;
    return { code:e.c, name:e.n, d:e.d, ds:e.d.replace(/-/g,""), L:e.L, pct:e.pct, vr:e.vr, clpos:e.clpos,
      ma5d:e.ma5d, cap:e.cap, to:e.to, hit:e.hit, r1:e.r1, r2:e.r2, r3:e.r3, age:age, prov:false,
      tier:"", miss:true, ben:null, od:null, osc:null, hot:false, auc:null, chg:null, price:null };
  }
  function chipDeep(code, refDay, board){
    var ci = (typeof ldrChipInfo === "function") ? ldrChipInfo(code, refDay, board) : null;
    if (ci) return ci;
    if (typeof CHIPTAG === "undefined" || !CHIPTAG) return null;
    var ks = (typeof ldrDays === "function") ? ldrDays() : [];
    var i = ks.indexOf(refDay); if (i < 0) return null;
    var lo = Math.max(0, i - (Math.max(1, +board || 1) + 1));
    for (var j = i; j >= lo; j--){
      var d = String(ks[j]);
      var iso = d.slice(0,4) + "-" + d.slice(4,6) + "-" + d.slice(6,8);
      var v = CHIPTAG[String(code) + "|" + iso];
      if (v) return { v:v, d0:d };
    }
    return null;
  }
  function attachChip(r, refDay){
    refDay = String(refDay || "").replace(/-/g, "");
    var ci = chipDeep(r.code, refDay, r.L);
    if (ci){ r.tier = (typeof ldrChipTier === "function") ? ldrChipTier(ci.v) : ""; r.miss = !r.tier && !ci.v; r.ben = num(ci.v[4]); r.od = num(ci.v[3]); }
    var oi = (typeof ldrOutInfo === "function") ? ldrOutInfo(r.code, refDay) : null;
    if (oi){ r.osc = num(oi.v[3]); r.hot = (r.osc !== null && r.osc >= 2.5038); }
  }
  function provRows(baseCodes){
    var out = [], n = bj();
    if (!LIVEDAY || hm() < 935) return out;
    if (typeof ldrAgg !== "function") return out;
    var B0 = window.BKD || {};
    var last = B0.end ? String(B0.end).replace(/-/g, "") : "";
    if (!last) return out;
    var A = null; try { A = ldrAgg(last); } catch(e){ A = null; }
    if (!A || !A.rows) return out;
    var B = window.BKD || {};
    A.rows.forEach(function(x){
      var code = String(x.c || "");
      if (!/^(60|00)/.test(code)) return;
      var board = Math.max(1, +x.b || 1);
      if (board < 2) return;
      var nm = String(x.n || "");
      if (/ST|退/.test(nm)) return;
      out.push({ code:code, name:nm, d:todayIso(), ds:todayKey(), L:board, age:0, prov:true,
        pct:null, vr:null, clpos:null, ma5d:null, cap:0, to:null, hit:0, r1:null, r2:null, r3:null,
        tier:"", miss:true, ben:null, od:null, osc:null, hot:false, auc:null, chg:null, price:null,
        ref:last, pv:(B.v && B.v[code]) ? B.v[code] : null });
    });
    return out;
  }
  function applyQuotes(rows, q){
    if (!q) return;
    rows.forEach(function(r){
      var x = q[r.code]; if (!x) return;
      r.price = qPrice(x); r.chg = qChg(x); r.auc = aucOf(x);
      var v = qVol(x), hi = qHigh(x), lo = qLow(x);
      if (r.prov){
        r.pct = r.chg;
        if (hi > 0 && lo > 0 && hi > lo) r.clpos = (r.price - lo) / (hi - lo);
        if (r.pv > 0 && v > 0) r.vr = v / r.pv;
      }
    });
  }
  function condOf(r){
    return (r.L >= 3) && (r.pct !== null && r.pct >= -5) && (r.clpos !== null && r.clpos >= 0.3);
  }
  function classify(r, on){
    if (r.prov) return "prov";
    if (r.hit && r.age >= r.hit) return "done";
    if (r.chg !== null && r.chg >= 9.5) return "done";
    if (r.age <= 0) return "hold";
    var ok = condOf(r) && r.tier !== "R" && !r.hot && !r.miss;
    var aucOk = (r.auc === null) ? true : (r.auc >= 0 && r.auc <= 7);
    if (ok && aucOk && r.age >= 1 && r.age <= 3 && (r.chg === null || r.chg < 9.5)) return (r.auc === null && !ASOF) ? "pend" : "ready";
    if (r.chg === null) return "wait";
    if (r.chg >= 5) return "up";
    if (r.chg >= 0) return "hold";
    if (r.age >= WIN && !r.hit) return "dead";
    return "weak";
  }
  function scoreOf(r){
    var s = 0;
    s += Math.min(24, (r.L - 2) * 6);
    if (condOf(r)) s += 12;
    if (r.pct !== null){ if (r.pct >= 0) s += 4; else if (r.pct >= -5) s += 2; else if (r.pct < -7) s -= 8; }
    if (r.clpos !== null){ if (r.clpos >= 0.4) s += 6; else if (r.clpos >= 0.2) s += 2; else s -= 6; }
    if (r.tier === "G") s += 14; else if (r.tier === "R") s -= 14; else s += 2;
    if (r.hot) s -= 10;
    if (r.auc !== null){ if (r.auc >= 0 && r.auc <= 7) s += 9; else if (r.auc >= -2 && r.auc < 0) s += 3; else if (r.auc < -2) s -= 10; else s -= 4; }
    if (r.chg !== null){ if (r.chg >= 9.5) s += 2; else if (r.chg >= 5) s += 5; else if (r.chg >= 0) s += 2; else s -= 2; }
    return Math.round(s);
  }
  function pctHtml(v){ if (v === null) return "—"; var c = v > 0 ? "#c02c2c" : (v < 0 ? "#12805c" : "#667"); return '<b style="color:' + c + '">' + (v > 0 ? "+" : "") + v.toFixed(2) + '%</b>'; }
  function chipHtml(r){
    if (r.miss) return '<em class="entSt miss">待生成</em>';
    if (r.tier === "G") return '<em class="entSt ready" title="上方零套牢盘，或头顶 5~15% 才有峰，且获利盘＜70%">良</em>';
    if (r.tier === "R") return '<em class="entSt risk" title="获利盘≥70%，头顶 5% 内就压着峰、或峰远在 15% 外">险</em>';
    return '<em class="entSt watch">中</em>';
  }
  function render(){
    var body = $("bkBody"); if (!body) return;
    var on = aucOn();
    var cnt = { ready:0, done:0, prov:0, weak:0, up:0, hold:0, wait:0, dead:0 };
    ROWS.forEach(function(r){ r.st = classify(r, on); r.sc = scoreOf(r); cnt[r.st] = (cnt[r.st] || 0) + 1; });
    var meta = $("bkMeta");
    if (meta){
      meta.innerHTML = '<b style="color:' + (on ? "#c02c2c" : "#667") + '">' + (on ? "● 实时 " : "○ 收盘 ") + hhmmss() + '</b>'
        + ' · 截至 ' + (window.BKD ? esc(ASOF || window.BKD.end) : "—") + ' · 断板 ' + ROWS.filter(function(r){ return !r.prov; }).length + ' 例'
        + ' · <b style="color:#12805c">可接力 ' + cnt.ready + '</b>' + (cnt.prov ? ' · 今日断板 ' + cnt.prov : '') + ' · 已反包 ' + cnt.done + ' · 走弱 ' + cnt.weak
        + (SRC ? ' · ' + esc(SRC) : '');
    }
    var list = ROWS.filter(function(r){
      if (FILTER === "all") return true;
      if (FILTER === "ready") return r.st === "ready" || r.st === "pend";
      if (FILTER === "done") return r.st === "done";
      if (FILTER === "prov") return r.st === "prov";
      if (FILTER === "weak") return r.st === "weak" || r.st === "dead";
      return true;
    });
    list.sort(function(a, b){ return b.sc - a.sc || b.L - a.L || (a.age - b.age); });
    var h = '<div class="tablewrap"><table id="bkTbl"><thead><tr>'
      + '<th>状态</th><th>股票</th><th>板</th><th>断板日</th>'
      + '<th title="断板那天收盘涨幅">断板日涨跌</th>'
      + '<th title="断板日成交量 ÷ 前一交易日">量比</th>'
      + '<th title="收盘在当天振幅里的位置，0＝收在最低，1＝收在最高">收盘</th>'
      + '<th title="这一波首板收盘的筹码峰">筹码</th><th>获利盘</th><th>上方峰</th>'
      + '<th title="今开 ÷ 昨收 − 1；9:25 后才有值">竞价</th><th>现涨幅</th><th title="板位＋断板日形态＋筹码＋竞价">评分</th><th></th></tr></thead><tbody>';
    if (!list.length){
      var tips = { ready:"这几天没有符合「可接力」的断板股（要断板前≥3板、断板日没跌破 -5%、收盘不在最低、筹码不是险、竞价 0~7%）", done:"窗口内还没有已反包的", prov:"现在没有正在断板的连板股", weak:"没有走弱的", all:"没有断板数据" };
      h += '<tr><td colspan="14" class="empty" style="padding:14px">' + (tips[FILTER] || "没有候选") + '，点「全部」看完整名单。</td></tr>';
    }
    list.forEach(function(r){
      var st = ST[r.st] || ST.hold; if (r.hist && r.st === "prov") st = { t:"当日断板", c:"prov" };
      h += '<tr>'
        + '<td><em class="entSt ' + st.c + '">' + st.t + '</em></td>'
        + '<td><a class="bkNm" data-bk="' + r.code + '" data-kn="' + esc(r.name) + '" title="点开看 K线">' + esc(r.name) + '</a><span class="bkSub">' + esc(r.code) + (r.age ? ' · 断板后第' + r.age + '天' : '') + '</span></td>'
        + '<td class="bkB">' + r.L + '</td>'
        + '<td style="font-size:11.5px;color:#667">' + esc(r.d.slice(5)) + '</td>'
        + '<td>' + pctHtml(r.pct) + '</td>'
        + '<td>' + (r.vr === null ? "—" : r.vr.toFixed(2)) + '</td>'
        + '<td>' + (r.clpos === null ? "—" : r.clpos.toFixed(2)) + '</td>'
        + '<td>' + chipHtml(r) + '</td>'
        + '<td>' + (r.ben === null ? "—" : r.ben.toFixed(1) + "%") + '</td>'
        + '<td>' + (r.od === null ? "—" : (r.od < 0 ? "无峰" : "+" + r.od.toFixed(1) + "%")) + '</td>'
        + '<td>' + ((on && r.auc !== null) ? pctHtml(r.auc) : "—") + '</td>'
        + '<td>' + pctHtml(r.chg) + '</td>'
        + '<td class="bkSc">' + r.sc + '</td>'
        + '<td><button class="klbtn" data-bk="' + r.code + '" data-kn="' + esc(r.name) + '" data-bd="' + esc(r.d) + '">K线</button></td>'
        + '</tr>';
    });
    h += '</tbody></table></div>';
    h += '<p class="note fineprint" style="margin:8px 0 0;font-size:11.5px;color:#8a929e">'
      + '口径：断板＝前一天还在连板（≥2板）、当天没封住。这里按「观察日」列出断板后 3 个交易日内的断板股，断板后 1~3 日内再涨停算已反包。'
      + '<br>历史（主板，6226 例）：断板后 3 日内再涨停 <b>24.3%</b>；断板前≥3板且断板日跌幅≥-5% → <b>32.4%</b>；≥4板且跌幅≥-5% → <b>35.7%</b>。断板日跌超7% 只有 19.7%；收盘压在最低 21.6%；极度缩量（&lt;0.7 倍）反而只有 15~18%。'
      + '<br>「可接力」＝上面形态 ＋ 筹码不是「险」 ＋ 无出货嫌疑 ＋ 今日竞价 0~7% ＋ 还没封板。断板当天不进场，第二天看竞价。'
      + (on ? '' : '<br>现在不是竞价时段：竞价列留空，状态只按断板形态＋筹码给。')
      + '</p>';
    body.innerHTML = h; bkNote();
  }
  var DATADAY = "", DATAQ = null;
  function dataReady(){ return !!(window.BKD && window.BKD.rows && window.BKD.days); }
  function ensureData(cb){
    if (dataReady()){ DATAOK = true; DATADAY = todayKey(); return cb(true); }
    if (DATAQ){ DATAQ.push(cb); return; }
    DATAQ = [cb]; var fin = false;
    var done = function(){
      if (fin) return; fin = true;
      var q = DATAQ || []; DATAQ = null;
      var ok = dataReady(); DATAOK = ok; if (ok) DATADAY = todayKey();
      q.forEach(function(f){ try { f(ok); } catch(e){} });
    };
    var sc = document.createElement("script");
    sc.src = "bkdata.js?v=" + todayKey();
    sc.async = true;
    sc.onload = done; sc.onerror = done;
    document.head.appendChild(sc);
    setTimeout(done, 8000);
  }
  function refresh(){
    if (LOADING) return;
    var body = $("bkBody"); if (!body) return;
    LOADING = true;
    var meta = $("bkMeta"); if (meta && !ROWS.length) meta.textContent = "加载断板数据…";
    ensureData(function(ok){
      if (!ok){
        body.innerHTML = '<div class="empty" style="padding:12px">断板数据没加载成功（bkdata.js），点「刷新」再试</div>';
        LOADING = false; return;
      }
      try {
      var B = window.BKD, days = B.days.slice(), ti = todayIso(), n = bj();
      LIVEDAY = (ti > B.end && n.wd !== 0 && n.wd !== 6);
      if (LIVEDAY && days.indexOf(ti) < 0) days.push(ti);
      TODAY = days[days.length - 1]; TODAYIDX = days.length - 1;
      syncDateInput(); if (bkHist()) return; var base = [];
      B.rows.forEach(function(e){ var r = mkRow(e, days); if (r && r.age <= 3) base.push(r); });
      var prov = provRows();
      var pset = {}; prov.forEach(function(r){ pset[r.code] = 1; });
      base = base.filter(function(r){ return !pset[r.code]; });
      var all = base.concat(prov);
      var need = {};
      all.forEach(function(r){ need[r.code] = 1; });
      Object.keys(need).forEach(function(c){ need[c] = 1; });
      var go = function(res){
        var q = (res && res.m) ? res.m : null;
        SRC = (res && res.src) ? res.src : "";
        applyQuotes(all, q);
        var done = function(){
          var rows = [];
          all.forEach(function(r){
            var refDay = r.prov ? r.ref : r.ds;
            attachChip(r, refDay);
            if (r.prov && (r.chg === null || r.chg >= 9.5)) return;
            rows.push(r);
          });
          ROWS = rows; TS = Date.now(); LOADING = false; render();
        };
        if (typeof ldrChipEnsure === "function") ldrChipEnsure(done); else done();
      };
      var codes = Object.keys(need);
      if (codes.length && typeof fetchQuotes === "function") fetchQuotes(codes, true).then(go).catch(function(){ go(null); });
      else go(null);
      } catch(err){ LOADING = false; body.innerHTML = '<div class="empty" style="padding:12px">断板面板出错：' + String((err && err.message) || err) + '</div>'; }
    });
  }
  function stopTimer(){ if (TIMER){ clearInterval(TIMER); TIMER = 0; } }
  function startTimer(){
    stopTimer();
    TIMER = setInterval(function(){
      var w = $("bkWrap");
      if (!w || w.style.display === "none"){ stopTimer(); return; }
      if (document.hidden) return;
      var n = bj(); if (n.wd === 0 || n.wd === 6) return;
      if (hm() < 915 || hm() > 1505) return;
      refresh();
    }, 60000);
  }
  function open(){ var w = $("bkWrap"); if (!w) return; w.style.display = "flex"; syncDateInput(); refresh(); startTimer(); }
  function close(){ var w = $("bkWrap"); if (w) w.style.display = "none"; stopTimer(); }
  function setFilter(f){
    FILTER = f;
    ["ready","done","prov","weak","all"].forEach(function(k){ var b = $("bkF_" + k); if (b) b.classList.toggle("active", k === f); });
    render();
  }
  function boot(){
    var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    var eb = $("ldrBtn") || $("entryBtn");
    if (eb && !$("bkBtn")){
      var b = document.createElement("button");
      b.id = "bkBtn"; b.textContent = "断板反包 ▸";
      b.title = "最近几天断板的连板股：断板前板数、断板日形态、筹码峰、今日竞价，判断今天能不能接力反包；点开可实时刷新";
      eb.parentNode.insertBefore(b, eb.nextSibling);
    }
    if (!$("bkWrap")){
      var d = document.createElement("div");
      d.id = "bkWrap";
      d.setAttribute("style", "position:fixed;inset:0;z-index:119;background:rgba(0,0,0,.42);display:none;align-items:center;justify-content:center");
      d.innerHTML = BOX;
      document.body.appendChild(d);
    }
    var body = $("bkBody");
    if (body) body.addEventListener("click", function(e){
      var t = e.target; if (!t) return;
      var code = t.getAttribute ? (t.getAttribute("data-bk") || "") : "";
      if (code){
        var nm = t.getAttribute("data-kn") || "", bd = t.getAttribute("data-bd") || "";
        if (typeof klOpen === "function") klOpen(code, nm, bd);
        e.preventDefault(); return;
      }
    });
    document.addEventListener("click", function(e){
      var t = e.target; if (!t || !t.id) return;
      if (t.id === "bkBtn"){ open(); e.preventDefault(); return; }
      if (t.id === "bkClose"){ close(); e.preventDefault(); return; }
      if (t.id === "bkReload"){ refresh(); e.preventDefault(); return; }
      if (t.id === "bkBig"){ var bx = $("bkBox"); if (bx){ BIG = !BIG; bx.style.width = BIG ? "99vw" : "min(1180px,96vw)"; bx.style.height = BIG ? "98vh" : "84vh"; } e.preventDefault(); return; }
      if (t.id === "bkF_ready"){ setFilter("ready"); e.preventDefault(); return; }
      if (t.id === "bkF_done"){ setFilter("done"); e.preventDefault(); return; }
      if (t.id === "bkF_prov"){ setFilter("prov"); e.preventDefault(); return; }
      if (t.id === "bkF_weak"){ setFilter("weak"); e.preventDefault(); return; }
      if (t.id === "bkF_all"){ setFilter("all"); e.preventDefault(); return; }
      if (t.id === "bkWrap"){ close(); }
    });
    document.addEventListener("keydown", function(e){ if (e.key === "Escape") close(); });
    window.__bkOpen = open;
    window.__bkRefresh = refresh;
  }
    function histRows(B, day){
    var days = B.days || [], j = days.indexOf(day); if (j < 0) return [];
    var out = [];
    (B.rows || []).forEach(function(e){
      var i = days.indexOf(e.d); if (i < 0) return;
      var age = j - i; if (age < 0 || age > WIN) return;
      var r = mkRow(e, days); if (!r) return;
      r.age = age; r.hist = true; r.asof = day; r.prov = (age === 0);
      var rr = [e.r1, e.r2, e.r3];
      r.chg = age === 0 ? num(e.pct) : num(rr[age - 1]);
      out.push(r);
    });
    return out;
  }
  function bkHist(){
    if (!ASOF) return false;
    var B = window.BKD; if (!B || !B.rows) return false;
    if ((B.days || []).indexOf(ASOF) < 0){ ASOF = ""; return false; }
    var hall = histRows(B, ASOF);
    var hgo = function(){
      hall.forEach(function(r){ attachChip(r, r.ds); });
      ROWS = hall; SRC = ""; TS = Date.now(); LOADING = false; render();
    };
    if (typeof ldrChipEnsure === "function") ldrChipEnsure(hgo); else hgo();
    return true;
  }
  function bkNote(){
    if (!ASOF) return;
    var body = $("bkBody"); if (!body) return;
    var d = document.createElement("div");
    d.style.cssText = "margin:8px 0 0;font-size:11.5px;color:#8a929e";
    d.textContent = "回看 " + ASOF + " 收盘：竞价列不适用，「可接力」只按形态＋筹码筛；点「实时」回到最新。";
    body.appendChild(d);
  }
  function syncDateInput(){
    var di = $("bkDate"); if (!di) return;
    var B = window.BKD; if (!B || !B.days || !B.days.length) return;
    di.min = B.days[0]; di.max = B.days[B.days.length - 1];
    di.value = ASOF || B.days[B.days.length - 1];
    var lb = $("bkLive"); if (lb) lb.classList.toggle("active", !ASOF);
    var bd = $("bkAsofBadge");
    if (bd) bd.textContent = ASOF ? ("回看 " + ASOF.slice(5)) : "";
  }
  function setAsof(day){
    ASOF = String(day || "");
    syncDateInput();
    if (ASOF) stopTimer(); else startTimer();
    refresh();
  }
  function stepDay(k){
    var B = window.BKD; if (!B || !B.days || !B.days.length) return;
    var ds = B.days, cur = ASOF || ds[ds.length - 1], i = ds.indexOf(cur);
    if (i < 0) i = ds.length - 1;
    i = Math.max(0, Math.min(ds.length - 1, i + k));
    setAsof(ds[i]);
  }
  document.addEventListener("click", function(e){
    var t = e.target; if (!t || !t.id) return;
    if (t.id === "bkPrev"){ stepDay(-1); e.preventDefault(); return; }
    if (t.id === "bkNext"){ stepDay(1); e.preventDefault(); return; }
    if (t.id === "bkLive"){ setAsof(""); e.preventDefault(); return; }
  });
  document.addEventListener("change", function(e){
    if (e.target && e.target.id === "bkDate") setAsof(e.target.value);
  });
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
