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
  // 2. C-1「誰告誰 → 轉單機會速查矩陣」＆「30 秒老闆匯報卡」（直接讀取公開 tradePolicies）
  // =========================================================================
  const TP_IMPORTERS = ["美國", "歐盟", "英國", "巴西", "加拿大", "台灣", "日本", "韓國"];
  const TP_EXPORTERS = ["中國", "韓國", "日本", "越南", "印度", "台灣"];
  window.__C1_TP_FILTER_MODE__ = "all"; // "all" | "remedy"
  window.__C1_TP_SELECTED_CELL__ = null;

  function getPublicTradePolicies() {
    const raw = (Array.isArray(window.__EMBEDDED_DB__?.tradePolicies) && window.__EMBEDDED_DB__.tradePolicies.length > 0)
      ? window.__EMBEDDED_DB__.tradePolicies
      : (Array.isArray(window.DB?.tradePolicies) ? window.DB.tradePolicies : []);
    const seen = new Set();
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const tp = raw[i];
      if (!tp || typeof tp !== "object") continue;
      const key = `${String(tp.market || "").trim()}||${String(tp.issue || "").trim()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(tp);
    }
    return out;
  }

  function extractPolicyDateTag(issue, detail) {
    const s = `${issue || ""} ${detail || ""}`;
    const m = s.match(/(202\d[\/\-\.]\d{1,2}(?:[\/\-\.]\d{1,2})?)/);
    return m ? m[1] : "詳見條目內容";
  }

  function classifyPolicyImporters(marketStr) {
    const m = String(marketStr || "");
    const found = [];
    if (/美國|\bUS\b|USA/i.test(m)) found.push("美國");
    if (/歐盟|歐洲|\bEU\b|德國|\bDE\b/i.test(m)) found.push("歐盟");
    if (/英國|\bUK\b/i.test(m)) found.push("英國");
    if (/巴西|\bBR\b/i.test(m)) found.push("巴西");
    if (/加拿大|\bCA\b/i.test(m)) found.push("加拿大");
    if (/台灣|\bTW\b/i.test(m)) found.push("台灣");
    if (/日本|\bJP\b/i.test(m)) found.push("日本");
    if (!/跨區/.test(m) && /韓國|南韓|\bKR\b/i.test(m)) found.push("韓國");
    return found.length > 0 ? Array.from(new Set(found)) : ["其他市場"];
  }

  function isCbamPolicy(tp) {
    const blob = `${tp?.issue || ""} ${tp?.detail || ""}`;
    const hasCbam = /CBAM|碳邊境|ETS/i.test(blob);
    const hasRemedy = /反傾銷|AD|CVD|反補貼|防衛|TRQ|配額|232|MIP|終判|GECEX|2026\/2547/i.test(tp?.issue || "");
    return hasCbam && !hasRemedy;
  }

  function detectMentionedExporters(tp) {
    const blob = `${tp?.issue || ""} ${tp?.detail || ""}`;
    const res = [];
    if (/中國|大陸|\bCN\b|寶武|中貨/i.test(blob)) res.push("中國");
    if (/韓國|\bKR\b|韓廠|POSCO/i.test(blob)) res.push("韓國");
    if (/日本|\bJP\b|日廠|日系/i.test(blob)) res.push("日本");
    if (/越南|\bVN\b|越廠/i.test(blob)) res.push("越南");
    if (/印度|\bIN\b|印廠/i.test(blob)) res.push("印度");
    if (/台灣|\bTW\b|台廠|中鋼/i.test(blob)) res.push("台灣");
    return Array.from(new Set(res));
  }

  function classifyPolicySeverity(tp) {
    const blob = `${tp?.issue || ""} ${tp?.detail || ""}`;
    if (/終判|終裁|定案|生效|232|高關稅|MIP|砍\s*30%|無配額|50%\s*稅|超額|GECEX\s*988|2026\/2547|20\.7%/i.test(blob)) {
      return "red";
    }
    if (/調查|立案|複查|警戒|觀察|門檻|溯源|聲明|Melt\s*&\s*Pour|CBAM|TRQ|配額|Q3|Q4|預估|待/i.test(blob)) {
      return "yellow";
    }
    return "yellow";
  }

  function detectTaiwanRole(tp, mentionedExporters) {
    const blob = `${tp?.issue || ""} ${tp?.detail || ""}`;
    const twMentioned = mentionedExporters.includes("台灣");
    if (/台灣.*(未涉|豁免|免稅|獨立|不受)/i.test(blob)) return "exempt";
    if (twMentioned && /台灣.*(調查|課稅|反傾銷|終判|20\.7%|列管|被|涉案)/i.test(blob)) return "targeted";
    if (twMentioned && /(調查|立案|複查)/i.test(tp?.issue || "")) return "watch";
    if (!twMentioned && /反傾銷|AD|終判|終裁|GECEX|MIP/i.test(blob)) return "opportunity";
    if (twMentioned && /(台灣|台廠|中鋼).{0,24}(補位|轉單|機會|切入|受惠|搶進|有利)/.test(blob)) return "opportunity";
    return twMentioned ? "watch" : "neutral";
  }

  function buildTpBossCardData(tp, idx, focusExp) {
    const importers = classifyPolicyImporters(tp.market);
    const exporters = detectMentionedExporters(tp);
    const sev = classifyPolicySeverity(tp);
    const twRole = detectTaiwanRole(tp, exporters);
    const dateTag = extractPolicyDateTag(tp.issue, tp.detail);
    const isUkCbam = /UK\s*CBAM|英國碳邊境|2026\/802/i.test(`${tp.issue || ""} ${tp.detail || ""}`);
    const isEuCbam = !isUkCbam && /CBAM|碳邊境/i.test(`${tp.issue || ""} ${tp.detail || ""}`) && /歐盟|EU|2026\/2498/i.test(`${tp.market || ""} ${tp.detail || ""}`);
    const cbamBadge = isUkCbam ? " [UK CBAM・獨立口徑]" : (isEuCbam ? " [EU CBAM・獨立口徑]" : "");
    const targetText = exporters.length > 0 ? exporters.join("、") : "未點名特定出口國（全來源／規則面）";

    let twSignal = "🟡 黃燈（需人工複核）";
    let twAction = "請點閱原始條目核對稅號、配額剩餘與生效日，報價前建議加註關稅／配額由買方負擔。";
    if (twRole === "opportunity") {
      twSignal = "🟢 綠燈（對手受限，具潛在轉單空間）";
      twAction = `對手（${exporters.filter(e => e !== "台灣").join("、") || "相關國"}）受限，可主動接洽 ${importers.join("／")} 買家爭取替代詢單，並確認台灣原產 MTC／配額。`;
    } else if (twRole === "targeted") {
      twSignal = "🔴 紅燈（台灣列入課稅／高風險）";
      twAction = "嚴控毛利與接單條件，核實涉案稅號、課稅範圍與買方清關成本，評估改銷其他市場。";
    } else if (twRole === "watch" && sev === "yellow") {
      twSignal = "🟡 黃燈（台灣涉及觀察／調查警戒）";
      twAction = "密切追蹤初判／終判與原產地證明要求，避免長約鎖死未明稅負風險。";
    }

    const detailShort = String(tp.detail || "").replace(/\s+/g, " ").trim().slice(0, 260);
    const c1 = `市場：${tp.market || importers.join("/")}｜涉案／提及國：${targetText}｜規章：${tp.issue || "—"}${cbamBadge}`;
    const c2 = `${twSignal}${focusExp && focusExp !== "台灣" ? `（檢視對象：${focusExp}）` : ""}`;
    const c3 = twAction;
    const c4 = `日期／生效參考：${dateTag}｜摘要：${detailShort}${String(tp.detail || "").length > 260 ? "…" : ""}`;

    return {
      title: `${tp.market || ""}｜${tp.issue || ""}${cbamBadge}`,
      c1, c2, c3, c4, twRole,
      plainText: [
        `【30 秒老闆匯報卡｜${tp.market || ""}】`,
        `① 誰告誰與現況進度：${c1}`,
        `② 對台灣燈號與轉單機會：${c2}`,
        `③ 建議行動／報價注意事項：${c3}`,
        `④ 原始規章與查核日期：${c4}`
      ].join("\n")
    };
  }

  function ensureC1BossModal() {
    let modal = document.getElementById("c1TpBossCardModal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "c1TpBossCardModal";
    modal.className = "fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[2200] hidden items-center justify-center p-4";
    modal.innerHTML = `
      <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div class="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
          <div class="text-sm font-extrabold">📑 30 秒老闆匯報卡（固定 4 格精簡摘要）</div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="window.copyC1BossCard()" class="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold">📋 一鍵複製純文字</button>
            <button type="button" onclick="window.closeC1BossModal()" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold">✕ 關閉</button>
          </div>
        </div>
        <div id="c1TpBossCardModalBody" class="p-4 space-y-3 text-xs overflow-y-auto"></div>
      </div>`;
    modal.addEventListener("click", (e) => { if (e.target === modal) window.closeC1BossModal(); });
    if (!window.__C1_BOSS_ESC_BOUND__) {
      window.__C1_BOSS_ESC_BOUND__ = true;
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          const m = document.getElementById("c1TpBossCardModal");
          if (m && !m.classList.contains("hidden")) {
            window.closeC1BossModal();
          }
        }
      });
    }
    document.body.appendChild(modal);
    return modal;
  }

  window.closeC1BossModal = function () {
    const m = document.getElementById("c1TpBossCardModal");
    if (m) { m.classList.add("hidden"); m.classList.remove("flex"); }
  };

  function copyWithFallback(text, label) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(() => {
        toast(`✅ 已複製${label || ""}`);
      }).catch(() => {
        execCopyFallback(text, label);
      });
    } else {
      execCopyFallback(text, label);
    }
  }

  function execCopyFallback(text, label) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) toast(`✅ 已複製${label || ""}`);
      else toast("⚠️ 瀏覽器阻擋複製，請手動選取內容");
    } catch (_) {
      toast("⚠️ 瀏覽器不支援自動複製，請手動選取內容");
    }
  }

  window.onC1BossSignalChange = function (val) {
    const box = document.getElementById("c1BossSigBox");
    if (!box) return;
    const clsMap = {
      red: "bg-rose-50 border-rose-300 text-rose-950",
      yellow: "bg-amber-50 border-amber-300 text-amber-950",
      green: "bg-emerald-50 border-emerald-300 text-emerald-950",
      gray: "bg-slate-100 border-slate-300 text-slate-800"
    };
    box.className = `p-3 rounded-xl border space-y-1.5 ${clsMap[val] || clsMap.yellow}`;
  };

  window.showC1TpBossCard = function (tpIdx, focusExp) {
    const list = getPublicTradePolicies();
    const tp = list[tpIdx];
    if (!tp) return;
    const card = buildTpBossCardData(tp, tpIdx, focusExp || "");
    const autoVal = card.twRole === "opportunity" ? "green" : (card.twRole === "targeted" ? "red" : (card.twRole === "neutral" ? "gray" : "yellow"));
    window.__P15_LAST_BOSS_CARD_META__ = {
      market: tp.market || "",
      c1: card.c1,
      c4: card.c4,
      focusExp: focusExp || "",
      autoVal
    };
    window.__P15_LAST_BOSS_CARD_TEXT__ = card.plainText;

    const modal = ensureC1BossModal();
    const body = modal.querySelector("#c1TpBossCardModalBody");
    const sigBg = autoVal === "green"
      ? "bg-emerald-50 border-emerald-300 text-emerald-950"
      : (autoVal === "red" ? "bg-rose-50 border-rose-300 text-rose-950" : (autoVal === "gray" ? "bg-slate-100 border-slate-300 text-slate-800" : "bg-amber-50 border-amber-300 text-amber-950"));

    body.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
          <div class="text-[11px] font-extrabold text-slate-500">① 誰告誰與現況進度</div>
          <div class="font-bold text-slate-900 leading-relaxed">${esc(card.c1)}</div>
          <div class="text-[10px] text-slate-500 leading-relaxed pt-1 border-t border-slate-200/70">${esc(card.c4)}</div>
        </div>
        <div id="c1BossSigBox" class="p-3 rounded-xl border ${sigBg} space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-extrabold opacity-80">② 對台灣燈號（自動初判，可手動切換）</span>
          </div>
          <select id="c1BossSigSelect" onchange="window.onC1BossSignalChange(this.value)" class="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-extrabold bg-white text-slate-900">
            <option value="red" ${autoVal === "red" ? "selected" : ""}>🔴 紅燈（台灣列入課稅／高風險）</option>
            <option value="yellow" ${autoVal === "yellow" ? "selected" : ""}>🟡 黃燈（觀察／調查警戒／需人工複核）</option>
            <option value="green" ${autoVal === "green" ? "selected" : ""}>🟢 綠燈（對手受限，具潛在轉單空間）</option>
            <option value="gray" ${autoVal === "gray" ? "selected" : ""}>⚪ 灰燈（規則面／無直接對比紀錄）</option>
          </select>
          <div class="text-[10px] opacity-80">檢視對象：${esc(focusExp || "台灣")}</div>
        </div>
        <div class="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1.5">
          <div class="text-[11px] font-extrabold text-blue-900">③ 對 P15 實質影響與轉單／風險量體</div>
          <div id="c1BossImpactPub" class="text-[11px] text-slate-800 leading-relaxed">${esc(card.c4)}</div>
          <label class="block space-y-0.5 pt-1">
            <span class="text-[10px] font-bold text-blue-900">內部估算量體／備註（僅本次複製用、不寫入公開 DB）</span>
            <input id="c1BossVolumeInput" type="text" placeholder="例：潛在影響約 XXX MT／報價提醒（不儲存）" class="w-full border border-blue-300 rounded-lg px-2.5 py-1 text-[11px] bg-white" />
          </label>
        </div>
        <div class="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1.5">
          <div class="text-[11px] font-extrabold text-indigo-900">④ 下一步建議對策（可微調）</div>
          <textarea id="c1BossActionInput" rows="4" class="w-full border border-indigo-300 rounded-lg p-2 text-[11px] bg-white text-slate-800 leading-relaxed">${esc(card.c3)}</textarea>
        </div>
      </div>
      <div class="text-[10px] text-slate-500">※ 依現有公開 tradePolicies 條目關鍵字自動歸納；燈號手動切換與臨時量體備註僅供本次複製，不會寫入公開 data/db.json。按 Esc 或點遮罩空白處可關閉。</div>
    `;
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  };

  window.copyC1BossCard = function () {
    const meta = window.__P15_LAST_BOSS_CARD_META__;
    if (!meta) {
      toast("請先點選任一案件產生匯報卡");
      return;
    }
    const sigSel = document.getElementById("c1BossSigSelect");
    const sigText = sigSel ? (sigSel.options[sigSel.selectedIndex]?.text || "") : "";
    const volText = (document.getElementById("c1BossVolumeInput")?.value || "").trim();
    const actText = (document.getElementById("c1BossActionInput")?.value || meta.c3 || "").trim();
    const pubImpact = (document.getElementById("c1BossImpactPub")?.textContent || meta.c4 || "").trim();
    const today = new Date().toISOString().slice(0, 10);

    const plainText = [
      `【30 秒老闆匯報卡｜${meta.market}】`,
      `① 誰告誰與現況進度：${meta.c1}`,
      `② 對台灣燈號：${sigText}${meta.focusExp ? `（檢視對象：${meta.focusExp}）` : ""}`,
      `③ 對 P15 實質影響與量體：${pubImpact}${volText ? `｜臨時估算備註：${volText}` : ""}`,
      `④ 下一步建議對策：${actText}`,
      `（匯報產出日期：${today}｜依公開 tradePolicies 歸納，對外報價前請人工覆核原始規章）`
    ].join("\n");

    copyWithFallback(plainText, " 30 秒老闆匯報卡");
  };

  window.setC1TpFilterMode = function (mode) {
    window.__C1_TP_FILTER_MODE__ = mode === "remedy" ? "remedy" : "all";
    window.__C1_TP_SELECTED_CELL__ = null;
    renderC1OpportunityMatrix();
  };

  window.selectC1TpCell = function (imp, exp) {
    window.__C1_TP_SELECTED_CELL__ = { imp, exp };
    renderC1OpportunityMatrix();
  };

  function isBlanketOrOriginRule(tp) {
    const blob = `${tp?.issue || ""} ${tp?.detail || ""}`;
    return /section\s*232|\b232\s*(?:關稅|國安|tariff|steel)|US\s*Melt\s*&\s*Pour|Melt\s*&\s*Pour|所有來源|全球|所有國家/i.test(blob);
  }

  function renderC1OpportunityMatrix() {
    const mount = document.getElementById("c1OpportunityMatrixMount");
    // 若已存在合併後的單一矩陣 #c1TransferMatrixWrap，不再另外渲染重複的上表
    if (document.getElementById("c1TransferMatrixWrap")) {
      if (mount) {
        mount.innerHTML = "";
        mount.classList.add("hidden");
      }
      if (typeof window.renderC1TransferMatrix === "function") {
        try { window.renderC1TransferMatrix(); } catch (_) {}
      }
      return;
    }
    if (!mount) return;
    const allPolicies = getPublicTradePolicies();
    const filterMode = window.__C1_TP_FILTER_MODE__ || "all";
    const indexed = allPolicies
      .map((tp, idx) => ({ tp, idx, isCbam: isCbamPolicy(tp), isBlanket: isBlanketOrOriginRule(tp), importers: classifyPolicyImporters(tp.market), exporters: detectMentionedExporters(tp), sev: classifyPolicySeverity(tp) }))
      .filter(entry => filterMode === "all" || !entry.isCbam);

    const hasOther = indexed.some(e => e.importers.includes("其他市場"));
    const rowMarkets = hasOther ? [...TP_IMPORTERS, "其他市場"] : TP_IMPORTERS;

    const cellMap = {};
    indexed.forEach(entry => {
      entry.importers.forEach(imp => {
        const targets = entry.exporters.length > 0 ? entry.exporters : ["台灣"];
        targets.forEach(exp => {
          const key = `${imp}||${exp}`;
          if (!cellMap[key]) cellMap[key] = [];
          cellMap[key].push(entry);
        });
      });
    });

    const marketHasRivalRestricted = (imp) => {
      return indexed.some(e => e.importers.includes(imp) && e.exporters.some(x => x !== "台灣"));
    };

    const sel = window.__C1_TP_SELECTED_CELL__;
    const rowsHtml = rowMarkets.map(imp => {
      const rivalHit = marketHasRivalRestricted(imp);
      const isAggRow = imp === "其他市場";
      const tds = TP_EXPORTERS.map(exp => {
        if (imp === exp) return `<td class="py-2 px-2 text-center text-slate-300 bg-slate-50">—</td>`;
        const hits = cellMap[`${imp}||${exp}`] || [];
        const isSel = sel && sel.imp === imp && sel.exp === exp;
        const ringCls = isSel ? "ring-2 ring-blue-700 ring-offset-1" : "";

        // 台灣欄：排除「其他市場」聚合列與全面性措施／原產地門檻（232、Melt & Pour、所有來源等），避免誤亮綠燈
        if (exp === "台灣" && rivalHit) {
          const twTargeted = hits.some(h => detectTaiwanRole(h.tp, h.exporters) === "targeted");
          const twWatch = hits.some(h => detectTaiwanRole(h.tp, h.exporters) === "watch");
          const oppHits = indexed.filter(e => e.importers.includes(imp));
          const hasBlanket = oppHits.some(h => h.isBlanket);
          const anyRed = oppHits.some(h => h.sev === "red");

          if (twTargeted) {
            return `<td class="py-1.5 px-1.5 text-center"><button type="button" onclick="window.selectC1TpCell('${esc(imp)}','台灣')" class="w-full px-1.5 py-1 rounded-lg border text-[10.5px] font-extrabold bg-rose-100 hover:bg-rose-200 text-rose-950 border-rose-300 ${ringCls}">🔴 列入(${hits.length})</button></td>`;
          }
          if (twWatch) {
            return `<td class="py-1.5 px-1.5 text-center"><button type="button" onclick="window.selectC1TpCell('${esc(imp)}','台灣')" class="w-full px-1.5 py-1 rounded-lg border text-[10.5px] font-extrabold bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300 ${ringCls}">🟡 觀望(${hits.length})</button></td>`;
          }
          cellMap[`${imp}||台灣`] = oppHits;
          if (isAggRow) {
            return `<td class="py-1.5 px-1.5 text-center"><button type="button" onclick="window.selectC1TpCell('${esc(imp)}','台灣')" class="w-full px-1.5 py-1 rounded-lg border text-[10.5px] font-extrabold bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300 ${ringCls}" title="混合多個不同進口國，需逐國核對">🟡 需逐國核對(${oppHits.length})</button></td>`;
          }
          if (hasBlanket) {
            const bCls = anyRed
              ? "bg-rose-100 hover:bg-rose-200 text-rose-950 border-rose-300"
              : "bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300";
            const bLbl = anyRed ? "🔴 高壓" : "🟡 觀察";
            return `<td class="py-1.5 px-1.5 text-center"><button type="button" onclick="window.selectC1TpCell('${esc(imp)}','台灣')" class="w-full px-1.5 py-1 rounded-lg border text-[10.5px] font-extrabold ${bCls} ${ringCls}" title="含全面性措施／原產地門檻（如 232 或 Melt & Pour），不自動標記為綠燈空位">${bLbl}(${oppHits.length})</button></td>`;
          }
          return `<td class="py-1.5 px-1.5 text-center"><button type="button" onclick="window.selectC1TpCell('${esc(imp)}','台灣')" class="w-full px-1.5 py-1 rounded-lg border text-[10.5px] font-extrabold bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border-emerald-300 ${ringCls}" title="相對對手可能具轉單空間，報價前請人工覆核">🟢 空位(${oppHits.length})</button></td>`;
        }

        if (!hits.length) return `<td class="py-2 px-2 text-center text-slate-300">—</td>`;
        if (imp === "韓國" && exp === "越南") {
          const hasRealTarget = hits.some(h => {
            const b = `${h.tp?.issue || ""} ${h.tp?.detail || ""}`;
            return /越南.{0,6}(反傾銷|課稅|調查|涉案|終判|終裁|列管)/.test(b) && !/越南.{0,8}(非本次調查|未涉案)/.test(b);
          });
          if (!hasRealTarget) {
            const originCheckHits = hits.filter(h => /中資轉遷|須確認原產地|底材來源/.test(`${h.tp?.issue || ""} ${h.tp?.detail || ""}`));
            if (originCheckHits.length > 0) {
              return `<td class="py-1.5 px-1.5 text-center"><button type="button" onclick="window.selectC1TpCell('${esc(imp)}','${esc(exp)}')" class="w-full px-1.5 py-1 rounded-lg border text-[10.5px] font-extrabold bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300 ${ringCls}" title="非本次反傾銷調查對象，惟內文提醒留意原產地與轉遷廠規避風險">🟡 留意(${hits.length})</button></td>`;
            }
            return `<td class="py-1.5 px-1.5 text-center"><button type="button" onclick="window.selectC1TpCell('${esc(imp)}','${esc(exp)}')" class="w-full px-1.5 py-1 rounded-lg border text-[10.5px] font-extrabold bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border-emerald-300 ${ringCls}" title="非本次反傾銷調查對象">🟢 空位(${hits.length})</button></td>`;
          }
        }
        const worst = hits.some(h => h.sev === "red") ? "red" : "yellow";
        const badge = worst === "red"
          ? { icon: "🔴", cls: "bg-rose-100 hover:bg-rose-200 text-rose-950 border-rose-300", lbl: "高壓" }
          : { icon: "🟡", cls: "bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300", lbl: "觀察" };
        const tip = exp !== "台灣" ? "相對台灣可能具轉單空間，報價前請人工覆核" : "點擊核對原始條目";
        return `<td class="py-1.5 px-1.5 text-center">
          <button type="button" onclick="window.selectC1TpCell('${esc(imp)}','${esc(exp)}')" class="w-full px-1.5 py-1 rounded-lg border text-[10.5px] font-extrabold transition ${badge.cls} ${ringCls}" title="${tip}">
            ${badge.icon} ${badge.lbl}(${hits.length})
          </button>
        </td>`;
      }).join("");
      return `<tr class="border-b border-slate-100 hover:bg-slate-50/70">
        <td class="sticky left-0 z-10 py-2 px-2.5 font-extrabold text-slate-900 whitespace-nowrap bg-slate-50 border-r border-slate-200">${esc(imp)}</td>
        ${tds}
      </tr>`;
    }).join("");

    const selectedEntries = (sel && cellMap[`${sel.imp}||${sel.exp}`]) || [];
    const detailHtml = sel ? `
      <div class="p-3.5 rounded-xl bg-slate-50 border border-blue-200 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs font-extrabold text-blue-950">📋 匹配條目明細：${esc(sel.imp)} × ${esc(sel.exp)}（共 ${selectedEntries.length} 筆）</div>
          <button type="button" onclick="window.__C1_TP_SELECTED_CELL__=null; window.renderC1OpportunityMatrix && window.renderC1OpportunityMatrix();" class="text-[11px] font-bold text-slate-600 hover:underline">清除選取 ✕</button>
        </div>
        <div class="space-y-2">
          ${selectedEntries.map(en => {
            const dTag = extractPolicyDateTag(en.tp.issue, en.tp.detail);
            return `
              <div class="p-3 rounded-lg bg-white border border-slate-200 flex flex-wrap items-start justify-between gap-2 text-xs">
                <div class="space-y-1 flex-1 min-w-[220px]">
                  <div class="font-extrabold text-slate-900">${esc(en.tp.market)}｜${esc(en.tp.issue)}</div>
                  <div class="text-[11px] text-slate-600 leading-relaxed">${esc(String(en.tp.detail || "").slice(0, 220))}${String(en.tp.detail || "").length > 220 ? "…" : ""}</div>
                  <div class="text-[10px] text-slate-400 font-mono">日期參考：${esc(dTag)}</div>
                </div>
                <button type="button" onclick="window.showC1TpBossCard(${en.idx}, '${esc(sel.exp)}')" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0">📑 產出 30 秒老闆匯報卡</button>
              </div>`;
          }).join("")}
        </div>
      </div>` : `
      <div class="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-[11px] text-slate-500 text-center">
        👆 點擊上方任一有色格子，即時展開匹配的公開 <code>tradePolicies</code> 條目並產出「30 秒老闆匯報卡」。
      </div>`;

    mount.innerHTML = `
      <div class="bg-white p-5 rounded-xl shadow-sm border border-indigo-200 space-y-3.5">
        <div class="flex flex-wrap justify-between items-start gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 class="text-sm font-extrabold text-slate-900">🧭 誰告誰 → 轉單機會速查矩陣（公開 tradePolicies）</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">依現有公開貿易政策（<b>${allPolicies.length}</b> 筆，目前篩選顯示 <b>${indexed.length}</b> 筆）關鍵字自動歸納，對內匯報或對外報價前請點擊格子核對原始條目。</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button type="button" onclick="window.setC1TpFilterMode('all')" class="px-2.5 py-1 rounded-full font-bold border ${filterMode === "all" ? "bg-indigo-700 text-white border-indigo-700" : "bg-white text-slate-700 border-slate-300"}">全部法規</button>
            <button type="button" onclick="window.setC1TpFilterMode('remedy')" class="px-2.5 py-1 rounded-full font-bold border ${filterMode === "remedy" ? "bg-indigo-700 text-white border-indigo-700" : "bg-white text-slate-700 border-slate-300"}">僅看貿易救濟（AD/CVD/防衛/TRQ）</button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-[10px] font-bold text-slate-600">
          <span>🔴 高關稅／終判／配額吃緊</span>
          <span>🟡 調查／警戒／觀察／碳邊境</span>
          <span>🟢 對手受限・台灣潛在空位（須覆核）</span>
          <span>— 資料庫無對應紀錄</span>
        </div>

        <div class="overflow-x-auto rounded-xl border border-slate-200">
          <table class="min-w-[600px] w-full border-collapse text-xs">
            <thead>
              <tr class="bg-slate-900 text-white text-[11px]">
                <th class="sticky left-0 z-10 bg-slate-900 py-2 px-2.5 text-left border-r border-slate-700">進口市場 \\ 出口國</th>
                ${TP_EXPORTERS.map(e => `<th class="py-2 px-2 text-center">${esc(e)}</th>`).join("")}
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        ${detailHtml}
      </div>
    `;
  }
  window.renderC1OpportunityMatrix = renderC1OpportunityMatrix;
  window.getPublicTradePoliciesC1 = getPublicTradePolicies;
  window.classifyC1PolicyImporters = classifyPolicyImporters;
  window.detectC1PolicyExporters = detectMentionedExporters;
  window.classifyC1PolicySeverity = classifyPolicySeverity;
  window.detectC1TaiwanRole = detectTaiwanRole;
  window.isC1CbamPolicy = isCbamPolicy;
  window.isC1BlanketOrOriginRule = isBlanketOrOriginRule;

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
