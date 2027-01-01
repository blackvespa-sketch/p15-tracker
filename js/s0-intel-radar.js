/**
 * S-0 每日 3 分鐘全球鋼鐵情報雷達（三大固定籃子）
 * 版本：V6.60-A (?v=20270101-s0r1)
 * 原則：
 *  1. 唯讀 fetch ./data/muse_daily.json、./data/daily_news.json、./data/muse_indicators.json（cache: "no-store"）。
 *  2. 絕不修改任何 data/*.json；停用 daily_news.json 內過時 euTaricCat2，配額單一真相僅讀 muse_indicators.json。
 *  3. 嚴格分離 EU CBAM 與 UK CBAM；若提及韓國對中國鍍鋅/CIF $730/2027-01-11，註明「提案參考價，非最終核定價；2027/01/11 終判」。
 *  4. 響應式：桌機 3 欄、手機 360px 上下堆疊，無整頁橫向溢出。
 */
(function () {
  "use strict";

  const MOUNT_ID = "s0IntelRadarMount";

  const RE_BASKET_1 = /(ArcelorMittal|Nippon|JFE|POSCO|Hyundai|寶鋼|寶武|Baosteel|鞍鋼|Ansteel|Nucor|JSW|Tata|FHS|河靜|HPG|和發|Hoa\s*Phat|盤價|漲價|減產|CSP|東京製鐵)/i;
  const RE_BASKET_2 = /(鐵礦|焦煤|廢鋼|\bHRC\b|\bCME\b|\bBDI\b|\bSCFI\b|運價|海運|\bEUR\b|\bUSD\b|匯率|\bDXY\b|\bKRW\b|\bINR\b|\bVND\b|\bCNY\b|\bTWD\b|\bJPY\b|\bGBP\b|\bCAD\b)/i;
  const RE_BASKET_3 = /(配額|TARIC|Cat\.?\s*2|CBAM|\bAD\b|\bCVD\b|反傾銷|具結|\b232\b|防衛|終判|關稅|\bTRQ\b|立案|初裁|Section\s*301|Melt\s*&?\s*Pour|M&P)/i;
  const RE_KR_CN_REF = /(730|22\.34|2027[-/]01[-/]11|具結).*(韓國|中國|鍍鋅)|(韓國|中國).*(730|22\.34|2027[-/]01[-/]11|具結)/i;

  const state = {
    filter: "ALL", // "ALL" | "HIGH"
    loading: false,
    loaded: false,
    daily: null,
    dailyNews: null,
    indicators: null,
    failedFiles: []
  };

  function esc(v) {
    if (typeof window.escapeHtml === "function") return window.escapeHtml(String(v == null ? "" : v));
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(msg) {
    if (typeof window.showP15Toast === "function") {
      window.showP15Toast(msg);
      return;
    }
    let el = document.getElementById("s0RadarToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "s0RadarToast";
      el.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:8px 16px;border-radius:999px;font-size:12px;font-weight:700;z-index:9999;box-shadow:0 8px 24px rgba(15,23,42,.35);transition:opacity .2s;";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.opacity = "0"; }, 2200);
  }

  function copyPlainText(text, label) {
    const done = () => toast(`✅ 已複製${label || "摘要"}`);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
      return;
    }
    fallbackCopy(text, done);
  }

  function fallbackCopy(text, onDone) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      if (typeof onDone === "function") onDone();
    } catch (_) {
      toast("⚠️ 瀏覽器未允許自動複製，請手動選取");
    }
  }

  function shortDate(d) {
    const s = String(d || "").trim().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
  }

  function detectCbamBadge(blob) {
    const s = String(blob || "");
    const hasUk = /UK\s*CBAM|英國碳邊境|2026\/802/i.test(s);
    const hasEu = /EU\s*CBAM|歐盟.*CBAM|TARIC.*CBAM/i.test(s) || (/\bCBAM\b/i.test(s) && !hasUk && !/英國/.test(s));
    if (hasUk && hasEu) return { txt: "EU / UK 各自獨立", cls: "bg-slate-800 text-amber-300 border-slate-700" };
    if (hasUk) return { txt: "UK CBAM", cls: "bg-slate-900 text-amber-300 border-slate-700" };
    if (hasEu) return { txt: "EU CBAM", cls: "bg-emerald-100 text-emerald-900 border-emerald-300" };
    return null;
  }

  function attachKrCnNote(blob, text) {
    const s = String(blob || "");
    if (RE_KR_CN_REF.test(s) && !s.includes("非最終核定")) {
      return `${text}（註：提案參考價，非最終核定價；2027/01/11 終判）`;
    }
    return text;
  }

  function buildBaskets() {
    const b1 = [];
    const b2 = [];
    const b3 = [];
    const seen = { b1: new Set(), b2: new Set(), b3: new Set() };

    const pushUniq = (arr, set, item) => {
      const k = `${item.title}|${item.asOf}`.toLowerCase();
      if (!item.title || set.has(k)) return;
      set.add(k);
      arr.push(item);
    };

    const daily = state.daily;
    if (daily && typeof daily === "object") {
      const dDate = shortDate(daily.date || daily.as_of);

      // 1) competitor_watch -> 籃子①
      (Array.isArray(daily.competitor_watch) ? daily.competitor_watch : []).forEach(c => {
        const title = `${c?.mill || c?.country || "競廠"}（${c?.product || "扁鋼"}）`;
        const body = String(c?.move || "").trim();
        const blob = `${title} ${body}`;
        pushUniq(b1, seen.b1, {
          src: "競廠動態",
          title,
          body: attachKrCnNote(blob, body),
          asOf: dDate,
          high: /Nucor|POSCO|Baosteel|寶武|規避|終裁|漲|停/i.test(blob),
          cbam: null
        });
      });

      // 2) highlights -> 依關鍵字分流至 ① / ② / ③
      (Array.isArray(daily.highlights) ? daily.highlights : []).forEach(h => {
        const title = String(h?.title || "").trim();
        const body = String(h?.detail || h?.impact || "").trim();
        const blob = `${title} ${body}`;
        const high = Number(h?.rank) <= 3 || /bullish|bearish/i.test(String(h?.sentiment || ""));
        const item = {
          src: `焦點 #${h?.rank || ""}`.trim(),
          title,
          body: attachKrCnNote(blob, body),
          asOf: dDate,
          high,
          cbam: detectCbamBadge(blob)
        };
        let placed = false;
        if (RE_BASKET_3.test(blob)) { pushUniq(b3, seen.b3, item); placed = true; }
        if (RE_BASKET_1.test(blob)) { pushUniq(b1, seen.b1, item); placed = true; }
        if (RE_BASKET_2.test(blob)) { pushUniq(b2, seen.b2, item); placed = true; }
        if (!placed) pushUniq(b1, seen.b1, item);
      });

      // 3) raw_materials -> 籃子②
      (Array.isArray(daily.raw_materials) ? daily.raw_materials : []).forEach(rm => {
        const title = `${rm?.item || "原料"}：${rm?.currency || ""} ${rm?.price != null ? rm.price : "—"}/${rm?.unit || ""}`;
        const body = String(rm?.note || "").trim();
        const chg = Number(rm?.change_pct);
        pushUniq(b2, seen.b2, {
          src: "原料",
          title,
          body,
          asOf: shortDate(rm?.as_of) || dDate,
          high: Number.isFinite(chg) && Math.abs(chg) >= 1.5,
          cbam: null
        });
      });

      // 4) fx -> 籃子②（保留主要匯率避免過長）
      (Array.isArray(daily.fx) ? daily.fx : []).forEach(f => {
        const pair = String(f?.pair || "");
        if (!/USD\/TWD|EUR\/USD|DXY|USD\/CNY|USD\/JPY|USD\/KRW|USD\/INR/i.test(pair)) return;
        pushUniq(b2, seen.b2, {
          src: "匯率",
          title: `${pair}：${f?.rate != null ? f.rate : "—"}`,
          body: String(f?.note || "").trim(),
          asOf: shortDate(f?.as_of) || dDate,
          high: /DXY|USD\/TWD|EUR\/USD/i.test(pair),
          cbam: null
        });
      });

      // 5) policy_alerts -> 籃子③
      (Array.isArray(daily.policy_alerts) ? daily.policy_alerts : []).forEach(p => {
        const title = `[${p?.region || "全球"}] ${p?.topic || ""}`;
        const body = String(p?.impact || "").trim();
        const blob = `${title} ${body}`;
        const lv = String(p?.level || "").toLowerCase();
        pushUniq(b3, seen.b3, {
          src: "政策警示",
          title,
          body: attachKrCnNote(blob, body),
          asOf: dDate,
          high: lv === "red" || lv === "yellow",
          cbam: detectCbamBadge(blob)
        });
      });

      // 6) trade_remedies -> 籃子③
      (Array.isArray(daily.trade_remedies) ? daily.trade_remedies : []).forEach(tr => {
        const targets = Array.isArray(tr?.target_countries) ? tr.target_countries.join("、") : "";
        const title = `${tr?.importing_country || ""}｜${tr?.product || ""}（${tr?.stage || ""}）`;
        const body = `${tr?.duty_rate ? `稅率：${tr.duty_rate}；` : ""}${targets ? `對象：${targets}；` : ""}${tr?.detail || ""}`;
        const blob = `${title} ${body}`;
        const sig = String(tr?.taiwan_signal || "").toLowerCase();
        pushUniq(b3, seen.b3, {
          src: "貿易救濟",
          title,
          body: attachKrCnNote(blob, body),
          asOf: shortDate(tr?.as_of) || dDate,
          high: sig === "red" || sig === "green" || /終裁/.test(String(tr?.stage || "")),
          cbam: detectCbamBadge(blob)
        });
      });
    }

    // daily_news.json（僅讀 CME HRC、原料、FX 與 rssBriefs；停用舊版 euTaricCat2）
    const dn = state.dailyNews;
    if (dn && typeof dn === "object") {
      const dnDate = shortDate(dn.date || dn.updatedAt);
      if (dn.cmeHrc && dn.cmeHrc.priceUsdSt != null) {
        pushUniq(b2, seen.b2, {
          src: "CME 期貨",
          title: `CME HRC 期貨：$${dn.cmeHrc.priceUsdSt}/ST（約 $${dn.cmeHrc.priceUsdMt || "—"}/MT）`,
          body: `合約：${dn.cmeHrc.contract || "HRC=F"}｜來源：${dn.cmeHrc.source || "Yahoo Finance"}`,
          asOf: shortDate(dn.cmeHrc.quoteDate || dn.cmeHrc.updatedAt) || dnDate,
          high: true,
          cbam: null
        });
      }
      if (dn.rawMaterials && dn.rawMaterials.cokingCoalUsdMt != null) {
        pushUniq(b2, seen.b2, {
          src: "daily_news 原料",
          title: `焦煤參考：$${dn.rawMaterials.cokingCoalUsdMt}/MT${dn.rawMaterials.wtiCrudeUsd != null ? `｜WTI $${dn.rawMaterials.wtiCrudeUsd}` : ""}`,
          body: dn.rawMaterials.ironOreUsdMt != null ? `鐵礦：$${dn.rawMaterials.ironOreUsdMt}/MT` : "鐵礦來源暫缺，不補造數值",
          asOf: shortDate(dn.rawMaterials.updatedAt) || dnDate,
          high: false,
          cbam: null
        });
      }
      (Array.isArray(dn.rssBriefs) ? dn.rssBriefs : []).forEach(r => {
        const title = String(r?.title || "").trim();
        if (!title) return;
        const item = {
          src: "RSS 快訊",
          title,
          body: "",
          asOf: dnDate,
          high: /quota|cbam|tariff|anti-dumping|eu|uk/i.test(title),
          cbam: detectCbamBadge(title)
        };
        if (RE_BASKET_3.test(title)) pushUniq(b3, seen.b3, item);
        else if (RE_BASKET_2.test(title)) pushUniq(b2, seen.b2, item);
        else pushUniq(b1, seen.b1, item);
      });
    }

    // muse_indicators.json（EU Cat.2 單一真相來源）
    const inds = state.indicators?.indicators;
    const indDate = shortDate(state.indicators?.date);
    if (inds && typeof inds === "object") {
      const eu = inds.eu_taric_cat2;
      if (eu && eu.remaining_mt != null) {
        const pStr = String(eu.period || "");
        const m = pStr.match(/^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$/);
        const pTxt = m ? `${m[1]}–${m[2]}` : "依 EU TARIC 最新季別";
        pushUniq(b3, seen.b3, {
          src: "TARIC 配額",
          title: `EU Cat.2 台灣 (${eu.order_number || "09.9817"})：餘 ${Number(eu.remaining_mt).toLocaleString("en-US", { maximumFractionDigits: 2 })} MT（${eu.remaining_pct != null ? `${Number(eu.remaining_pct).toFixed(2)}%` : "—"}）`,
          body: `季別期間：${pTxt}（以 muse_indicators.json 為單一真相來源）`,
          asOf: shortDate(eu.as_of) || indDate,
          high: true,
          cbam: null
        });
      }
      if (inds.aisi && inds.aisi.capability_utilization_pct != null) {
        pushUniq(b1, seen.b1, {
          src: "AISI 指標",
          title: `美國粗鋼產能利用率：${inds.aisi.capability_utilization_pct}%（${inds.aisi.signal || "neutral"}）`,
          body: String(inds.aisi.note || "").slice(0, 120),
          asOf: shortDate(inds.aisi.as_of) || indDate,
          high: inds.aisi.signal === "bullish" || inds.aisi.signal === "bearish",
          cbam: null
        });
      }
    }

    return { b1, b2, b3 };
  }

  async function loadAllSources() {
    if (state.loading) return;
    state.loading = true;
    state.failedFiles = [];
    const t = Date.now();
    const fetchOne = async (url, label) => {
      try {
        const r = await fetch(`${url}?t=${t}`, { cache: "no-store" });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.json();
      } catch (_) {
        state.failedFiles.push(label);
        return null;
      }
    };
    const [daily, dailyNews, indicators] = await Promise.all([
      fetchOne("./data/muse_daily.json", "muse_daily.json"),
      fetchOne("./data/daily_news.json", "daily_news.json"),
      fetchOne("./data/muse_indicators.json", "muse_indicators.json")
    ]);
    state.daily = daily;
    state.dailyNews = dailyNews;
    state.indicators = indicators;
    state.loaded = true;
    state.loading = false;
    render();
  }

  function applyFilter(arr) {
    return state.filter === "HIGH" ? arr.filter(x => x.high) : arr;
  }

  function renderBasketCol(title, badgeCls, items, maxShow) {
    const shown = applyFilter(items);
    const bodyHtml = !state.loaded
      ? `<div class="text-[11px] text-slate-400 py-3 text-center">載入情報檔中…</div>`
      : (shown.length === 0
        ? `<div class="text-[11px] text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg px-2.5 py-3 text-center">今日無新動態</div>`
        : `<div class="space-y-2">${shown.slice(0, maxShow).map(it => `
            <div class="p-2.5 rounded-lg border ${it.high ? "border-amber-300 bg-amber-50/35" : "border-slate-200 bg-white"} space-y-1 text-[11px] min-w-0">
              <div class="flex flex-wrap items-center justify-between gap-1">
                <div class="flex flex-wrap items-center gap-1 min-w-0">
                  <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px] shrink-0">${esc(it.src)}</span>
                  ${it.cbam ? `<span class="px-1.5 py-0.5 rounded border text-[9.5px] font-bold shrink-0 ${it.cbam.cls}">${esc(it.cbam.txt)}</span>` : ""}
                  ${it.high ? `<span class="text-[9.5px] font-extrabold text-rose-700 shrink-0">●高優先</span>` : ""}
                </div>
                ${it.asOf ? `<span class="text-[9.5px] font-mono text-slate-500 shrink-0">${esc(it.asOf)}</span>` : ""}
              </div>
              <div class="font-bold text-slate-900 leading-snug break-words">${esc(it.title)}</div>
              ${it.body ? `<div class="text-[10.5px] text-slate-600 leading-snug break-words">${esc(it.body)}</div>` : ""}
            </div>`).join("")}${shown.length > maxShow ? `<div class="text-[10px] text-slate-500 text-right">共 ${shown.length} 筆（顯示前 ${maxShow} 筆）</div>` : ""}</div>`);

    return `
      <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2 min-w-0">
        <div class="flex items-center justify-between gap-2">
          <span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold ${badgeCls} truncate">${esc(title)}</span>
          <span class="text-[10.5px] font-mono font-bold text-slate-600 shrink-0">${state.loaded ? `${shown.length} 則` : "—"}</span>
        </div>
        ${bodyHtml}
      </div>`;
  }

  function render() {
    const mount = document.getElementById(MOUNT_ID);
    if (!mount) return;

    const { b1, b2, b3 } = buildBaskets();
    const dailyDate = shortDate(state.daily?.date || state.daily?.as_of);
    const dailyThrough = shortDate(state.daily?.data_through);
    const dnDate = shortDate(state.dailyNews?.date || state.dailyNews?.updatedAt);
    const indDate = shortDate(state.indicators?.date);

    const failBanner = state.failedFiles.length > 0
      ? `<div class="rounded-lg bg-amber-50 border border-amber-300 px-3 py-1.5 text-[11px] text-amber-950 font-semibold">⚠️ 暫無法讀取情報檔：${esc(state.failedFiles.join("、"))}（非阻塞提示，其餘來源照常顯示）</div>`
      : "";

    mount.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 md:p-4 space-y-3 max-w-full overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded-full bg-slate-900 text-amber-300 text-[10px] font-extrabold shrink-0">3 分鐘雷達</span>
              <h3 class="text-sm md:text-base font-black text-slate-900">📡 全球鋼鐵情報雷達（三大固定籃子）</h3>
            </div>
            <div class="text-[10.5px] font-mono text-slate-500 flex flex-wrap gap-x-2">
              <span>muse_daily: ${esc(dailyDate || "—")}${dailyThrough ? `（截至 ${esc(dailyThrough)}）` : ""}</span>
              <span>daily_news: ${esc(dnDate || "—")}</span>
              <span>indicators: ${esc(indDate || "—")}</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button type="button" data-s0r-filter="ALL" class="px-2.5 py-1 rounded-full font-bold border ${state.filter === "ALL" ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-300"}">全部</button>
            <button type="button" data-s0r-filter="HIGH" class="px-2.5 py-1 rounded-full font-bold border ${state.filter === "HIGH" ? "bg-rose-700 text-white border-rose-700" : "bg-white text-slate-700 border-slate-300"}">僅高優先</button>
            <button type="button" id="s0rCopyBriefBtn" class="px-3 py-1 rounded-full bg-emerald-700 hover:bg-emerald-600 text-white font-bold shadow-sm whitespace-nowrap">📋 複製 3 分鐘早報摘要</button>
          </div>
        </div>
        ${failBanner}
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
          ${renderBasketCol("① 大廠動作與盤價", "bg-indigo-100 text-indigo-950", b1, 6)}
          ${renderBasketCol("② 原料、運價與匯率", "bg-sky-100 text-sky-950", b2, 6)}
          ${renderBasketCol("③ 配額、CBAM 與壁壘急訊", "bg-rose-100 text-rose-950", b3, 6)}
        </div>
      </div>
    `;

    mount.querySelectorAll("[data-s0r-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.filter = btn.dataset.s0rFilter === "HIGH" ? "HIGH" : "ALL";
        render();
      });
    });

    const copyBtn = mount.querySelector("#s0rCopyBriefBtn");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        const fmtSec = (label, arr) => {
          const list = applyFilter(arr).slice(0, 5);
          if (!list.length) return `${label}\n• 今日無新動態`;
          return `${label}\n` + list.map(x => `• [${x.src}] ${x.title}${x.asOf ? `（${x.asOf}）` : ""}`).join("\n");
        };
        const text = [
          `【P15 全球鋼鐵情報 3 分鐘早報｜${dailyDate || indDate || "今日"}】`,
          dailyThrough ? `資料截至：${dailyThrough}｜篩選：${state.filter === "HIGH" ? "僅高優先" : "全部"}` : "",
          fmtSec("① 大廠動作與盤價", b1),
          fmtSec("② 原料、運價與匯率", b2),
          fmtSec("③ 配額、CBAM 與壁壘急訊", b3),
          "註：EU CBAM 與 UK CBAM 各自獨立；若含韓國具結案僅屬提案參考價，非最終核定價（2027/01/11 終判）。"
        ].filter(Boolean).join("\n\n");
        copyPlainText(text, "3 分鐘早報摘要");
      });
    }
  }

  window.S0IntelRadar = {
    render,
    refresh: () => {
      state.loaded = false;
      return loadAllSources();
    },
    getCounts: () => {
      const { b1, b2, b3 } = buildBaskets();
      return { b1: b1.length, b2: b2.length, b3: b3.length };
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      render();
      loadAllSources();
    });
  } else {
    render();
    loadAllSources();
  }
})();
