// js/p15-wishlist-upgrades.js
// P15 平臺許願池增量升級模組（V6.53+ 零侵入外部 IIFE）
// 涵蓋：PPTX 預覽核對卡、C-1 轉單機會速查矩陣＆30秒老闆匯報卡、
//       A-3 Win/Loss 復盤回寫 B-1、B-2 卡關漏斗視角、S-0 三大情報籃子＆D-1 競品戰情精簡卡。
(function () {
  "use strict";

  const WINLOSS_KEY = "p15_a3_winloss_v1";
  const B1_WINLOSS_MIRROR_KEY = "p15_b1_winloss_mirror_v1";
  const B2_FUNNEL_KEY = "p15_b2_funnel_v1";

  let __pptxPending = null;
  let __museDailyCache = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    }[c]));
  }

  function toast(msg) {
    if (typeof window.showP15Toast === "function") {
      window.showP15Toast(msg);
      return;
    }
    const el = document.createElement("div");
    el.textContent = msg;
    el.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:8px 14px;border-radius:999px;font-size:12px;font-weight:700;z-index:99999;box-shadow:0 4px 12px rgba(0,0,0,.25);";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2000);
  }

  function copyPlainText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => toast(`✅ 已複製${label || "純文字"}`))
        .catch(() => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); toast(`✅ 已複製${label || "純文字"}`); } catch (e) {}
    document.body.removeChild(ta);
  }

  async function loadMuseDailyCached() {
    if (__museDailyCache) return __museDailyCache;
    if (window.__MUSE_DAILY__ && Array.isArray(window.__MUSE_DAILY__.trade_remedies)) {
      __museDailyCache = window.__MUSE_DAILY__;
      return __museDailyCache;
    }
    try {
      const r = await fetch("./data/muse_daily.json?t=" + Date.now(), { cache: "no-store" });
      if (r.ok) {
        __museDailyCache = await r.json();
        return __museDailyCache;
      }
    } catch (e) {}
    return { trade_remedies: [], competitor_watch: [], policy_alerts: [] };
  }

  // =========================================================================
  // 1. PPTX 預覽核對卡（含覆蓋優先序防呆：付費原檔 > Muse > 免費爬蟲）
  // =========================================================================
  function ensurePptxPreviewModal() {
    let modal = document.getElementById("p15PptxPreviewModal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "p15PptxPreviewModal";
    modal.className = "fixed inset-0 bg-slate-900/60 hidden items-center justify-center z-[1200] p-4";
    modal.innerHTML = `
      <div class="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-5 shadow-2xl border border-slate-200 space-y-4 text-xs">
        <div class="flex justify-between items-start border-b pb-3 gap-3">
          <div>
            <h3 class="text-base font-extrabold text-slate-900">📊 .pptx 早報解析預覽核對卡（確認後分流寫入）</h3>
            <p id="pptxPreviewMeta" class="text-[11px] text-slate-500 mt-0.5"></p>
          </div>
          <button type="button" onclick="window.closePptxPreviewModal()" class="text-slate-400 hover:text-slate-700 text-2xl leading-none">&times;</button>
        </div>

        <div id="pptxPreviewGuardBanner" class="p-3 rounded-xl border text-[11.5px] font-bold"></div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <label id="pptxOptB3Wrap" class="flex items-start gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <input id="pptxChkB3" type="checkbox" checked class="mt-0.5" />
            <div>
              <div class="font-extrabold text-slate-900">寫入 B-3 公開報價</div>
              <div id="pptxB3Count" class="text-[11px] text-slate-600">0 筆</div>
            </div>
          </label>
          <label class="flex items-start gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <input id="pptxChkC1" type="checkbox" checked class="mt-0.5" />
            <div>
              <div class="font-extrabold text-slate-900">寫入 C-1 貿易壁壘</div>
              <div id="pptxC1Count" class="text-[11px] text-slate-600">0 條</div>
            </div>
          </label>
          <label class="flex items-start gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <input id="pptxChkS0" type="checkbox" checked class="mt-0.5" />
            <div>
              <div class="font-extrabold text-slate-900">寫入 S-0 早報摘要</div>
              <div id="pptxS0Count" class="text-[11px] text-slate-600">0 條</div>
            </div>
          </label>
        </div>

        <div class="space-y-3">
          <div class="p-3 rounded-xl border border-blue-200 bg-blue-50/40">
            <div class="font-extrabold text-blue-950 mb-1.5">💵 偵測到的 B-3 報價表格列（預覽前 10 筆）</div>
            <div id="pptxPreviewPrices" class="space-y-1 text-[11px] text-slate-700 max-h-36 overflow-y-auto"></div>
          </div>
          <div class="p-3 rounded-xl border border-amber-200 bg-amber-50/40">
            <div class="font-extrabold text-amber-950 mb-1.5">⚖️ 偵測到的 C-1 貿易壁壘重點（預覽前 10 條）</div>
            <div id="pptxPreviewBarriers" class="space-y-1 text-[11px] text-slate-700 max-h-36 overflow-y-auto"></div>
          </div>
          <div class="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40">
            <div class="font-extrabold text-emerald-950 mb-1.5">📰 偵測到的 S-0 市場重點卡片（預覽前 10 條）</div>
            <div id="pptxPreviewDigest" class="space-y-1 text-[11px] text-slate-700 max-h-36 overflow-y-auto"></div>
          </div>
        </div>

        <div class="flex flex-wrap justify-between items-center gap-2 pt-3 border-t">
          <span class="text-[11px] text-slate-500">優先序規則：<b>公司付費原檔（Fastmarkets/SBB PDF） &gt; Muse 公開彙整 &gt; 免費爬蟲</b></span>
          <div class="flex items-center gap-2">
            <button type="button" onclick="window.closePptxPreviewModal()" class="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold">取消</button>
            <button type="button" onclick="window.commitPptxPreviewWrite()" class="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold shadow-sm">✅ 確認分流寫入</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  window.openPptxPreviewModal = function (result, fileName, origin) {
    const modal = ensurePptxPreviewModal();
    let localMeta = null;
    try { localMeta = JSON.parse(localStorage.getItem("p15_market_meta") || "null"); } catch (e) {}
    const allowFn = window.shouldAllowMarketPriceOverwrite;
    const canOverwritePrices = typeof allowFn === "function"
      ? allowFn(localMeta?.date, localMeta?.source, result.reportDate, `${fileName} pptx`)
      : true;

    __pptxPending = { result, fileName, origin, localMeta, canOverwritePrices };

    document.getElementById("pptxPreviewMeta").textContent =
      `檔案：${fileName} ｜ 投影片：${result.slideCount} 頁 ｜ 辨識日期：${result.reportDate} ｜ 來源入口：${origin === "B3" ? "B-3 拖曳區" : "萬能投遞箱"}`;

    const guardBanner = document.getElementById("pptxPreviewGuardBanner");
    const chkB3 = document.getElementById("pptxChkB3");
    const b3Wrap = document.getElementById("pptxOptB3Wrap");
    if (canOverwritePrices) {
      guardBanner.className = "p-3 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-950 text-[11.5px] font-bold";
      guardBanner.innerHTML = `🟢 覆蓋優先序通過：同日（${esc(result.reportDate)}）尚無更高優先級付費官方原檔，可勾選寫入 B-3 報價。`;
      chkB3.disabled = false;
      chkB3.checked = result.priceItems.length > 0;
      b3Wrap.classList.remove("opacity-60");
    } else {
      guardBanner.className = "p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-950 text-[11.5px] font-bold";
      guardBanner.innerHTML = `🛡️ 覆蓋防呆已鎖定：當日（${esc(result.reportDate)}）已有付費官方原檔（${esc(localMeta?.source || "Fastmarkets/SBB PDF")}），禁止被 .pptx 覆蓋 B-3 報價；僅可寫入 C-1 壁壘與 S-0 摘要。`;
      chkB3.checked = false;
      chkB3.disabled = true;
      b3Wrap.classList.add("opacity-60");
    }

    document.getElementById("pptxB3Count").textContent = `${result.priceItems.length} 筆${canOverwritePrices ? "" : "（防呆鎖定）"}`;
    document.getElementById("pptxC1Count").textContent = `${result.barrierBullets.length} 條`;
    document.getElementById("pptxS0Count").textContent = `${result.digestBullets.length} 條`;
    document.getElementById("pptxChkC1").checked = result.barrierBullets.length > 0;
    document.getElementById("pptxChkS0").checked = result.digestBullets.length > 0;

    document.getElementById("pptxPreviewPrices").innerHTML = result.priceItems.length
      ? result.priceItems.slice(0, 10).map(p => `<div class="p-1.5 rounded bg-white border border-blue-100"><b>${esc(p.region)}/${esc(p.country)}</b>｜${esc(p.product)}｜<b>${esc(p.price)}</b> <span class="text-slate-400">(${esc(p.mill)})</span></div>`).join("")
      : `<div class="text-slate-400">未偵測到標準價格表格列</div>`;

    document.getElementById("pptxPreviewBarriers").innerHTML = result.barrierBullets.length
      ? result.barrierBullets.slice(0, 10).map(t => `<div class="p-1.5 rounded bg-white border border-amber-100">• ${esc(t)}</div>`).join("")
      : `<div class="text-slate-400">未偵測到貿易壁壘關鍵字項目</div>`;

    document.getElementById("pptxPreviewDigest").innerHTML = result.digestBullets.length
      ? result.digestBullets.slice(0, 10).map(t => `<div class="p-1.5 rounded bg-white border border-emerald-100">• ${esc(t)}</div>`).join("")
      : `<div class="text-slate-400">未偵測到重點摘要文字</div>`;

    modal.classList.remove("hidden");
    modal.classList.add("flex");
  };

  window.closePptxPreviewModal = function () {
    const modal = document.getElementById("p15PptxPreviewModal");
    if (modal) {
      modal.classList.add("hidden");
      modal.classList.remove("flex");
    }
    __pptxPending = null;
  };

  window.commitPptxPreviewWrite = function () {
    if (!__pptxPending) return;
    const { result, fileName, origin, canOverwritePrices } = __pptxPending;
    const wantB3 = document.getElementById("pptxChkB3")?.checked && canOverwritePrices;
    const wantC1 = document.getElementById("pptxChkC1")?.checked;
    const wantS0 = document.getElementById("pptxChkS0")?.checked;

    const filtered = {
      reportDate: result.reportDate,
      slideCount: result.slideCount,
      priceItems: wantB3 ? result.priceItems : [],
      barrierBullets: wantC1 ? result.barrierBullets : [],
      digestBullets: wantS0 ? result.digestBullets : []
    };

    if (typeof window.applyPptxBriefingResult === "function") {
      window.applyPptxBriefingResult(filtered, fileName);
    }

    if (typeof window.renderMarketPrices === "function") window.renderMarketPrices();
    if (typeof window.renderTradeBarriers === "function") window.renderTradeBarriers();

    const msg = `✅ .pptx 分流寫入完成（B-3: ${filtered.priceItems.length} 筆｜C-1: ${filtered.barrierBullets.length} 條｜S-0: ${filtered.digestBullets.length} 條）`;
    const statusId = origin === "B3" ? "pdfParseStatus" : "omniRouterStatus";
    const statusEl = document.getElementById(statusId);
    if (statusEl) statusEl.textContent = msg;
    const ta = document.getElementById("omniRouterInput");
    if (origin !== "B3" && ta) {
      ta.value = `[PPTX 已核對寫入｜${result.reportDate}｜${result.slideCount} 頁]\n` +
        filtered.barrierBullets.slice(0, 6).join("\n") + "\n" +
        filtered.digestBullets.slice(0, 6).join("\n");
    }
    toast(msg);
    window.closePptxPreviewModal();
  };

  // =========================================================================
  // 2. C-1「誰告誰 → 轉單機會速查矩陣」＆「30 秒老闆匯報卡」
  // =========================================================================
  const MATRIX_IMPORTERS = ["美國", "歐盟", "英國", "巴西", "台灣", "日本"];
  const MATRIX_EXPORTERS = ["中國", "韓國", "日本", "越南", "印度", "台灣"];

  function normCountry(raw) {
    const s = String(raw || "").trim();
    if (/美國|US|USA/i.test(s)) return "美國";
    if (/歐盟|EU|Europe/i.test(s)) return "歐盟";
    if (/英國|UK|Britain/i.test(s)) return "英國";
    if (/巴西|BR|Brazil/i.test(s)) return "巴西";
    if (/台灣|TW|Taiwan/i.test(s)) return "台灣";
    if (/日本|JP|Japan/i.test(s)) return "日本";
    if (/中國|大陸|CN|China/i.test(s)) return "中國";
    if (/韓國|KR|Korea/i.test(s)) return "韓國";
    if (/越南|VN|Vietnam/i.test(s)) return "越南";
    if (/印度|IN|India/i.test(s)) return "印度";
    return s;
  }

  function buildBossCardText(item) {
    const targets = (item.target_countries || []).join("、") || "相關進口來源";
    const sigMap = { green: "🟢 綠燈（只告對手／轉單機會）", yellow: "🟡 黃燈（台灣也在調查／留意風險）", red: "🔴 紅燈（高關稅／配額吃緊）" };
    const sigText = sigMap[item.taiwan_signal] || "⚪ 待確認";
    const impact = item.taiwan_signal === "green"
      ? `對手（${targets}）受阻，${item.importing_country}買家尋求替代料源，有利台灣 P15 FOB 溢價與搶轉單。`
      : item.taiwan_signal === "red"
        ? `台灣面臨高關稅或配額吃緊（${item.duty_rate || "依公告"}），直接壓縮對${item.importing_country}出貨毛利，須嚴控接單。`
        : `台灣同步受調查或配額警戒，建議密切追蹤初判/終判與原產地熔鑄證明要求。`;
    const action = item.taiwan_signal === "green"
      ? `主動聯繫${item.importing_country}既有與潛在買家，強調台灣原產可追溯 MTC 與穩定交期，爭取試單。`
      : item.taiwan_signal === "red"
        ? `評估改走配額內規格、轉銷替代市場（如歐盟/英國/加拿大）並於報價單載明關稅買方自理。`
        : `檢核涉案稅號與熔鑄地文件，同步備妥替代報價方案與客戶保持週頻溝通。`;

    return {
      c1: `${item.importing_country} → ${targets}｜${item.product || "扁平材"}｜${item.stage || "進行中"}（${item.duty_rate || "稅率待定"}）`,
      c2: sigText,
      c3: impact,
      c4: action,
      plainText:
        `【30 秒老闆匯報卡｜${item.importing_country} ${item.product || ""}】\n` +
        `① 誰告誰與進度：${item.importing_country} → ${targets}｜${item.stage || "進行中"}（${item.duty_rate || "稅率待定"}）\n` +
        `② 對台灣燈號：${sigText}\n` +
        `③ P15 實質影響：${impact}\n` +
        `④ 下一步對策：${action}`
    };
  }

  window.showC1BossCard = function (idx) {
    const list = window.__P15_C1_MATRIX_CASES__ || [];
    const item = list[idx];
    const box = document.getElementById("c1BossCardBox");
    if (!item || !box) return;
    const card = buildBossCardText(item);
    window.__P15_LAST_BOSS_CARD_TEXT__ = card.plainText;

    const sigBg = item.taiwan_signal === "green"
      ? "bg-emerald-50 border-emerald-300 text-emerald-950"
      : item.taiwan_signal === "red"
        ? "bg-rose-50 border-rose-300 text-rose-950"
        : "bg-amber-50 border-amber-300 text-amber-950";

    box.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div class="font-extrabold text-slate-900">⚡ 30 秒老闆匯報卡（固定 4 格）</div>
        <button type="button" onclick="window.copyC1BossCard()" class="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-700 text-white font-bold text-[11px]">📋 一鍵複製純文字</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 mt-2.5 text-xs">
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div class="text-[11px] font-extrabold text-slate-500 mb-1">① 誰告誰與進度</div>
          <div class="font-bold text-slate-900 leading-relaxed">${esc(card.c1)}</div>
        </div>
        <div class="p-3 rounded-xl border ${sigBg}">
          <div class="text-[11px] font-extrabold opacity-80 mb-1">② 對台灣燈號</div>
          <div class="font-extrabold leading-relaxed">${esc(card.c2)}</div>
        </div>
        <div class="p-3 rounded-xl bg-blue-50/70 border border-blue-200">
          <div class="text-[11px] font-extrabold text-blue-800 mb-1">③ P15 實質影響</div>
          <div class="text-slate-800 leading-relaxed">${esc(card.c3)}</div>
        </div>
        <div class="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200">
          <div class="text-[11px] font-extrabold text-indigo-800 mb-1">④ 下一步對策</div>
          <div class="text-slate-800 leading-relaxed">${esc(card.c4)}</div>
        </div>
      </div>
    `;
  };

  window.copyC1BossCard = function () {
    if (!window.__P15_LAST_BOSS_CARD_TEXT__) {
      toast("請先點選任一案件產生匯報卡");
      return;
    }
    copyPlainText(window.__P15_LAST_BOSS_CARD_TEXT__, " 30 秒老闆匯報卡");
  };

  async function renderC1OpportunityMatrix() {
    const mount = document.getElementById("c1OpportunityMatrixMount");
    if (!mount) return;
    const daily = await loadMuseDailyCached();
    const remedies = Array.isArray(daily.trade_remedies) ? daily.trade_remedies : [];
    window.__P15_C1_MATRIX_CASES__ = remedies;

    // 建立 進口國 x 競爭國 映射
    const cellMap = {};
    remedies.forEach((r, idx) => {
      const imp = normCountry(r.importing_country);
      const targets = (r.target_countries || []).map(normCountry);
      targets.forEach(exp => {
        const key = `${imp}||${exp}`;
        if (!cellMap[key]) cellMap[key] = [];
        cellMap[key].push({ r, idx });
      });
    });

    const rowsHtml = MATRIX_IMPORTERS.map(imp => {
      const tds = MATRIX_EXPORTERS.map(exp => {
        if (imp === exp) return `<td class="py-2 px-2 text-center text-slate-300 bg-slate-50">—</td>`;
        const hits = cellMap[`${imp}||${exp}`] || [];
        if (!hits.length) return `<td class="py-2 px-2 text-center text-slate-300">·</td>`;
        // 優先顯示最嚴重或最有轉單機會燈號
        const pick = hits.find(h => h.r.taiwan_signal === "red")
          || hits.find(h => h.r.taiwan_signal === "yellow")
          || hits[0];
        const sig = pick.r.taiwan_signal;
        const badge = sig === "green"
          ? { icon: "🟢", cls: "bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border-emerald-300", lbl: "轉單" }
          : sig === "red"
            ? { icon: "🔴", cls: "bg-rose-100 hover:bg-rose-200 text-rose-950 border-rose-300", lbl: "高壓" }
            : { icon: "🟡", cls: "bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300", lbl: "留意" };
        return `<td class="py-1.5 px-1.5 text-center">
          <button type="button" onclick="window.showC1BossCard(${pick.idx})" class="w-full px-1.5 py-1 rounded-lg border text-[10.5px] font-extrabold transition ${badge.cls}" title="${esc(pick.r.product || "")}｜${esc(pick.r.stage || "")}">
            ${badge.icon} ${badge.lbl}${hits.length > 1 ? `(${hits.length})` : ""}
          </button>
        </td>`;
      }).join("");
      return `<tr class="border-b border-slate-100 hover:bg-slate-50/70">
        <td class="py-2 px-2.5 font-extrabold text-slate-900 whitespace-nowrap bg-slate-50/60">${esc(imp)}</td>
        ${tds}
      </tr>`;
    }).join("");

    const casePills = remedies.slice(0, 12).map((r, idx) => {
      const icon = r.taiwan_signal === "green" ? "🟢" : (r.taiwan_signal === "red" ? "🔴" : "🟡");
      return `<button type="button" onclick="window.showC1BossCard(${idx})" class="px-2.5 py-1 rounded-full border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-400 text-[11px] font-bold text-slate-800 transition">
        ${icon} ${esc(r.importing_country)}｜${esc(r.product || "")}（${esc(r.stage || "")}）
      </button>`;
    }).join("");

    mount.innerHTML = `
      <div class="bg-white p-5 rounded-xl shadow-sm border border-indigo-200 space-y-4">
        <div class="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 class="text-sm font-extrabold text-slate-900">🚦 誰告誰 → 轉單機會速查矩陣（進口國 × 競爭國）</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">🟢 綠＝只告對手具轉單機會｜🟡 黃＝台灣也在調查中｜🔴 紅＝已確定高關稅或配額吃緊（點選任一格產出 30 秒老闆匯報卡）</p>
          </div>
          <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-900 border border-indigo-200">案件數：${remedies.length}</span>
        </div>

        <div class="overflow-x-auto rounded-xl border border-slate-200">
          <table class="min-w-[560px] w-full border-collapse text-xs">
            <thead>
              <tr class="bg-slate-900 text-white text-[11px]">
                <th class="py-2 px-2.5 text-left">進口國 \\ 競爭國</th>
                ${MATRIX_EXPORTERS.map(e => `<th class="py-2 px-2 text-center">${esc(e)}</th>`).join("")}
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        <div class="space-y-1.5">
          <div class="text-[11px] font-bold text-slate-600">快速點選案件產生匯報卡：</div>
          <div class="flex flex-wrap gap-1.5">${casePills || `<span class="text-[11px] text-slate-400">目前無最新貿易救濟案件資料</span>`}</div>
        </div>

        <div id="c1BossCardBox" class="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
          👆 請點選上方矩陣任一色塊或案件膠囊，即時產出固定 4 格「30 秒老闆匯報卡」。
        </div>
      </div>
    `;
    if (remedies.length > 0) window.showC1BossCard(0);
  }

  // =========================================================================
  // 3. A-3 Win/Loss 復盤回寫 B-1
  // =========================================================================
  function readJsonLs(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key) || "null");
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }

  window.saveA3WinLossRecord = function () {
    const customer = (document.getElementById("wlCustomer")?.value || "").trim();
    const status = document.getElementById("wlStatus")?.value || "議價中";
    const targetPrice = (document.getElementById("wlTargetPrice")?.value || "").trim();
    const rivalMill = (document.getElementById("wlRivalMill")?.value || "").trim();
    const reason = document.getElementById("wlReason")?.value || "";
    const note = (document.getElementById("wlNote")?.value || "").trim();
    if (!customer) {
      toast("請先輸入客戶名稱");
      return;
    }
    const list = readJsonLs(WINLOSS_KEY, []);
    const rec = {
      id: "wl_" + Date.now(),
      date: new Date().toISOString().slice(0, 10),
      customer, status, targetPrice, rivalMill, reason, note
    };
    list.unshift(rec);
    localStorage.setItem(WINLOSS_KEY, JSON.stringify(list.slice(0, 200)));

    // 回寫 B-1 鏡像紀錄（僅存本機 localStorage，不更動 data/*.json）
    const mirror = readJsonLs(B1_WINLOSS_MIRROR_KEY, {});
    const k = customer.toLowerCase();
    if (!Array.isArray(mirror[k])) mirror[k] = [];
    mirror[k].unshift(rec);
    mirror[k] = mirror[k].slice(0, 20);
    localStorage.setItem(B1_WINLOSS_MIRROR_KEY, JSON.stringify(mirror));

    document.getElementById("wlCustomer").value = "";
    document.getElementById("wlTargetPrice").value = "";
    document.getElementById("wlRivalMill").value = "";
    document.getElementById("wlNote").value = "";
    renderA3WinLossPanel();
    renderD1CompetitorWarRoom();
    toast(`✅ 已記錄「${customer}」${status}復盤，並回寫至 B-1 本機記憶`);
  };

  window.deleteA3WinLossRecord = function (id) {
    const list = readJsonLs(WINLOSS_KEY, []).filter(x => x.id !== id);
    localStorage.setItem(WINLOSS_KEY, JSON.stringify(list));
    renderA3WinLossPanel();
    renderD1CompetitorWarRoom();
  };

  function renderA3WinLossPanel() {
    const mount = document.getElementById("a3WinLossPanelMount");
    if (!mount) return;
    const list = readJsonLs(WINLOSS_KEY, []);
    const winCnt = list.filter(x => x.status === "贏單").length;
    const lossCnt = list.filter(x => x.status === "丟單").length;
    const negCnt = list.filter(x => x.status === "議價中").length;

    const rows = list.slice(0, 15).map(r => {
      const cls = r.status === "贏單"
        ? "bg-emerald-100 text-emerald-900 border-emerald-300"
        : r.status === "丟單"
          ? "bg-rose-100 text-rose-900 border-rose-300"
          : "bg-amber-100 text-amber-900 border-amber-300";
      return `<div class="p-2.5 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="space-y-0.5 min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-1.5 py-0.5 rounded border font-extrabold ${cls}">${esc(r.status)}</span>
            <span class="font-extrabold text-slate-900">${esc(r.customer)}</span>
            <span class="text-slate-400 font-mono">${esc(r.date)}</span>
            <span class="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold">已回寫 B-1</span>
          </div>
          <div class="text-slate-600">
            ${r.targetPrice ? `目標價 <b>$${esc(r.targetPrice)}/MT</b>｜` : ""}
            ${r.rivalMill ? `對手 <b>${esc(r.rivalMill)}</b>｜` : ""}
            ${r.reason ? `主因 <b>${esc(r.reason)}</b>` : ""}
            ${r.note ? `｜${esc(r.note)}` : ""}
          </div>
        </div>
        <button type="button" onclick="window.deleteA3WinLossRecord('${esc(r.id)}')" class="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold">刪除</button>
      </div>`;
    }).join("");

    mount.innerHTML = `
      <details class="bg-white rounded-xl shadow-sm border border-indigo-200 text-xs">
        <summary class="cursor-pointer px-4 py-3 font-extrabold text-indigo-950 flex flex-wrap items-center justify-between gap-2 select-none">
          <span>🏆 A-3 Win/Loss 報價結案復盤（自動回寫 B-1 客戶記憶｜僅存本機）</span>
          <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-900 border border-indigo-200">贏 ${winCnt} · 丟 ${lossCnt} · 議價 ${negCnt}</span>
        </summary>
        <div class="px-4 pb-4 pt-2 border-t border-indigo-100 space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
            <input id="wlCustomer" type="text" placeholder="客戶名稱 *" class="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
            <select id="wlStatus" class="border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-bold">
              <option value="議價中">🟡 議價中</option>
              <option value="贏單">🟢 贏單</option>
              <option value="丟單">🔴 丟單</option>
            </select>
            <input id="wlTargetPrice" type="number" placeholder="目標價 USD/MT" class="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
            <input id="wlRivalMill" type="text" placeholder="對手鋼廠 (如 POSCO)" class="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white" />
            <select id="wlReason" class="border border-slate-300 rounded-lg px-2 py-1.5 bg-white">
              <option value="價格差距">價格差距</option>
              <option value="交期/船期">交期/船期</option>
              <option value="關稅/配額">關稅/配額</option>
              <option value="品質/PSR認證">品質/PSR認證</option>
              <option value="付款條件 L/C">付款條件 L/C</option>
              <option value="其他">其他</option>
            </select>
            <button type="button" onclick="window.saveA3WinLossRecord()" class="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white font-extrabold">💾 寫入復盤</button>
          </div>
          <input id="wlNote" type="text" placeholder="選填復盤備註（請勿填入客戶 Email、電話或未公開合約價）" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-slate-50" />
          <div class="space-y-1.5 max-h-56 overflow-y-auto">${rows || `<div class="text-slate-400 text-center py-2">尚無 Win/Loss 復盤紀錄</div>`}</div>
        </div>
      </details>
    `;
  }

  // =========================================================================
  // 4. B-2 卡關漏斗視角（詢單→已報價→等 PSR→待開 L/C→排產→裝船）
  // =========================================================================
  const FUNNEL_STAGES = [
    { key: "rfq", label: "① 詢單", color: "bg-slate-600" },
    { key: "quoted", label: "② 已報價", color: "bg-blue-600" },
    { key: "psr", label: "③ 等 PSR", color: "bg-amber-500" },
    { key: "lc", label: "④ 待開 L/C", color: "bg-orange-500" },
    { key: "prod", label: "⑤ 排產", color: "bg-indigo-600" },
    { key: "ship", label: "⑥ 裝船", color: "bg-emerald-600" }
  ];

  window.updateB2FunnelStage = function (key, field, val) {
    const data = readJsonLs(B2_FUNNEL_KEY, {});
    if (!data[key]) data[key] = { count: 0, mt: 0 };
    data[key][field] = Math.max(0, Number(val) || 0);
    localStorage.setItem(B2_FUNNEL_KEY, JSON.stringify(data));
    renderB2FunnelPanel();
  };

  function renderB2FunnelPanel() {
    const mount = document.getElementById("b2BottleneckFunnelMount");
    if (!mount) return;
    const data = readJsonLs(B2_FUNNEL_KEY, {
      rfq: { count: 0, mt: 0 },
      quoted: { count: 0, mt: 0 },
      psr: { count: 0, mt: 0 },
      lc: { count: 0, mt: 0 },
      prod: { count: 0, mt: 0 },
      ship: { count: 0, mt: 0 }
    });
    const maxMt = Math.max(1, ...FUNNEL_STAGES.map(s => Number(data[s.key]?.mt) || 0));
    const totalMt = FUNNEL_STAGES.reduce((acc, s) => acc + (Number(data[s.key]?.mt) || 0), 0);

    // 找出筆數/噸數最大的中間卡關站（等 PSR / 待開 L/C）
    const bottleneck = FUNNEL_STAGES
      .filter(s => s.key === "psr" || s.key === "lc" || s.key === "quoted")
      .sort((a, b) => (Number(data[b.key]?.mt) || 0) - (Number(data[a.key]?.mt) || 0))[0];

    const cards = FUNNEL_STAGES.map(s => {
      const st = data[s.key] || { count: 0, mt: 0 };
      const pct = Math.round(((Number(st.mt) || 0) / maxMt) * 100);
      const isBn = bottleneck && bottleneck.key === s.key && (Number(st.mt) || 0) > 0;
      return `<div class="p-2.5 rounded-xl border ${isBn ? "border-rose-400 bg-rose-50/60" : "border-slate-200 bg-slate-50/70"} space-y-1.5">
        <div class="flex items-center justify-between gap-1">
          <span class="font-extrabold text-[11.5px] text-slate-900">${esc(s.label)}</span>
          ${isBn ? `<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold">卡關熱點</span>` : ""}
        </div>
        <div class="grid grid-cols-2 gap-1.5 text-[10.5px]">
          <label class="block">
            <span class="text-slate-500">案數</span>
            <input type="number" min="0" value="${Number(st.count) || 0}" onchange="window.updateB2FunnelStage('${s.key}','count',this.value)" class="w-full border border-slate-300 rounded px-1.5 py-0.5 bg-white font-bold" />
          </label>
          <label class="block">
            <span class="text-slate-500">噸數(MT)</span>
            <input type="number" min="0" step="10" value="${Number(st.mt) || 0}" onchange="window.updateB2FunnelStage('${s.key}','mt',this.value)" class="w-full border border-slate-300 rounded px-1.5 py-0.5 bg-white font-bold" />
          </label>
        </div>
        <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
          <div class="h-full ${s.color} transition-all" style="width:${pct}%"></div>
        </div>
      </div>`;
    }).join("");

    mount.innerHTML = `
      <div class="bg-white p-4 rounded-xl shadow-sm border border-emerald-200 space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-extrabold text-slate-900">🪜 B-2 接單卡關漏斗視角（詢單 → 已報價 → 等 PSR → 待開 L/C → 排產 → 裝船）</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">自行維護各階段案數與噸數（僅存本機 <code>localStorage</code>，絕不動既有 <code>data/*.json</code> 訂單資料）。</p>
          </div>
          <span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-200 font-bold text-[11px]">在途總量：${totalMt.toLocaleString()} MT</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">${cards}</div>
      </div>
    `;
  }

  // =========================================================================
  // 5. S-0 三大情報籃子 & D-1 競品戰情室精簡卡
  // =========================================================================
  async function renderS0ThreeBaskets() {
    const mount = document.getElementById("s0ThreeIntelBasketsMount");
    if (!mount) return;
    const daily = await loadMuseDailyCached();
    const policyRy = (daily.policy_alerts || []).filter(a => a && (a.level === "red" || a.level === "yellow")).length;
    const compCnt = (daily.competitor_watch || []).length;
    const greenOpps = (daily.trade_remedies || []).filter(r => r && r.taiwan_signal === "green").length;

    mount.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <button type="button" onclick="if(typeof switchView==='function') switchView('policy');" class="text-left p-3.5 rounded-2xl bg-white hover:bg-rose-50/40 border border-slate-200 hover:border-rose-300 shadow-sm transition space-y-1">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-slate-900">🏛️ ① 政策與關稅籃</span>
            <span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 font-extrabold text-[10.5px]">${policyRy} 則警戒</span>
          </div>
          <div class="text-[11px] text-slate-600">前往 C-1 檢視紅黃燈關稅／配額異動與速查矩陣 →</div>
        </button>

        <button type="button" onclick="if(typeof switchView==='function') switchView('market'); setTimeout(()=>{document.getElementById('d1CompetitorWarRoomMount')?.scrollIntoView({behavior:'smooth'});},150);" class="text-left p-3.5 rounded-2xl bg-white hover:bg-amber-50/40 border border-slate-200 hover:border-amber-300 shadow-sm transition space-y-1">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-slate-900">🏭 ② 競廠動態籃</span>
            <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold text-[10.5px]">${compCnt} 則動態</span>
          </div>
          <div class="text-[11px] text-slate-600">前往 D-1 競品戰情室精簡卡掌握對手報盤與產線 →</div>
        </button>

        <button type="button" onclick="if(typeof switchView==='function') switchView('policy'); setTimeout(()=>{document.getElementById('c1OpportunityMatrixMount')?.scrollIntoView({behavior:'smooth'});},150);" class="text-left p-3.5 rounded-2xl bg-white hover:bg-emerald-50/40 border border-slate-200 hover:border-emerald-300 shadow-sm transition space-y-1">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-slate-900">🟢 ③ 轉單機會籃</span>
            <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-extrabold text-[10.5px]">${greenOpps} 件綠燈</span>
          </div>
          <div class="text-[11px] text-slate-600">點選綠燈案件一鍵產出「30 秒老闆匯報卡」→</div>
        </button>
      </div>
    `;
  }

  async function renderD1CompetitorWarRoom() {
    const mount = document.getElementById("d1CompetitorWarRoomMount");
    if (!mount) return;
    const daily = await loadMuseDailyCached();
    const watch = Array.isArray(daily.competitor_watch) ? daily.competitor_watch : [];
    const wl = readJsonLs(WINLOSS_KEY, []);

    const rivalCount = {};
    wl.forEach(r => {
      const m = (r.rivalMill || "").trim();
      if (!m) return;
      rivalCount[m] = (rivalCount[m] || 0) + 1;
    });
    const rivalTags = Object.entries(rivalCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([m, c]) => `<span class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-900 border border-indigo-200 font-bold text-[10.5px]">${esc(m)}（交手 ${c}）</span>`)
      .join("");

    const cards = watch.map(w => `
      <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-extrabold text-slate-900">${esc(w.mill || "競廠")} <span class="text-slate-500 font-normal">(${esc(w.country || "")} ${esc(w.product || "")})</span></span>
          <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">${esc(w.level || w.signal || "觀察")}</span>
        </div>
        <div class="text-[11.5px] text-slate-700 leading-relaxed">${esc(w.move || "")}</div>
        ${w.tip ? `<div class="text-[11px] text-blue-800 font-bold">建議：${esc(w.tip)}</div>` : ""}
      </div>
    `).join("");

    mount.innerHTML = `
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-200 space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <div>
            <h3 class="text-sm font-extrabold text-slate-900">⚔️ D-1 競品戰情室（精簡版｜聯動早報競廠動態 × A-3 交手紀錄）</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">聚焦主要對手鋼廠近期報價／檢修動態與我方實際交手熱度。</p>
          </div>
          <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">動態 ${watch.length} 則</span>
        </div>
        ${rivalTags ? `<div class="flex flex-wrap items-center gap-1.5"><span class="text-[11px] font-bold text-slate-600">A-3 復盤高頻對手：</span>${rivalTags}</div>` : ""}
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">${cards || `<div class="text-slate-400">目前無最新競廠動態</div>`}</div>
      </div>
    `;
  }

  // =========================================================================
  // 6. B-5 高雄港輻射航線懸停運費水位讀取工具
  // =========================================================================
  window.getP15B5FreightTooltipExtra = function (hubId) {
    try {
      const store = JSON.parse(localStorage.getItem("p15_b5_bulk_freight_v1") || "null");
      const ov = store?.overridesById?.[hubId];
      if (ov && Number(ov.actualUsdMt) > 0) {
        const dt = ov.quotedAt ? ` · ${ov.quotedAt}` : "";
        return ` ｜ 最新自記運費 $${ov.actualUsdMt}/MT${dt}`;
      }
    } catch (e) {}
    return " ｜ 運費水位：待補（可至散裝運費表記錄）";
  };

  // =========================================================================
  // 7. D-3 多產品線切換膠囊（僅更新顯示標籤與提示，不覆寫既有試算公式／預設）
  // =========================================================================
  const D3_PRODUCT_LINES = [
    { key: "CR", label: "CR 冷軋", hint: "附價重點：厚度/寬度/表面/塗油｜EU 配額：Cat. 2（Order No. 09.9817）｜AD 基準：20.7%" },
    { key: "ES", label: "ES 電磁鋼", hint: "附價重點：鐵損/磁通/絕緣塗膜/PSR 認證｜EU 配額：Cat. 3.B（Order No. 09.9831）" },
    { key: "EGGI", label: "EG·GI 鍍面", hint: "附價重點：鍍層重量/鋅花/耐蝕加工｜EU 配額：Cat. 4.A（09.9841；EG 另依稅則查核）" },
    { key: "SPP", label: "SPP 高值鋼", hint: "附價重點：客製高強度/車用認證/交期穩定｜非公開標準價，改看 B-2 接單與 Win/Loss" },
    { key: "HR", label: "HR 熱軋(預留)", hint: "預留底座｜EU 配額：Cat. 1.A（Order No. 09.9801）｜未來可擴充熱軋獨立算盤" }
  ];
  let __d3ActiveKey = "CR";

  window.setD3ProductLine = function (key) {
    __d3ActiveKey = key;
    renderD3ProductLineBar();
  };

  function renderD3ProductLineBar() {
    const mount = document.getElementById("d3ProductLineBarMount");
    if (!mount) return;
    const cur = D3_PRODUCT_LINES.find(p => p.key === __d3ActiveKey) || D3_PRODUCT_LINES[0];
    const btns = D3_PRODUCT_LINES.map(p => {
      const active = p.key === cur.key;
      const cls = active
        ? "bg-indigo-900 text-white border-indigo-900 shadow-sm"
        : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300";
      return `<button type="button" onclick="window.setD3ProductLine('${p.key}')" class="whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-bold transition ${cls}">${esc(p.label)}</button>`;
    }).join("");

    mount.innerHTML = `
      <div class="bg-white px-3.5 py-2 rounded-xl shadow-sm border border-slate-200 flex flex-wrap items-center gap-2 text-xs">
        <span class="text-[11px] font-extrabold text-indigo-900 whitespace-nowrap shrink-0">D-3 產品線：</span>
        <div class="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-1.5 pb-0.5 sm:pb-0 max-w-full">${btns}</div>
        <span class="text-[11px] text-slate-600 lg:ml-auto"><b>提示：</b>${esc(cur.hint)}</span>
      </div>
    `;
  }

  // =========================================================================
  // 8. E-1 談判攻防與週報工作室（精簡版：4 類英文異議回覆 + 5 行週報草稿）
  // =========================================================================
  const E1_OBJECTIONS = [
    {
      key: "price",
      label: "💰 報價太高",
      en: "We understand price sensitivity in the current market. Our FOB offer reflects full Taiwan-origin traceability, consistent coil quality, and reliable shipment scheduling—helping avoid hidden quality claims or out-of-quota surcharges."
    },
    {
      key: "quota",
      label: "🇪🇺 配額風險",
      en: "Our Taiwan-origin shipments remain structured with close quota monitoring and early vessel booking. We recommend confirming your allocation window early so cargo clears smoothly within the designated tariff-rate quota."
    },
    {
      key: "leadtime",
      label: "🚢 交期考量",
      en: "We can align mill rolling slots with the earliest reliable vessel schedule from Kaohsiung. Once order specifications and L/C terms are finalized, we will lock in the target production and shipment window."
    },
    {
      key: "cbam",
      label: "🌿 CBAM 疑慮",
      en: "To support your compliance filing, our offers are provided on an FOB basis with documented Melt & Pour MTC and traceable CBAM emissions data available for your reporting team. Import duties and CBAM certificates remain buyer's account."
    }
  ];

  window.copyE1Objection = function (idx) {
    const item = E1_OBJECTIONS[idx];
    if (!item) return;
    copyPlainText(item.en, `「${item.label}」英文回覆`);
  };

  window.copyE1WeeklyDraft = function () {
    const el = document.getElementById("e1WeeklyDraftText");
    if (!el) return;
    copyPlainText(el.value || el.textContent || "", " 5 行週報草稿");
  };

  async function renderE1NegotiationStudio() {
    const mount = document.getElementById("e1NegotiationStudioMount");
    if (!mount) return;
    const daily = await loadMuseDailyCached();
    const dt = daily.date || new Date().toISOString().slice(0, 10);
    const cards = Array.isArray(daily.action_cards) ? daily.action_cards : [];
    const topAction = cards[0] ? `${cards[0].market}｜${cards[0].action_type}：${cards[0].headline}` : "維持穩健報價與客戶週頻追蹤";
    const greenCnt = (daily.trade_remedies || []).filter(r => r && r.taiwan_signal === "green").length;
    const alertCnt = (daily.policy_alerts || []).filter(a => a && (a.level === "red" || a.level === "yellow")).length;
    const compCnt = (daily.competitor_watch || []).length;
    const usPrice = (daily.steel_prices || []).find(p => p && p.symbol === "US-CRC");
    const euPrice = (daily.steel_prices || []).find(p => p && p.symbol === "EU-CRC");
    const priceHint = [
      usPrice && usPrice.price != null ? `US CRC ${usPrice.currency || "$"}${usPrice.price}` : null,
      euPrice && euPrice.price != null ? `EU CRC ${euPrice.currency || "€"}${euPrice.price}` : null
    ].filter(Boolean).join(" / ") || "詳見 B-3 公開參考價";

    const draft = [
      `1. 【本週市場｜${dt}】公開參考：${priceHint}。`,
      `2. 【核心行動】${topAction}。`,
      `3. 【貿易壁壘】紅黃燈政策警戒 ${alertCnt} 則｜綠燈轉單機會 ${greenCnt} 件。`,
      `4. 【競廠動態】本週追蹤 ${compCnt} 則競廠動態（詳見 D-1 戰情卡與 A-3 復盤）。`,
      `5. 【下週重點】鎖定配額內出貨與可追溯 MTC/CBAM 文件，推進待開 L/C 與議價中案件。`
    ].join("\n");

    const objHtml = E1_OBJECTIONS.map((o, i) => `
      <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <span class="font-extrabold text-slate-900">${esc(o.label)}</span>
          <button type="button" onclick="window.copyE1Objection(${i})" class="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-700 text-white text-[10.5px] font-bold">📋 複製英文</button>
        </div>
        <div class="text-[11px] text-slate-700 leading-relaxed bg-white p-2 rounded-lg border border-slate-200">${esc(o.en)}</div>
      </div>
    `).join("");

    mount.innerHTML = `
      <details class="bg-white rounded-2xl shadow-sm border border-indigo-200 text-xs">
        <summary class="cursor-pointer px-4 py-3 font-extrabold text-indigo-950 flex flex-wrap items-center justify-between gap-2 select-none">
          <span>💬 E-1 談判攻防與週報工作室（精簡版｜4 類英文異議回覆 ＋ 5 行週報草稿）</span>
          <span class="text-[11px] font-bold text-indigo-700">展開工具 ▾</span>
        </summary>
        <div class="px-4 pb-4 pt-3 border-t border-indigo-100 space-y-4">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">${objHtml}</div>
          <div class="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-extrabold text-indigo-950">📝 5 行純文字週報草稿（自動彙整 S-0 / B-3 公開摘要）</span>
              <button type="button" onclick="window.copyE1WeeklyDraft()" class="px-3 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-white font-bold text-[11px]">📋 一鍵複製週報</button>
            </div>
            <textarea id="e1WeeklyDraftText" rows="5" class="w-full p-2.5 rounded-lg border border-indigo-200 bg-white text-[11.5px] leading-relaxed font-sans">${esc(draft)}</textarea>
          </div>
        </div>
      </details>
    `;
  }

  function bootAll() {
    renderD3ProductLineBar();
    renderS0ThreeBaskets();
    renderE1NegotiationStudio();
    renderC1OpportunityMatrix();
    renderA3WinLossPanel();
    renderB2FunnelPanel();
    renderD1CompetitorWarRoom();
  }

  window.renderA3WinLossPanel = renderA3WinLossPanel;
  window.renderB2FunnelPanel = renderB2FunnelPanel;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAll);
  } else {
    bootAll();
  }
})();
